import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";

describe("Regression Test: Ingestion Publishing Policy Enforcement", () => {
  const dynamicEnginePath = path.resolve(
    __dirname,
    "../services/ingestion/dynamic_engine.ts"
  );
  const pipelinePath = path.resolve(
    __dirname,
    "../services/ingestion/pipeline.ts"
  );

  const dynamicEngineCode = fs.readFileSync(dynamicEnginePath, "utf-8");
  const pipelineCode = fs.readFileSync(pipelinePath, "utf-8");

  describe("dynamic_engine.ts - No Automatic Publishing & Quarantine Preservation", () => {
    it("never sets is_published = true in INSERT VALUES or UPDATE clauses", () => {
      // Must not contain any 'is_published = true'
      expect(dynamicEngineCode).not.toContain("is_published = true");
      // Must not force 'is_published = EXCLUDED.is_published'
      expect(dynamicEngineCode).not.toContain("is_published = EXCLUDED.is_published");
    });

    it("ensures all entity INSERTs explicitly default is_published to false", () => {
      // Disease insert: 'source_imported', false, false
      expect(dynamicEngineCode).toMatch(
        /'source_imported',\s*false,\s*false,\s*NOW\(\),\s*'Dynamic-Ingest-v1\.0'/
      );

      // Gene insert: 'source_imported', false, false
      expect(dynamicEngineCode).toMatch(
        /'source_imported',\s*false,\s*false,\s*NOW\(\),\s*'Dynamic-Ingest-v1\.0'/
      );

      // Variant insert: ${isUnsupported ? "quarantined" : "source_imported"}, false, ${isUnsupported}
      expect(dynamicEngineCode).toMatch(
        /\$\{isUnsupported \? "quarantined" : "source_imported"\},\s*false,\s*\$\{isUnsupported\}/
      );
    });

    it("preserves existing approved and published states on conflict updates", () => {
      expect(dynamicEngineCode).toContain("is_published = genomics.diseases.is_published");
      expect(dynamicEngineCode).toContain("is_published = genomics.genes.is_published");
      expect(dynamicEngineCode).toContain("is_published = genomics.variants.is_published");
    });

    it("preserves existing quarantine flags on conflict updates", () => {
      expect(dynamicEngineCode).toContain("WHEN genomics.diseases.is_quarantined = true THEN true");
      expect(dynamicEngineCode).toContain("WHEN genomics.genes.is_quarantined = true THEN true");
      expect(dynamicEngineCode).toContain("WHEN genomics.variants.is_quarantined = true THEN true");
      expect(dynamicEngineCode).toContain("WHEN genomics.variants.is_quarantined = true THEN genomics.variants.quarantine_reason");
    });
  });

  describe("pipeline.ts - No Automatic Publishing & Quarantine Preservation", () => {
    it("never sets is_published = true in INSERT VALUES or UPDATE clauses", () => {
      expect(pipelineCode).not.toContain("is_published = true");
      expect(pipelineCode).not.toContain("is_published = EXCLUDED.is_published");
    });

    it("ensures all entity INSERTs explicitly set is_published to false", () => {
      // Disease insert
      expect(pipelineCode).toMatch(
        /'source_imported',\s*false,\s*false,\s*NOW\(\),\s*'ClinVar-NCBI-v1'/
      );

      // Gene insert
      expect(pipelineCode).toMatch(
        /'source_imported',\s*false,\s*false,\s*NOW\(\),\s*'NCBI-Gene-v1'/
      );

      // Variant insert
      expect(pipelineCode).toMatch(
        /'source_imported',\s*false,\s*false,\s*NOW\(\),\s*'ClinVar-NCBI-v1'/
      );
    });

    it("preserves existing approved and published states on conflict updates", () => {
      expect(pipelineCode).toContain("is_published = genomics.diseases.is_published");
      expect(pipelineCode).toContain("is_published = genomics.genes.is_published");
      expect(pipelineCode).toContain("is_published = genomics.variants.is_published");
    });

    it("preserves existing quarantine flags and reasons on conflict updates", () => {
      expect(pipelineCode).toContain("WHEN genomics.diseases.is_quarantined = true THEN true");
      expect(pipelineCode).toContain("WHEN genomics.genes.is_quarantined = true THEN true");
      expect(pipelineCode).toContain("WHEN genomics.variants.is_quarantined = true THEN true");
      expect(pipelineCode).toContain("WHEN genomics.variants.is_quarantined = true THEN genomics.variants.quarantine_reason");
    });
  });
});
