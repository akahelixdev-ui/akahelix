import { describe, it, expect, beforeAll, afterAll } from "vitest";
import fs from "fs";
import path from "path";
import { neon } from "@neondatabase/serverless";
import { runDynamicIngestion, type DynamicIngestionConfig } from "../services/ingestion/dynamic_engine";
import {
  getDiseaseByIdOrSlug,
  getGeneByIdOrSymbol,
  getVariantByIdOrVcv,
  getGenomicsOverviewStats,
} from "../db/client";
import {
  proposeIngestionRevision,
  reviewRevision,
  publishRevision,
} from "../services/versioning.server";
import type { AuthenticatedUser } from "../services/auth.server";

// Self-loading .env fallback for test runner
if (!process.env["DATABASE_URL"]) {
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

const sql = neon(process.env["DATABASE_URL"]!);

const directorUser: AuthenticatedUser = {
  id: "00000000-0000-4000-8000-00000000d102",
  email: "director.curation@akahelix.com",
  name: "Dr. A. K. Azad (Director)",
  role: "director",
  sessionToken: "director_token",
  authProvider: "clerk",
  mfaVerified: true,
};

const adminUser: AuthenticatedUser = {
  id: "00000000-0000-4000-8000-00000000a103",
  email: "admin.scientific@akahelix.com",
  name: "Scientific Lead Admin",
  role: "admin",
  sessionToken: "admin_token",
  authProvider: "clerk",
  mfaVerified: true,
};

describe("Authoritative Rare Disease Real Ingestion & Governance in Staging", () => {
  const diseaseSlug = "alkaptonuria";
  const geneSymbol = "HGD";

  let createdDiseaseId: string | null = null;
  let createdGeneId: string | null = null;
  const createdVariantIds: string[] = [];

  const cleanupStagingAlkaptonuria = async () => {
    try {
      await sql`DELETE FROM genomics.ingestion_locks`;
      await sql`DELETE FROM genomics.disease_phenotype_relationships WHERE disease_id IN (SELECT id FROM genomics.diseases WHERE slug = ${diseaseSlug})`;
      await sql`DELETE FROM genomics.disease_gene_relationships WHERE disease_id IN (SELECT id FROM genomics.diseases WHERE slug = ${diseaseSlug}) OR gene_id IN (SELECT id FROM genomics.genes WHERE symbol = ${geneSymbol})`;
      await sql`DELETE FROM genomics.variant_disease_relationships WHERE disease_id IN (SELECT id FROM genomics.diseases WHERE slug = ${diseaseSlug})`;
      await sql`DELETE FROM genomics.scientific_references WHERE entity_type = 'disease' AND entity_id IN (SELECT id FROM genomics.diseases WHERE slug = ${diseaseSlug})`;
      await sql`DELETE FROM genomics.variant_clinical_assertions WHERE disease_name = 'Alkaptonuria'`;
      await sql`DELETE FROM genomics.variant_gene_relationships WHERE gene_id IN (SELECT id FROM genomics.genes WHERE symbol = ${geneSymbol})`;
      await sql`DELETE FROM genomics.variants WHERE clinvar_vcv IN ('VCV005036793', 'VCV005043192')`;
      await sql`DELETE FROM genomics.diseases WHERE slug = ${diseaseSlug}`;
      await sql`DELETE FROM genomics.genes WHERE symbol = ${geneSymbol}`;
    } catch (err: any) {
      console.warn("Cleanup notice:", err.message);
    }
  };

  beforeAll(async () => {
    expect(process.env["DATABASE_URL"]).toBeDefined();
    expect(process.env["DATABASE_URL"]).toContain("ep-little-surf-beun7bf0");

    // Clean any prior lock and stale test entities for alkaptonuria
    await cleanupStagingAlkaptonuria();
  }, 30000);

  afterAll(async () => {
    // Teardown created rare disease entities in staging
    await cleanupStagingAlkaptonuria();
  }, 30000);

  // --------------------------------------------------------------------------
  // STEP 1: Execute Real Source-Driven Ingestion
  // --------------------------------------------------------------------------
  it("executes real source-driven ingestion for Alkaptonuria using live HGNC, NCBI, ClinVar, and HPO", async () => {
    const config: DynamicIngestionConfig = {
      jobName: "Staging-Real-Source-Driven-Alkaptonuria-Import",
      maxVariantsPerGene: 2,
      conditions: [
        {
          slug: diseaseSlug,
          name: "Alkaptonuria",
          geneSymbols: [geneSymbol],
          conceptId: "C0002066",
          omimId: "203500",
          orphaCode: "56",
          mondoId: "MONDO:0008753",
          icd10: "E70.2",
          inheritanceMode: "Autosomal recessive",
          definition:
            "Alkaptonuria is an autosomal recessive inborn error of tyrosine metabolism caused by lack of homogentisate 1,2-dioxygenase activity, leading to accumulation of homogentisic acid and severe ochronotic arthropathy.",
          curatedSummary:
            "Targeted HGD molecular diagnostic panel for NYSDOH CLEP high-complexity review.",
          hpoIds: ["HP:0001392"],
          pmids: ["33099955"],
        },
      ],
    };

    const result = await runDynamicIngestion(config);

    expect(result.status).toBe("completed");
    expect(result.diseasesCount).toBe(1);
    expect(result.genesCount).toBe(1);
    expect(result.variantsCount).toBeGreaterThanOrEqual(1);
    expect(result.assertionsCount).toBeGreaterThanOrEqual(1);
    expect(result.publicationsCount).toBeGreaterThanOrEqual(1);

    const [disRow] = await sql`SELECT id FROM genomics.diseases WHERE slug = ${diseaseSlug}`;
    if (disRow) createdDiseaseId = (disRow as any).id;
    const [geneRow] = await sql`SELECT id FROM genomics.genes WHERE symbol = ${geneSymbol}`;
    if (geneRow) createdGeneId = (geneRow as any).id;
  }, 120000);

  // --------------------------------------------------------------------------
  // STEP 2: Verify Against Authoritative Sources & Relationship Graph
  // --------------------------------------------------------------------------
  it("verifies disease, gene, variant, phenotype and publication relationships against authoritative sources", async () => {
    // 1. Verify Disease Record
    const [disRow] = await sql`SELECT * FROM genomics.diseases WHERE slug = ${diseaseSlug}`;
    expect(disRow).toBeDefined();
    createdDiseaseId = (disRow as any).id;
    expect((disRow as any).name).toBe("Alkaptonuria");
    expect((disRow as any).concept_id).toBe("C0002066");
    expect((disRow as any).omim_id).toBe("203500");
    expect((disRow as any).orpha_code).toBe("56");
    expect((disRow as any).mondo_id).toBe("MONDO:0008753");
    expect((disRow as any).icd10).toBe("E70.2");
    expect((disRow as any).inheritance_mode).toBe("Autosomal recessive");

    // 2. Verify Gene Record against HGNC and NCBI Gene
    const [geneRow] = await sql`SELECT * FROM genomics.genes WHERE symbol = ${geneSymbol}`;
    expect(geneRow).toBeDefined();
    createdGeneId = (geneRow as any).id;
    expect((geneRow as any).symbol).toBe("HGD");
    expect((geneRow as any).hgnc_id).toBe("HGNC:4892"); // Authoritative HGNC ID
    expect((geneRow as any).entrez_gene_id).toBe("3081"); // Authoritative Entrez Gene ID
    expect((geneRow as any).chromosome).toContain("3"); // Chromosome 3q13.33

    // 3. Verify Disease-Gene Relationship
    const [dgr] = await sql`
      SELECT * FROM genomics.disease_gene_relationships
      WHERE disease_id = ${createdDiseaseId}::uuid AND gene_id = ${createdGeneId}::uuid
    `;
    expect(dgr).toBeDefined();
    expect((dgr as any).relationship_type).toBe("causative");
    expect((dgr as any).evidence_level).toBe("Definitive");

    // 4. Verify Variant Records from ClinVar
    const varRows = await sql`
      SELECT v.* FROM genomics.variants v
      JOIN genomics.variant_gene_relationships vgr ON vgr.variant_id = v.id
      WHERE vgr.gene_id = ${createdGeneId}::uuid
    `;
    expect(varRows.length).toBeGreaterThanOrEqual(1);

    for (const v of varRows) {
      createdVariantIds.push((v as any).id);
      expect((v as any).clinvar_vcv).toMatch(/^VCV\d+$/);
      expect((v as any).preferred_name).toContain("HGD");
      expect((v as any).chromosome).toBe("3");
      expect(Number((v as any).position_vcf)).toBeGreaterThan(100000000); // 3q13.33 coordinates ~120Mb
      expect((v as any).clinical_significance).toBeDefined();

      // Verify Variant-Disease Relationship
      const [vdr] = await sql`
        SELECT * FROM genomics.variant_disease_relationships
        WHERE variant_id = ${(v as any).id}::uuid AND disease_id = ${createdDiseaseId}::uuid
      `;
      expect(vdr).toBeDefined();

      // Verify Clinical Assertion
      const [assertion] = await sql`
        SELECT * FROM genomics.variant_clinical_assertions
        WHERE variant_id = ${(v as any).id}::uuid
      `;
      expect(assertion).toBeDefined();
    }

    // 5. Verify Phenotype Relationship (HPO)
    const [ptRel] = await sql`
      SELECT p.hpo_id, p.term, dpr.frequency
      FROM genomics.disease_phenotype_relationships dpr
      JOIN genomics.phenotypes p ON p.id = dpr.phenotype_id
      WHERE dpr.disease_id = ${createdDiseaseId}::uuid
    `;
    expect(ptRel).toBeDefined();
    expect((ptRel as any).hpo_id).toBe("HP:0001392");

    // 6. Verify Publication Citation (PubMed)
    const [pubRel] = await sql`
      SELECT pub.pmid, pub.title
      FROM genomics.scientific_references sr
      JOIN genomics.publications pub ON pub.id = sr.publication_id
      WHERE sr.entity_type = 'disease' AND sr.entity_id = ${createdDiseaseId}
    `;
    expect(pubRel).toBeDefined();
    expect((pubRel as any).pmid).toBe("33099955");
  });

  // --------------------------------------------------------------------------
  // STEP 3: Confirm Imported Records Remain Drafts Until Scientific Approval
  // --------------------------------------------------------------------------
  it("strictly confirms that newly imported records remain unapproved drafts and are not publicly visible", async () => {
    // 1. Check Disease Draft Status
    const [disease] = await sql`SELECT review_status, is_published FROM genomics.diseases WHERE id = ${createdDiseaseId}::uuid`;
    expect((disease as any).review_status).toBe("source_imported");
    expect((disease as any).is_published).toBe(false);

    // 2. Check Gene Draft Status
    const [gene] = await sql`SELECT review_status, is_published FROM genomics.genes WHERE id = ${createdGeneId}::uuid`;
    expect((gene as any).review_status).toBe("source_imported");
    expect((gene as any).is_published).toBe(false);

    // 3. Check Variant Draft Status
    for (const vid of createdVariantIds) {
      const [variant] = await sql`SELECT review_status, is_published FROM genomics.variants WHERE id = ${vid}::uuid`;
      expect((variant as any).review_status).toBe("source_imported");
      expect((variant as any).is_published).toBe(false);
    }

    // 4. Verify Public Database Queries Exclude Unapproved Drafts
    // Public overview stats only count published records
    const publicStats = await getGenomicsOverviewStats();
    const [publicDisCount] = await sql`SELECT count(*)::int as count FROM genomics.diseases WHERE is_published = true`;
    expect(publicStats.diseasesCount).toBe((publicDisCount as any).count);

    // Public detail query for unapproved draft disease returns null
    const publicDisease = await getDiseaseByIdOrSlug(diseaseSlug);
    expect(publicDisease).toBeNull();
  });

  // --------------------------------------------------------------------------
  // STEP 4: Verify Scientific Approval Flow Transitions Records Legally
  // --------------------------------------------------------------------------
  it("enforces scientific review and governance: transitions to approved/published only upon authorized sign-off", async () => {
    // 1. Propose draft revision for disease
    const [currDis] = await sql`SELECT version_lock FROM genomics.diseases WHERE id = ${createdDiseaseId}::uuid`;
    const expectedLock = Number((currDis as any)?.version_lock || 1);

    const propRes = await proposeIngestionRevision({
      entityType: "disease",
      entityId: createdDiseaseId!,
      expectedVersionLock: expectedLock,
      data: {
        slug: diseaseSlug,
        name: "Alkaptonuria (Authoritative Verified)",
        concept_id: "C0002066",
        omim_id: "203500",
        orpha_code: "56",
        mondo_id: "MONDO:0008753",
        icd10: "E70.2",
        inheritance_mode: "Autosomal recessive",
        definition: "Authoritative clinical definition verified by Scientific Director.",
        curated_summary: "Approved clinical diagnostic profile.",
      },
      provenance: {
        source_id: "OMIM-203500",
        retrieval_date: new Date().toISOString(),
        external_ids: { omim: "203500" },
        references: [{ pmid: "33099955" }],
      },
      changeSummary: "Scientific Director baseline curation for Alkaptonuria",
    });

    expect(propRes).not.toBeNull();
    const revId = propRes!.revision.id;

    // 2. Scientific Director Reviews the Revision
    const reviewed = await reviewRevision({
      revisionId: revId,
      actor: directorUser,
      decision: "approved",
      notes: "Scientific criteria verified against OMIM:203500 and HGNC:4892.",
    });
    expect(reviewed.state).toBe("approved");

    // 3. Admin Publishes the Revision
    const published = await publishRevision({
      revisionId: revId,
      actor: adminUser,
    });
    expect(published.state).toBe("published");

    // 4. Verify Database Entity is Now Published with Version Lock Increment
    const [pubDisease] = await sql`SELECT review_status, is_published, version_lock, name FROM genomics.diseases WHERE id = ${createdDiseaseId}::uuid`;
    expect((pubDisease as any).review_status).toBe("published");
    expect((pubDisease as any).is_published).toBe(true);
    expect((pubDisease as any).version_lock).toBeGreaterThanOrEqual(2);
    expect((pubDisease as any).name).toBe("Alkaptonuria (Authoritative Verified)");

    // 5. Now it is visible on public queries
    const verifiedPublic = await getDiseaseByIdOrSlug(diseaseSlug);
    expect(verifiedPublic).not.toBeNull();
    expect(verifiedPublic!.name).toBe("Alkaptonuria (Authoritative Verified)");
  }, 45000);
});
