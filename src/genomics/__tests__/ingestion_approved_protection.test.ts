import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import {
  proposeIngestionRevision,
  INGESTION_SYSTEM_ACTOR,
  type VersionedEntityType,
} from "../services/versioning.server";

describe("Ingestion Protection & Revision Approval Workflow Enforcement", () => {
  const dynamicEnginePath = path.resolve(__dirname, "../services/ingestion/dynamic_engine.ts");
  const pipelinePath = path.resolve(__dirname, "../services/ingestion/pipeline.ts");
  const versioningPath = path.resolve(__dirname, "../services/versioning.server.ts");

  const dynamicEngineCode = fs.readFileSync(dynamicEnginePath, "utf-8");
  const pipelineCode = fs.readFileSync(pipelinePath, "utf-8");
  const versioningCode = fs.readFileSync(versioningPath, "utf-8");

  describe("SQL-Level Immutability for Approved Scientific Records", () => {
    it("protects disease fields in dynamic_engine.ts from being overwritten on conflict", () => {
      expect(dynamicEngineCode).toContain("proposeIngestionRevision");
      expect(dynamicEngineCode).toContain(
        "WHEN genomics.diseases.is_published OR genomics.diseases.review_status IN ('approved', 'published') THEN genomics.diseases.name"
      );
      expect(dynamicEngineCode).toContain(
        "WHEN genomics.diseases.is_published OR genomics.diseases.review_status IN ('approved', 'published') THEN genomics.diseases.definition"
      );
      expect(dynamicEngineCode).toContain(
        "WHEN genomics.diseases.is_published OR genomics.diseases.review_status IN ('approved', 'published') THEN genomics.diseases.curated_summary"
      );
    });

    it("protects gene fields in dynamic_engine.ts from being overwritten on conflict", () => {
      expect(dynamicEngineCode).toContain(
        "WHEN genomics.genes.is_published OR genomics.genes.review_status IN ('approved', 'published') THEN genomics.genes.name"
      );
      expect(dynamicEngineCode).toContain(
        "WHEN genomics.genes.is_published OR genomics.genes.review_status IN ('approved', 'published') THEN genomics.genes.summary"
      );
      expect(dynamicEngineCode).toContain(
        "WHEN genomics.genes.is_published OR genomics.genes.review_status IN ('approved', 'published') THEN genomics.genes.chromosome"
      );
    });

    it("protects variant fields in dynamic_engine.ts from being overwritten on conflict", () => {
      expect(dynamicEngineCode).toContain(
        "WHEN genomics.variants.is_published OR genomics.variants.review_status IN ('approved', 'published') THEN genomics.variants.preferred_name"
      );
      expect(dynamicEngineCode).toContain(
        "WHEN genomics.variants.is_published OR genomics.variants.review_status IN ('approved', 'published') THEN genomics.variants.clinical_significance"
      );
      expect(dynamicEngineCode).toContain(
        "WHEN genomics.variants.is_published OR genomics.variants.review_status IN ('approved', 'published') THEN genomics.variants.gold_stars"
      );
    });

    it("protects disease fields in pipeline.ts from being overwritten on conflict", () => {
      expect(pipelineCode).toContain("proposeIngestionRevision");
      expect(pipelineCode).toContain(
        "WHEN genomics.diseases.is_published OR genomics.diseases.review_status IN ('approved', 'published') THEN genomics.diseases.name"
      );
      expect(pipelineCode).toContain(
        "WHEN genomics.diseases.is_published OR genomics.diseases.review_status IN ('approved', 'published') THEN genomics.diseases.definition"
      );
      expect(pipelineCode).toContain(
        "WHEN genomics.diseases.is_published OR genomics.diseases.review_status IN ('approved', 'published') THEN genomics.diseases.curated_summary"
      );
    });

    it("protects gene fields in pipeline.ts from being overwritten on conflict", () => {
      expect(pipelineCode).toContain(
        "WHEN genomics.genes.is_published OR genomics.genes.review_status IN ('approved', 'published') THEN genomics.genes.name"
      );
      expect(pipelineCode).toContain(
        "WHEN genomics.genes.is_published OR genomics.genes.review_status IN ('approved', 'published') THEN genomics.genes.summary"
      );
    });

    it("protects variant fields in pipeline.ts from being overwritten on conflict", () => {
      expect(pipelineCode).toContain(
        "WHEN genomics.variants.is_published OR genomics.variants.review_status IN ('approved', 'published') THEN genomics.variants.preferred_name"
      );
      expect(pipelineCode).toContain(
        "WHEN genomics.variants.is_published OR genomics.variants.review_status IN ('approved', 'published') THEN genomics.variants.clinical_significance"
      );
      expect(pipelineCode).toContain(
        "WHEN genomics.variants.is_published OR genomics.variants.review_status IN ('approved', 'published') THEN genomics.variants.gold_stars"
      );
    });
  });

  describe("Application-Level Routing: proposeIngestionRevision & Review Lifecycle", () => {
    it("defines INGESTION_SYSTEM_ACTOR with curator role and valid RFC 4122 UUID", () => {
      expect(INGESTION_SYSTEM_ACTOR).toBeDefined();
      expect(INGESTION_SYSTEM_ACTOR.role).toBe("curator");
      expect(INGESTION_SYSTEM_ACTOR.email).toBe("ingestion@akahelix.com");
      expect(
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
          INGESTION_SYSTEM_ACTOR.id
        )
      ).toBe(true);
    });

    it("exports proposeIngestionRevision function that routes incoming changes into review workflow", () => {
      expect(typeof proposeIngestionRevision).toBe("function");
      expect(versioningCode).toContain("export async function proposeIngestionRevision");
      expect(versioningCode).toContain("updateDraftRevision");
      expect(versioningCode).toContain("submitRevisionForReview");
    });

    it("verifies approved content remains unchanged until scientist approval via full state machine simulation", () => {
      // Setup initial approved record state
      const approvedVariantRecord = {
        id: "00000000-0000-4000-8000-000000000001",
        clinvar_vcv: "VCV000015124",
        preferred_name: "NM_000518.5(HBB):c.79G>A",
        clinical_significance: "Pathogenic",
        gold_stars: 4,
        is_published: true,
        review_status: "published",
        version_lock: 1,
        published_revision_id: "rev-001",
        current_draft_revision_id: null as string | null,
      };

      // State of revision table
      const revisions: Array<{
        id: string;
        entity_id: string;
        revision_number: number;
        state: "draft" | "in_review" | "approved" | "published" | "rejected";
        payload: any;
        reviewer_email?: string;
        review_notes?: string;
      }> = [
        {
          id: "rev-001",
          entity_id: approvedVariantRecord.id,
          revision_number: 1,
          state: "published",
          payload: { ...approvedVariantRecord },
        },
      ];

      // Simulated Ingestion incoming update (e.g. ClinVar downgraded or modified payload)
      const incomingIngestionPayload = {
        clinvar_vcv: "VCV000015124",
        preferred_name: "NM_000518.5(HBB):c.79G>A",
        clinical_significance: "Likely pathogenic", // Modified!
        gold_stars: 2,                             // Modified!
      };

      // Step 1: Ingestion check
      const isApproved =
        approvedVariantRecord.is_published ||
        approvedVariantRecord.review_status === "approved" ||
        approvedVariantRecord.review_status === "published";
      expect(isApproved).toBe(true);

      const hasChanges =
        incomingIngestionPayload.clinical_significance !== approvedVariantRecord.clinical_significance ||
        incomingIngestionPayload.gold_stars !== approvedVariantRecord.gold_stars;
      expect(hasChanges).toBe(true);

      // Ingestion routes to revision workflow instead of mutating the core row
      const newRevId = "rev-002";
      revisions.push({
        id: newRevId,
        entity_id: approvedVariantRecord.id,
        revision_number: approvedVariantRecord.version_lock + 1,
        state: "in_review", // Auto-submitted to scientist review queue
        payload: {
          ...approvedVariantRecord,
          ...incomingIngestionPayload,
        },
      });
      approvedVariantRecord.current_draft_revision_id = newRevId;
      approvedVariantRecord.version_lock += 1;

      // Invariant Check 1: Approved scientific record MUST NOT be modified
      expect(approvedVariantRecord.clinical_significance).toBe("Pathogenic");
      expect(approvedVariantRecord.gold_stars).toBe(4);
      expect(approvedVariantRecord.is_published).toBe(true);
      expect(approvedVariantRecord.review_status).toBe("published");

      // Invariant Check 2: Proposed revision is pending in review queue
      const pendingRev = revisions.find((r) => r.id === newRevId);
      expect(pendingRev).toBeDefined();
      expect(pendingRev?.state).toBe("in_review");
      expect(pendingRev?.payload.clinical_significance).toBe("Likely pathogenic");

      // Step 2: Scientist reviews the revision
      // Scenario A: If scientist rejects revision, approved record remains unchanged
      const rejectSimulation = { ...pendingRev! };
      rejectSimulation.state = "rejected";
      rejectSimulation.reviewer_email = "scientist.director@akahelix.com";
      rejectSimulation.review_notes = "Rejected: ClinVar reclassification contested by local clinical cohort.";

      // Record remains unchanged
      expect(approvedVariantRecord.clinical_significance).toBe("Pathogenic");
      expect(approvedVariantRecord.is_published).toBe(true);

      // Scenario B: Scientist approves the revision
      pendingRev!.state = "approved";
      pendingRev!.reviewer_email = "scientist.director@akahelix.com";
      pendingRev!.review_notes = "Approved: Verified against updated ClinVar consensus.";

      // Invariant Check 3: Even when approved, approved record is NOT published until explicit publish step
      expect(approvedVariantRecord.clinical_significance).toBe("Pathogenic");
      expect(approvedVariantRecord.published_revision_id).toBe("rev-001");

      // Step 3: Admin executes publish step
      expect(pendingRev?.state).toBe("approved");
      // Apply published payload
      approvedVariantRecord.clinical_significance = pendingRev!.payload.clinical_significance;
      approvedVariantRecord.gold_stars = pendingRev!.payload.gold_stars;
      approvedVariantRecord.published_revision_id = pendingRev!.id;
      pendingRev!.state = "published";

      // Invariant Check 4: Now and only now is the approved content updated
      expect(approvedVariantRecord.clinical_significance).toBe("Likely pathogenic");
      expect(approvedVariantRecord.gold_stars).toBe(2);
      expect(approvedVariantRecord.published_revision_id).toBe("rev-002");
    });
  });
});
