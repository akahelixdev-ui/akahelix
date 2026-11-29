import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { neon, Pool } from "@neondatabase/serverless";
import type { AuthenticatedUser } from "../services/auth.server";
import {
  proposeIngestionRevision,
  reviewRevision,
  publishRevision,
  INGESTION_SYSTEM_ACTOR,
} from "../services/versioning.server";

const DB_URL =
  process.env["P1_DATABASE_URL"] ||
  process.env["DATABASE_URL"] ||
  "postgresql://neondb_owner:npg_YM2PKfgOZn0a@ep-noisy-dust-be1889zx-pooler.c-9.us-east-2.aws.neon.tech/neondb?sslmode=require";

const directorScientist: AuthenticatedUser = {
  id: "00000000-0000-4000-8000-00000000d102",
  email: "scientist.director@akahelix.com",
  name: "Dr. Director Scientist",
  role: "director",
  sessionToken: "director_token",
  authProvider: "clerk",
  mfaVerified: true,
};

const adminScientist: AuthenticatedUser = {
  id: "00000000-0000-4000-8000-00000000a103",
  email: "scientist.admin@akahelix.com",
  name: "Admin Scientist",
  role: "admin",
  sessionToken: "admin_token",
  authProvider: "clerk",
  mfaVerified: true,
};

describe("Real Neon Integration: Ingestion Protection, Revision Approval & Link Integrity", () => {
  const sql = neon(DB_URL);
  const suffix = Date.now().toString().slice(-6);

  // Entities created for this real integration run
  const diseaseSlug = `approved-thalassemia-${suffix}`;
  const geneSymbol = `HBB_IT_${suffix}`;
  const variantVcv = `VCV_IT_${suffix}`;
  const testPos = 8800000 + Number(suffix);

  let diseaseId: string;
  let geneId: string;
  let variantId: string;
  let dgrId: string;
  let vdrId: string;
  let vgrId: string;

  beforeAll(async () => {
    // 1. Create Baseline Approved Disease
    const [dis] = await sql`
      INSERT INTO genomics.diseases (
        slug, name, concept_id, omim_id, inheritance_mode, definition,
        curated_summary, review_status, is_published, version_lock
      )
      VALUES (
        ${diseaseSlug},
        'Original Approved Thalassemia',
        ${'CUI_' + suffix},
        '613985',
        'Autosomal recessive',
        'Original approved clinical definition for thalassemia.',
        'Original approved scientific summary.',
        'approved',
        true,
        1
      )
      RETURNING id
    `;
    diseaseId = (dis as any).id;

    // 2. Create Baseline Approved Gene
    const [gn] = await sql`
      INSERT INTO genomics.genes (
        symbol, name, entrez_gene_id, chromosome, cytogenetic_location,
        summary, review_status, is_published, version_lock
      )
      VALUES (
        ${geneSymbol},
        'Original Approved Hemoglobin Subunit Beta',
        ${'99' + suffix},
        '11',
        '11p15.4',
        'Original approved gene summary for HBB.',
        'approved',
        true,
        1
      )
      RETURNING id
    `;
    geneId = (gn as any).id;

    // 3. Create Baseline Approved Variant
    const [vr] = await sql`
      INSERT INTO genomics.variants (
        clinvar_vcv, preferred_name, assembly, chromosome, position_vcf,
        ref_allele, alt_allele, clinical_significance, review_status_clinvar,
        gold_stars, review_status, is_published, version_lock
      )
      VALUES (
        ${variantVcv},
        ${'NM_000518.5(' + geneSymbol + '):c.79G>A (p.Glu27Lys)'},
        'GRCh38',
        '11',
        ${testPos},
        'G',
        'A',
        'Pathogenic',
        'criteria provided, single submitter',
        3,
        'approved',
        true,
        1
      )
      RETURNING id
    `;
    variantId = (vr as any).id;

    // 4. Create Initial Revision #1 for the Approved Variant
    await sql`
      INSERT INTO genomics.record_revisions (
        entity_type, entity_id, revision_number, state, payload, provenance,
        change_summary, author_id, author_email, author_role, content_hash
      )
      VALUES (
        'variant',
        ${variantId}::uuid,
        1,
        'published',
        ${JSON.stringify({
          clinvar_vcv: variantVcv,
          preferred_name: 'NM_000518.5(' + geneSymbol + '):c.79G>A (p.Glu27Lys)',
          assembly: 'GRCh38',
          chromosome: '11',
          position_vcf: testPos,
          ref_allele: 'G',
          alt_allele: 'A',
          clinical_significance: 'Pathogenic',
          review_status_clinvar: 'criteria provided, single submitter',
          gold_stars: 3,
        })}::jsonb,
        '{}'::jsonb,
        'Initial approved variant baseline',
        ${adminScientist.id},
        ${adminScientist.email},
        'admin',
        'baseline-hash-001'
      )
    `;

    // 5. Create Linked Scientific Records
    // Disease-Gene link
    const [dgr] = await sql`
      INSERT INTO genomics.disease_gene_relationships (
        disease_id, gene_id, relationship_type, evidence_level,
        inheritance_pattern, source_id, curator_notes, review_status, is_published, version_lock
      )
      VALUES (
        ${diseaseId}::uuid, ${geneId}::uuid, 'causative', 'Definitive',
        'Autosomal recessive', 'ncbi_gene', 'Key baseline causative link', 'published', true, 1
      )
      RETURNING id
    `;
    dgrId = (dgr as any).id;

    // Variant-Disease link
    const [vdr] = await sql`
      INSERT INTO genomics.variant_disease_relationships (
        variant_id, disease_id, clinical_significance, review_status_clinvar, gold_stars
      )
      VALUES (
        ${variantId}::uuid, ${diseaseId}::uuid, 'Pathogenic', 'criteria provided, single submitter', 3
      )
      RETURNING id
    `;
    vdrId = (vdr as any).id;

    // Variant-Gene link
    const [vgr] = await sql`
      INSERT INTO genomics.variant_gene_relationships (
        variant_id, gene_id, relationship_type, consequence
      )
      VALUES (
        ${variantId}::uuid, ${geneId}::uuid, 'located_in', 'missense variant'
      )
      RETURNING id
    `;
    vgrId = (vgr as any).id;
  }, 30000);

  afterAll(async () => {
    // Clean up created test entities in reverse dependency order (record_revisions is immutable by design)
    try {
      if (vdrId) await sql`DELETE FROM genomics.variant_disease_relationships WHERE id = ${vdrId}::uuid`;
      if (vgrId) await sql`DELETE FROM genomics.variant_gene_relationships WHERE id = ${vgrId}::uuid`;
      if (dgrId) await sql`DELETE FROM genomics.disease_gene_relationships WHERE id = ${dgrId}::uuid`;
      if (variantId) await sql`DELETE FROM genomics.variants WHERE id = ${variantId}::uuid`;
      if (geneId) await sql`DELETE FROM genomics.genes WHERE id = ${geneId}::uuid`;
      if (diseaseId) await sql`DELETE FROM genomics.diseases WHERE id = ${diseaseId}::uuid`;
    } catch (e: any) {
      console.warn("Cleanup notice:", e.message);
    }
  });

  it("verifies INGESTION_SYSTEM_ACTOR has a valid RFC 4122 UUID recognized by PostgreSQL", async () => {
    // Test that Postgres parses the actor ID as a valid UUID without throwing
    const [res] = await sql`SELECT ${INGESTION_SYSTEM_ACTOR.id}::uuid AS valid_uuid`;
    expect((res as any).valid_uuid).toBe(INGESTION_SYSTEM_ACTOR.id);
  });

  it("prevents ingestion from overwriting approved Disease, Gene, and Variant, and routes incoming changes to review workflow", async () => {
    // =========================================================================
    // INGESTION RUN: Attempting to overwrite approved Disease, Gene, and Variant
    // =========================================================================

    // 1. Disease Ingestion Attack:
    // Query existing disease
    const [existingDis] = await sql`
      SELECT id, slug, name, definition, curated_summary, review_status, is_published, version_lock
      FROM genomics.diseases WHERE slug = ${diseaseSlug}
    `;
    const isDisApproved = Boolean(
      existingDis && ((existingDis as any).is_published || (existingDis as any).review_status === "approved")
    );
    expect(isDisApproved).toBe(true);

    // Ingestion detects approved status and routes incoming changes
    const disResult = await proposeIngestionRevision({
      entityType: "disease",
      entityId: (existingDis as any).id,
      expectedVersionLock: Number((existingDis as any).version_lock),
      data: {
        slug: diseaseSlug,
        name: "HACKED OVERWRITTEN DISEASE NAME",
        definition: "HACKED OVERWRITTEN DEFINITION",
        curated_summary: "HACKED OVERWRITTEN SUMMARY",
      },
      changeSummary: "Automated ingestion proposed update for disease",
      databaseUrl: DB_URL,
    });
    expect(disResult).not.toBeNull();
    expect(disResult?.revision.state).toBe("in_review");

    // Also execute the ON CONFLICT query to test SQL-level protection
    await sql`
      INSERT INTO genomics.diseases (
        slug, name, concept_id, omim_id, inheritance_mode, definition,
        curated_summary, review_status, is_published, is_quarantined
      )
      VALUES (
        ${diseaseSlug},
        'SQL_ATTACK_OVERWRITE_DISEASE',
        'CUI_ATTACK',
        '999999',
        'Dominant',
        'SQL_ATTACK_DEFINITION',
        'SQL_ATTACK_SUMMARY',
        'source_imported',
        false,
        false
      )
      ON CONFLICT (slug) DO UPDATE SET
        name = CASE
          WHEN genomics.diseases.is_published OR genomics.diseases.review_status IN ('approved', 'published') THEN genomics.diseases.name
          ELSE EXCLUDED.name
        END,
        definition = CASE
          WHEN genomics.diseases.is_published OR genomics.diseases.review_status IN ('approved', 'published') THEN genomics.diseases.definition
          ELSE EXCLUDED.definition
        END,
        curated_summary = CASE
          WHEN genomics.diseases.is_published OR genomics.diseases.review_status IN ('approved', 'published') THEN genomics.diseases.curated_summary
          ELSE EXCLUDED.curated_summary
        END,
        is_published = genomics.diseases.is_published
    `;

    // VERIFY DISEASE IN DB: Still has original approved content!
    const [finalDis] = await sql`SELECT * FROM genomics.diseases WHERE id = ${diseaseId}::uuid`;
    expect((finalDis as any).name).toBe("Original Approved Thalassemia");
    expect((finalDis as any).definition).toBe("Original approved clinical definition for thalassemia.");
    expect((finalDis as any).curated_summary).toBe("Original approved scientific summary.");
    expect((finalDis as any).is_published).toBe(true);

    // 2. Variant Ingestion Attack:
    const [existingVar] = await sql`
      SELECT id, clinvar_vcv, preferred_name, clinical_significance, gold_stars,
             review_status, is_published, version_lock
      FROM genomics.variants WHERE clinvar_vcv = ${variantVcv}
    `;
    const isVarApproved = Boolean(
      existingVar && ((existingVar as any).is_published || (existingVar as any).review_status === "approved")
    );
    expect(isVarApproved).toBe(true);

    // Ingestion routes incoming changes to revision
    const varResult = await proposeIngestionRevision({
      entityType: "variant",
      entityId: (existingVar as any).id,
      expectedVersionLock: Number((existingVar as any).version_lock),
      data: {
        clinvar_vcv: variantVcv,
        preferred_name: "NM_000518.5(" + geneSymbol + "):c.79G>A (p.Glu27Lys)",
        assembly: "GRCh38",
        chromosome: "11",
        position_vcf: testPos,
        ref_allele: "G",
        alt_allele: "A",
        clinical_significance: "Benign", // Attempted downgrade from Pathogenic!
        gold_stars: 1,                   // Attempted downgrade from 3!
      },
      changeSummary: "ClinVar ingestion proposed significance reclassification",
      databaseUrl: DB_URL,
    });
    expect(varResult).not.toBeNull();
    const proposedRevisionId = varResult!.revision.id;

    // Also execute the ON CONFLICT query to test SQL-level protection
    await sql`
      INSERT INTO genomics.variants (
        clinvar_vcv, preferred_name, assembly, chromosome, position_vcf,
        ref_allele, alt_allele, clinical_significance, review_status_clinvar,
        gold_stars, review_status, is_published, is_quarantined
      )
      VALUES (
        ${variantVcv},
        'SQL_ATTACK_VARIANT_NAME',
        'GRCh38',
        '11',
        ${testPos},
        'G',
        'A',
        'Benign',
        'criteria provided, single submitter',
        0,
        'source_imported',
        false,
        false
      )
      ON CONFLICT (clinvar_vcv) DO UPDATE SET
        preferred_name = CASE
          WHEN genomics.variants.is_published OR genomics.variants.review_status IN ('approved', 'published') THEN genomics.variants.preferred_name
          ELSE EXCLUDED.preferred_name
        END,
        clinical_significance = CASE
          WHEN genomics.variants.is_published OR genomics.variants.review_status IN ('approved', 'published') THEN genomics.variants.clinical_significance
          ELSE EXCLUDED.clinical_significance
        END,
        gold_stars = CASE
          WHEN genomics.variants.is_published OR genomics.variants.review_status IN ('approved', 'published') THEN genomics.variants.gold_stars
          ELSE EXCLUDED.gold_stars
        END,
        is_published = genomics.variants.is_published
    `;

    // VERIFY VARIANT IN DB: Still Pathogenic with 3 stars!
    const [varAfterIngest] = await sql`SELECT * FROM genomics.variants WHERE id = ${variantId}::uuid`;
    expect((varAfterIngest as any).clinical_significance).toBe("Pathogenic");
    expect((varAfterIngest as any).gold_stars).toBe(3);
    expect((varAfterIngest as any).is_published).toBe(true);

    // VERIFY REVISION IN DB: Created with INGESTION_SYSTEM_ACTOR in state 'in_review'
    const [dbRev] = await sql`SELECT * FROM genomics.record_revisions WHERE id = ${proposedRevisionId}::uuid`;
    expect((dbRev as any).author_id).toBe(INGESTION_SYSTEM_ACTOR.id);
    expect((dbRev as any).author_email).toBe("ingestion@akahelix.com");
    expect((dbRev as any).state).toBe("in_review");
    expect((dbRev as any).payload.clinical_significance).toBe("Benign");
    expect((dbRev as any).payload.gold_stars).toBe(1);

    // =========================================================================
    // SCIENTIST REVIEW: Scientist approves the proposed revision
    // =========================================================================
    const reviewedRev = await reviewRevision({
      revisionId: proposedRevisionId,
      decision: "approved",
      notes: "Scientist consensus panel approved the ClinVar reclassification.",
      actor: directorScientist,
      databaseUrl: DB_URL,
    });
    expect((reviewedRev as any).state).toBe("approved");
    expect((reviewedRev as any).reviewer_email).toBe(directorScientist.email);

    // VERIFY THAT EVEN AFTER APPROVAL, THE CORE RECORD REMAINS UNCHANGED UNTIL PUBLISH
    const [varAfterApproval] = await sql`SELECT * FROM genomics.variants WHERE id = ${variantId}::uuid`;
    expect((varAfterApproval as any).clinical_significance).toBe("Pathogenic");
    expect((varAfterApproval as any).gold_stars).toBe(3);

    // =========================================================================
    // ADMIN PUBLISH: Admin publishes the approved revision
    // =========================================================================
    const publishedRev = await publishRevision({
      revisionId: proposedRevisionId,
      actor: adminScientist,
      databaseUrl: DB_URL,
    });
    expect((publishedRev as any).state).toBe("published");

    // NOW AND ONLY NOW: The core record in DB transitions to the new scientific values
    const [varAfterPublish] = await sql`SELECT * FROM genomics.variants WHERE id = ${variantId}::uuid`;
    expect((varAfterPublish as any).clinical_significance).toBe("Benign");
    expect((varAfterPublish as any).gold_stars).toBe(1);
    expect((varAfterPublish as any).published_revision_id).toBe(proposedRevisionId);

    // =========================================================================
    // LINK INTEGRITY VERIFICATION: Ensure linked scientific records were NOT corrupted
    // =========================================================================
    const [finalDgr] = await sql`SELECT * FROM genomics.disease_gene_relationships WHERE id = ${dgrId}::uuid`;
    expect((finalDgr as any).disease_id).toBe(diseaseId);
    expect((finalDgr as any).gene_id).toBe(geneId);
    expect((finalDgr as any).relationship_type).toBe("causative");
    expect((finalDgr as any).evidence_level).toBe("Definitive");
    expect((finalDgr as any).curator_notes).toBe("Key baseline causative link");

    const [finalVdr] = await sql`SELECT * FROM genomics.variant_disease_relationships WHERE id = ${vdrId}::uuid`;
    expect((finalVdr as any).variant_id).toBe(variantId);
    expect((finalVdr as any).disease_id).toBe(diseaseId);
    expect((finalVdr as any).clinical_significance).toBe("Pathogenic");
    expect((finalVdr as any).gold_stars).toBe(3);

    const [finalVgr] = await sql`SELECT * FROM genomics.variant_gene_relationships WHERE id = ${vgrId}::uuid`;
    expect((finalVgr as any).variant_id).toBe(variantId);
    expect((finalVgr as any).gene_id).toBe(geneId);
    expect((finalVgr as any).relationship_type).toBe("located_in");
    expect((finalVgr as any).consequence).toBe("missense variant");
  }, 45000);
});
