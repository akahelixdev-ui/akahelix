import { describe, it, expect, beforeAll } from "vitest";
import fs from "fs";
import path from "path";
import {
  fetchPilotAuthoritativeSources,
  archivePilotProvenanceToR2,
  normalizeAndValidatePilotRecord,
  evaluateQuarantineRules,
  computeSha256,
  MismatchedIdentifierError,
  ScientificValidationError,
} from "../services/ingestion/source_driven_pilot.server";
import { getR2Object, isR2Configured } from "../services/storage/r2.server";

// Self-loading .env fallback for test runner
if (!process.env["DATABASE_URL"] || !process.env["R2_ACCESS_KEY_ID"]) {
  try {
    const envPath = path.resolve(process.cwd(), ".env");
    if (fs.existsSync(envPath)) {
      const envContent = fs.readFileSync(envPath, "utf-8");
      for (const line of envContent.split("\n")) {
        const match = line.match(/^\s*([\w.-]+)\s*=\s*(.*)?\s*$/);
        if (match && match[1]) {
          const key = match[1];
          let value = (match[2] || "").trim();
          if (value.startsWith('"') && value.endsWith('"')) value = value.slice(1, -1);
          if (value.startsWith("'") && value.endsWith("'")) value = value.slice(1, -1);
          process.env[key] = value;
        }
      }
    }
  } catch {}
}

describe("Phase 1.3 — Source-Driven Scientific Ingestion Pilot (HBB HbE Record)", () => {
  beforeAll(() => {
    expect(isR2Configured()).toBe(true);
  });

  describe("1. Authoritative API Retrieval (ClinVar, NCBI Gene, HGNC)", () => {
    it("retrieves live raw payloads with correct identifiers and calculates SHA-256", async () => {
      const sources = await fetchPilotAuthoritativeSources({
        clinvarId: "15161",
        entrezGeneId: "3043",
        geneSymbol: "HBB",
      });

      expect(sources.hgncDoc.source_name).toBe("hgnc");
      expect(sources.hgncDoc.raw_payload["symbol"]).toBe("HBB");
      expect(sources.hgncDoc.raw_payload["hgnc_id"]).toBe("HGNC:4827");
      expect(sources.hgncDoc.sha256_checksum).toHaveLength(64);
      expect(sources.hgncDoc.byte_size).toBeGreaterThan(0);

      expect(sources.ncbiGene.source_name).toBe("ncbi_gene");
      expect(sources.ncbiGene.raw_payload["name"]).toBe("HBB");
      expect(sources.ncbiGene.sha256_checksum).toHaveLength(64);

      expect(sources.clinvar.source_name).toBe("ncbi_clinvar");
      expect(sources.clinvar.raw_payload["accession"]).toBe("VCV000015161");
      expect(sources.clinvar.raw_payload["title"]).toContain("NM_000518.5(HBB):c.79G>A");
      expect(sources.clinvar.sha256_checksum).toHaveLength(64);
    }, 15000);
  });

  describe("2. Private Cloudflare R2 Archival & Checksum Verification", () => {
    it("archives raw source payloads to R2 and validates SHA-256 integrity on read-back", async () => {
      const sources = await fetchPilotAuthoritativeSources({
        clinvarId: "15161",
        entrezGeneId: "3043",
        geneSymbol: "HBB",
      });

      const prefix = `provenance/pilot/hbb_hbe_15161_${Date.now()}`;
      const archival = await archivePilotProvenanceToR2(prefix, sources);

      expect(archival.r2_keys).toHaveLength(3);
      expect(archival.manifest["hgnc"]!.sha256).toBe(sources.hgncDoc.sha256_checksum);
      expect(archival.manifest["ncbi_gene"]!.sha256).toBe(sources.ncbiGene.sha256_checksum);
      expect(archival.manifest["ncbi_clinvar"]!.sha256).toBe(sources.clinvar.sha256_checksum);

      // Read back ClinVar snapshot from R2 and verify payload
      const readBackClinvar = await getR2Object(archival.manifest["ncbi_clinvar"]!.r2_key);
      expect(readBackClinvar.body).toBeDefined();
      const parsed = JSON.parse(readBackClinvar.body);
      expect(parsed.source).toBe("ncbi_clinvar");
      expect(parsed.sha256_checksum).toBe(sources.clinvar.sha256_checksum);
      expect(parsed.data.accession).toBe("VCV000015161");
    }, 20000);
  });

  describe("3. Deterministic Normalization & Field-Level Provenance", () => {
    it("normalizes entities and separates source assertions from curator interpretations", async () => {
      const sources = await fetchPilotAuthoritativeSources({
        clinvarId: "15161",
        entrezGeneId: "3043",
        geneSymbol: "HBB",
      });

      const mockManifest = {
        r2_keys: ["mock/hgnc.json", "mock/gene.json", "mock/clinvar.json"],
        manifest: {
          hgnc: { sha256: "abc", bytes: 100, r2_key: "mock/hgnc.json" },
          ncbi_gene: { sha256: "def", bytes: 200, r2_key: "mock/gene.json" },
          ncbi_clinvar: { sha256: "ghi", bytes: 300, r2_key: "mock/clinvar.json" },
        },
      };

      const output = normalizeAndValidatePilotRecord(sources, mockManifest);

      expect(output.status).toBe("verified_and_normalized");
      expect(output.variant.preferred_name).toBe("NM_000518.5(HBB):c.79G>A (p.Glu27Lys)");
      expect(output.variant.hgvs_cdna).toBe("c.79G>A");
      expect(output.variant.hgvs_protein).toBe("p.Glu27Lys");
      expect(output.variant.clinical_significance).toBe("Pathogenic");
      expect(output.variant.gold_stars).toBe(2);

      // Verify Field-Level Provenance separation
      const vProv = output.variant.provenance;
      expect(vProv["clinical_significance"]!.source_db).toBe("NCBI ClinVar");
      expect(vProv["clinical_significance"]!.assertion_type).toBe("authoritative_source_assertion");
      expect(vProv["clinical_significance"]!.raw_value).toBe("Pathogenic");

      expect(vProv["functional_evidence"]!.source_db).toBe("Curator Annotation");
      expect(vProv["functional_evidence"]!.assertion_type).toBe("curator_interpretation");
      expect(vProv["functional_evidence"]!.source_record_id).toBe("NOOR-2020-OJRD-THAL-BD");

      // Verify Gene Provenance
      const gProv = output.gene.provenance;
      expect(gProv["symbol"]!.source_db).toBe("HGNC");
      expect(gProv["symbol"]!.raw_value).toBe("HBB");
      expect(gProv["entrez_gene_id"]!.source_db).toBe("NCBI Gene");
      expect(gProv["entrez_gene_id"]!.raw_value).toBe("3043");
    }, 15000);
  });

  describe("4. Quarantine & Error Handling Rules", () => {
    it("rejects mismatched gene/variant identifiers with MismatchedIdentifierError", () => {
      const corruptedSources = {
        hgncDoc: {
          source_name: "hgnc" as const,
          endpoint: "",
          retrieved_at: new Date().toISOString(),
          sha256_checksum: "x",
          byte_size: 1,
          raw_payload: { symbol: "HBB", hgnc_id: "HGNC:4827" },
        },
        ncbiGene: {
          source_name: "ncbi_gene" as const,
          endpoint: "",
          retrieved_at: new Date().toISOString(),
          sha256_checksum: "y",
          byte_size: 1,
          raw_payload: { name: "HBB", uid: "3043", chromosome: "11" },
        },
        clinvar: {
          source_name: "ncbi_clinvar" as const,
          endpoint: "",
          retrieved_at: new Date().toISOString(),
          sha256_checksum: "z",
          byte_size: 1,
          raw_payload: {
            accession: "VCV000017658",
            title: "NM_007294.4(BRCA1):c.68_69delAG (p.Glu23fs)", // Mismatched BRCA1 title!
          },
        },
      };

      const mockManifest = { r2_keys: [], manifest: {} };

      expect(() =>
        normalizeAndValidatePilotRecord(corruptedSources, mockManifest)
      ).toThrow(MismatchedIdentifierError);
    });

    it("quarantines conflicting classifications under evaluateQuarantineRules", () => {
      const evaluation = evaluateQuarantineRules({
        geneSymbol: "SLC6A8",
        clinvarGeneSymbolInTitle: "SLC6A8",
        hasMandatoryFields: true,
        classificationReviewStatus: "criteria provided, conflicting classifications",
        isDuplicate: false,
      });

      expect(evaluation.shouldQuarantine).toBe(true);
      expect(evaluation.errorType).toBe("CONFLICTING_ASSERTIONS");
      expect(evaluation.quarantineReason).toContain("Conflicting clinical significance");
    });

    it("quarantines duplicate records under evaluateQuarantineRules", () => {
      const evaluation = evaluateQuarantineRules({
        geneSymbol: "HBB",
        clinvarGeneSymbolInTitle: "HBB",
        hasMandatoryFields: true,
        classificationReviewStatus: "criteria provided, multiple submitters, no conflicts",
        isDuplicate: true,
      });

      expect(evaluation.shouldQuarantine).toBe(true);
      expect(evaluation.errorType).toBe("DUPLICATE_RECORD");
      expect(evaluation.quarantineReason).toContain("Duplicate entity");
    });

    it("quarantines records missing mandatory scientific fields", () => {
      const evaluation = evaluateQuarantineRules({
        geneSymbol: "HBB",
        clinvarGeneSymbolInTitle: "HBB",
        hasMandatoryFields: false,
        classificationReviewStatus: "criteria provided, multiple submitters, no conflicts",
        isDuplicate: false,
      });

      expect(evaluation.shouldQuarantine).toBe(true);
      expect(evaluation.errorType).toBe("MISSING_MANDATORY_FIELD");
    });

    it("handles API errors gracefully when endpoint fails", async () => {
      await expect(
        fetchPilotAuthoritativeSources({
          clinvarId: "9999999999999",
          entrezGeneId: "9999999999999",
          geneSymbol: "NON_EXISTENT_GENE_XYZ",
        })
      ).rejects.toThrow(ScientificValidationError);
    });
  });
});
