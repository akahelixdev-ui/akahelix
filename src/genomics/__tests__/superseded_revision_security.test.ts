import { describe, it, expect, beforeAll } from "vitest";
import fs from "fs";
import path from "path";
import { neon } from "@neondatabase/serverless";
import {
  createDraftRecord,
  updateDraftRevision,
  submitRevisionForReview,
  reviewRevision,
  publishRevision,
  VersioningError,
} from "../services/versioning.server";

// Self-loading .env fallback for test runner
if (!process.env["DATABASE_URL"]) {
  try {
    const envPath = path.resolve(process.cwd(), ".env");
    if (fs.existsSync(envPath)) {
      const envContent = fs.readFileSync(envPath, "utf-8");
      for (const line of envContent.split("\n")) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith("#")) continue;
        const eqIdx = trimmed.indexOf("=");
        if (eqIdx > 0) {
          const key = trimmed.slice(0, eqIdx).trim();
          let val = trimmed.slice(eqIdx + 1).trim();
          if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
            val = val.slice(1, -1);
          }
          if (!process.env[key]) {
            process.env[key] = val;
          }
        }
      }
    }
  } catch (err) {
    console.warn("Failed to load .env file for test suite:", err);
  }
}

describe("Superseded Revision Security & Molecular Nomenclature Integrity (Staging)", () => {
  const dbUrl = process.env.DATABASE_URL;
  if (!dbUrl) {
    throw new Error("DATABASE_URL is required for staging tests");
  }
  const sql = neon(dbUrl);

  const testActor = {
    id: "test-curator-sec",
    userId: "test-curator-sec",
    email: "curator-sec@akahelix.test",
    role: "curator",
  };

  const testDirector = {
    id: "test-director-sec",
    userId: "test-director-sec",
    email: "director-sec@akahelix.test",
    role: "director",
  };

  const testAdmin = {
    id: "test-admin-sec",
    userId: "test-admin-sec",
    email: "admin-sec@akahelix.test",
    role: "admin",
  };

  let testDiseaseId: string;
  let rev1Id: string;
  let rev2Id: string;

  beforeAll(async () => {
    // Create an isolated test disease with 2 revisions
    const timestamp = Date.now();
    const slug = `security-audit-test-${timestamp}`;

    const res1 = await createDraftRecord({
      entityType: "disease",
      data: {
        slug,
        name: `Security Audit Test Disease ${timestamp}`,
        definition: "Test disease for testing superseded revision security and concurrency controls.",
      },
      provenance: {
        source_id: "sec_test_suite",
        references: [{ pmid: "38492011" }],
      },
      changeSummary: "Revision 1 - baseline draft",
      actor: testActor,
    });
    testDiseaseId = res1.entityId;
    rev1Id = res1.revision.id;

    // Create Revision 2 on the same entity
    const [diseaseRow] = await sql`SELECT version_lock FROM genomics.diseases WHERE id = ${testDiseaseId}::uuid`;
    const res2 = await updateDraftRevision({
      entityType: "disease",
      entityId: testDiseaseId,
      expectedVersionLock: Number(diseaseRow.version_lock),
      data: {
        slug,
        name: `Security Audit Test Disease ${timestamp} Updated`,
        definition: "Updated test disease definition for revision 2.",
      },
      provenance: {
        source_id: "sec_test_suite",
        references: [{ pmid: "38492011" }],
      },
      changeSummary: "Revision 2 - newer draft",
      actor: testActor,
    });
    rev2Id = res2.revision.id;
  }, 30000);

  it("blocks submission of a superseded revision with 409 SUPERSEDED_REVISION", async () => {
    // Attempting to submit rev1 (which has rev2 newer than it)
    await expect(
      submitRevisionForReview({
        revisionId: rev1Id,
        actor: testActor,
      })
    ).rejects.toMatchObject({
      status: 409,
      code: "SUPERSEDED_REVISION",
    });
  });

  it("blocks review and approval of a superseded revision with 409 SUPERSEDED_REVISION", async () => {
    // Manually force rev1 into in_review state to simulate concurrent submission
    await sql`UPDATE genomics.record_revisions SET state = 'in_review' WHERE id = ${rev1Id}::uuid`;

    await expect(
      reviewRevision({
        revisionId: rev1Id,
        decision: "approved",
        notes: "Attempted approval on superseded revision",
        actor: testDirector,
      })
    ).rejects.toMatchObject({
      status: 409,
      code: "SUPERSEDED_REVISION",
    });
  });

  it("blocks publishing of a superseded revision with 409 SUPERSEDED_REVISION", async () => {
    // Manually force rev1 into approved state to simulate race condition
    await sql`UPDATE genomics.record_revisions SET state = 'approved' WHERE id = ${rev1Id}::uuid`;

    const [diseaseRow] = await sql`SELECT version_lock FROM genomics.diseases WHERE id = ${testDiseaseId}::uuid`;

    await expect(
      publishRevision({
        revisionId: rev1Id,
        expectedVersionLock: Number(diseaseRow.version_lock),
        actor: testAdmin,
      })
    ).rejects.toMatchObject({
      status: 409,
      code: "SUPERSEDED_REVISION",
    });
  }, 15000);

  it("blocks publishing with mismatched expectedVersionLock with 409 CONCURRENT_EDIT_CONFLICT", async () => {
    // rev2 is the latest revision. Submit and approve it.
    await submitRevisionForReview({
      revisionId: rev2Id,
      actor: testActor,
    });

    await reviewRevision({
      revisionId: rev2Id,
      decision: "approved",
      notes: "Valid approval on latest revision",
      actor: testDirector,
    });

    // Attempt publish with stale version_lock
    await expect(
      publishRevision({
        revisionId: rev2Id,
        expectedVersionLock: 99999, // Intentional mismatch
        actor: testAdmin,
      })
    ).rejects.toMatchObject({
      status: 409,
      code: "CONCURRENT_EDIT_CONFLICT",
    });
  }, 15000);

  it("verifies zero placeholder 'N' alleles exist across all staging variants", async () => {
    const invalidVariants = await sql`
      SELECT id, clinvar_vcv, preferred_name, ref_allele, alt_allele
      FROM genomics.variants
      WHERE ref_allele = 'N' OR alt_allele = 'N'
    `;
    expect(invalidVariants).toHaveLength(0);
  });

  it("verifies zero discordant gene variants are associated with Marfan Syndrome", async () => {
    const discordantVariants = await sql`
      SELECT v.clinvar_vcv, g.symbol as gene_symbol
      FROM genomics.variant_disease_relationships vd
      JOIN genomics.diseases d ON d.id = vd.disease_id
      JOIN genomics.variants v ON v.id = vd.variant_id
      JOIN genomics.variant_gene_relationships vg ON vg.variant_id = v.id
      JOIN genomics.genes g ON g.id = vg.gene_id
      WHERE d.slug = 'marfan-syndrome'
        AND g.symbol != 'FBN1'
    `;
    expect(discordantVariants).toHaveLength(0);
  });
});
