import { describe, it, expect, beforeAll } from "vitest";
import { neon } from "@neondatabase/serverless";
import type { AuthenticatedUser } from "../services/auth.server";
import {
  compareRevisions,
  createDraftRecord,
  listEntityRevisions,
  publishRevision,
  quarantineRecord,
  restoreRevisionAsDraft,
  reviewRevision,
  submitRevisionForReview,
  updateDraftRevision,
  VersioningError,
} from "../services/versioning.server";
import { getVariantByIdOrVcv, searchGenomics } from "../db/client";

const P1_DB_URL = process.env["P1_DATABASE_URL"];
const runIfIsolated = P1_DB_URL ? describe : describe.skip;

const curatorActor: AuthenticatedUser = {
  id: "00000000-0000-4000-8000-00000000c101",
  email: "p1.curator@akahelix.com",
  name: "P1 Curator",
  role: "curator",
  sessionToken: "p1_curator_token",
  authProvider: "clerk",
  mfaVerified: true,
};

const directorActor: AuthenticatedUser = {
  id: "00000000-0000-4000-8000-00000000d102",
  email: "p1.director@akahelix.com",
  name: "P1 Director",
  role: "director",
  sessionToken: "p1_director_token",
  authProvider: "clerk",
  mfaVerified: true,
};

const adminActor: AuthenticatedUser = {
  id: "00000000-0000-4000-8000-00000000a103",
  email: "p1.admin@akahelix.com",
  name: "P1 Admin",
  role: "admin",
  sessionToken: "p1_admin_token",
  authProvider: "clerk",
  mfaVerified: true,
};

runIfIsolated("P1 — Scientific Record Versioning, Immutability, RBAC & Lifecycle (Isolated Dev DB)", () => {
  const suffix = Date.now().toString().slice(-6);
  let sql: ReturnType<typeof neon>;
  let prevDbUrl: string | undefined;

  beforeAll(() => {
    sql = neon(P1_DB_URL!);
    prevDbUrl = process.env["DATABASE_URL"];
    // Point db/client.ts public queries at the isolated P1 branch for public visibility tests
    process.env["DATABASE_URL"] = P1_DB_URL!;
    return () => {
      if (prevDbUrl !== undefined) process.env["DATABASE_URL"] = prevDbUrl;
    };
  });

  it("enforces Zod validation and duplicate detection", async () => {
    await expect(
      createDraftRecord({
        entityType: "disease",
        data: { slug: "INVALID SLUG!", name: "X" },
        actor: curatorActor,
        databaseUrl: P1_DB_URL,
      })
    ).rejects.toMatchObject({ status: 400, code: "VALIDATION_ERROR" });

    // Existing published disease 'sickle-cell-disease' or duplicate slug
    const slug = `p1-test-disease-${suffix}`;
    await createDraftRecord({
      entityType: "disease",
      data: { slug, name: `P1 Test Disease ${suffix}`, mondo_id: `MONDO:00${suffix}` },
      provenance: { source_id: "akahelix_curation", external_ids: { mondo: `MONDO:00${suffix}` } },
      actor: curatorActor,
      databaseUrl: P1_DB_URL,
    });

    await expect(
      createDraftRecord({
        entityType: "disease",
        data: { slug, name: `Duplicate Disease ${suffix}` },
        actor: curatorActor,
        databaseUrl: P1_DB_URL,
      })
    ).rejects.toMatchObject({ status: 409, code: "DUPLICATE_RECORD" });
  }, 30000);

  it("runs full draft -> in_review -> approved -> published lifecycle with draft/published separation, conflicting assertions, comparison, restore & quarantine", async () => {
    const vcv = `VCV99${suffix}`;
    const testPos = 9000000 + Number(suffix);
    const created = await createDraftRecord({
      entityType: "variant",
      data: {
        clinvar_vcv: vcv,
        preferred_name: `NM_000518.5(HBB):c.999A>G (P1 ${suffix})`,
        hgvs_cdna: "NM_000518.5:c.999A>G",
        assembly: "GRCh38",
        transcript_version: "NM_000518.5",
        chromosome: "11",
        position_vcf: testPos,
        ref_allele: "A",
        alt_allele: "G",
        clinical_significance: "Uncertain significance",
        gold_stars: 1,
        conflicting_assertions: [
          {
            scv_accession: `SCV9901${suffix}`,
            submitter_name: "Lab Alpha",
            clinical_significance: "Pathogenic",
          },
          {
            scv_accession: `SCV9902${suffix}`,
            submitter_name: "Lab Beta",
            clinical_significance: "Uncertain significance",
          },
        ],
      },
      provenance: {
        source_id: "clinvar",
        assembly: "GRCh38",
        transcript_version: "NM_000518.5",
        external_ids: { clinvar_vcv: vcv },
      },
      changeSummary: "Initial curated variant draft",
      actor: curatorActor,
      databaseUrl: P1_DB_URL,
    });

    const rev1Id = created.revision.id;
    expect(created.revision.state).toBe("draft");
    expect(created.revision.revision_number).toBe(1);

    // 1. Draft MUST NOT appear in public APIs
    const publicBeforePublish = await getVariantByIdOrVcv(vcv);
    expect(publicBeforePublish).toBeNull();

    // 2. Submit for review (curator)
    const inReview = await submitRevisionForReview({
      revisionId: rev1Id,
      actor: curatorActor,
      databaseUrl: P1_DB_URL,
    });
    expect((inReview as any).state).toBe("in_review");

    // 3. RBAC: Curator cannot review/approve; Director cannot publish
    await expect(
      reviewRevision({
        revisionId: rev1Id,
        decision: "approved",
        notes: "Curator trying to approve",
        actor: curatorActor,
        databaseUrl: P1_DB_URL,
      })
    ).rejects.toMatchObject({ status: 403, code: "FORBIDDEN" });

    // 4. Director approves rev1
    const approved = await reviewRevision({
      revisionId: rev1Id,
      decision: "approved",
      notes: "Verified HGVS and conflicting SCV assertions",
      actor: directorActor,
      databaseUrl: P1_DB_URL,
    });
    expect((approved as any).state).toBe("approved");

    // Director cannot publish (admin-only)
    await expect(
      publishRevision({
        revisionId: rev1Id,
        actor: directorActor,
        databaseUrl: P1_DB_URL,
      })
    ).rejects.toMatchObject({ status: 403, code: "FORBIDDEN" });

    // 5. Admin publishes rev1 transactionally
    const published = await publishRevision({
      revisionId: rev1Id,
      expectedVersionLock: 1,
      actor: adminActor,
      databaseUrl: P1_DB_URL,
    });
    expect(published.state).toBe("published");

    // Public API now exposes approved, published, non-quarantined variant with conflicting assertions
    const publicAfterPublish: any = await getVariantByIdOrVcv(vcv);
    expect(publicAfterPublish).not.toBeNull();
    expect(publicAfterPublish.transcript_version).toBe("NM_000518.5");
    expect(publicAfterPublish.assertions.length).toBe(2);

    // 6. Concurrent edit protection: stale version_lock=1 must fail (now 2)
    await expect(
      updateDraftRevision({
        entityType: "variant",
        entityId: created.entityId,
        expectedVersionLock: 1,
        data: {
          clinvar_vcv: vcv,
          preferred_name: "Stale Edit",
          assembly: "GRCh38",
          transcript_version: "NM_000518.5",
        },
        actor: curatorActor,
        databaseUrl: P1_DB_URL,
      })
    ).rejects.toMatchObject({ status: 409, code: "CONCURRENT_EDIT_CONFLICT" });

    // 7. Create Draft Revision #2 (must NOT alter public data)
    const rev2Res = await updateDraftRevision({
      entityType: "variant",
      entityId: created.entityId,
      expectedVersionLock: 2,
      data: {
        clinvar_vcv: vcv,
        preferred_name: `NM_000518.5(HBB):c.999A>G (UPDATED DRAFT ${suffix})`,
        hgvs_cdna: "NM_000518.5:c.999A>G",
        assembly: "GRCh38",
        transcript_version: "NM_000518.5",
        chromosome: "11",
        position_vcf: testPos,
        ref_allele: "A",
        alt_allele: "G",
        clinical_significance: "Pathogenic",
        gold_stars: 2,
      },
      changeSummary: "Updated clinical significance in draft",
      actor: curatorActor,
      databaseUrl: P1_DB_URL,
    });
    expect(rev2Res.revision.revision_number).toBe(2);
    expect(rev2Res.revision.state).toBe("draft");

    // Public data MUST still show Revision #1!
    const publicDuringDraft: any = await getVariantByIdOrVcv(vcv);
    expect(publicDuringDraft.preferred_name).toBe(`NM_000518.5(HBB):c.999A>G (P1 ${suffix})`);
    expect(publicDuringDraft.clinical_significance).toBe("Uncertain significance");

    // 8. Revision comparison
    const diff = await compareRevisions({
      revisionAId: rev1Id,
      revisionBId: rev2Res.revision.id,
      databaseUrl: P1_DB_URL,
    });
    expect(diff.payloadDiffs.some((d) => d.field === "clinical_significance")).toBe(true);

    // 9. Version restoration (creates Revision #3 as draft from Revision #1)
    const restored = await restoreRevisionAsDraft({
      revisionId: rev1Id,
      expectedVersionLock: rev2Res.versionLock,
      actor: curatorActor,
      databaseUrl: P1_DB_URL,
    });
    expect(restored.revision.revision_number).toBe(3);
    expect(restored.revision.restored_from_revision_id).toBe(rev1Id);

    // 10. Quarantine hides record from public APIs immediately
    await quarantineRecord({
      entityType: "variant",
      entityId: created.entityId,
      reason: "P1 verification quarantine test",
      actor: adminActor,
      databaseUrl: P1_DB_URL,
    });
    const publicAfterQuarantine = await getVariantByIdOrVcv(vcv);
    expect(publicAfterQuarantine).toBeNull();
    const searchAfterQuarantine = await searchGenomics(vcv, { category: "variants" });
    expect(searchAfterQuarantine.variants.length).toBe(0);

    const revisions = await listEntityRevisions({
      entityType: "variant",
      entityId: created.entityId,
      databaseUrl: P1_DB_URL,
    });
    expect(revisions.length).toBe(3);
  }, 90000);

  it("prevents self-approval, enforces rejection terminal state, and verifies DB immutability & append-only triggers", async () => {
    const geneSym = `P1G${suffix}`;
    const created = await createDraftRecord({
      entityType: "gene",
      data: { symbol: geneSym, name: `P1 Test Gene ${suffix}`, chromosome: "11" },
      actor: directorActor,
      databaseUrl: P1_DB_URL,
    });

    await submitRevisionForReview({
      revisionId: created.revision.id,
      actor: directorActor,
      databaseUrl: P1_DB_URL,
    });

    // Self-approval MUST be blocked (director authored the draft, cannot approve it)
    await expect(
      reviewRevision({
        revisionId: created.revision.id,
        decision: "approved",
        notes: "Self-approval attempt",
        actor: directorActor,
        databaseUrl: P1_DB_URL,
      })
    ).rejects.toMatchObject({ status: 403, code: "SELF_APPROVAL_FORBIDDEN" });

    // Admin rejects the revision
    const rejected = await reviewRevision({
      revisionId: created.revision.id,
      decision: "rejected",
      notes: "Insufficient evidence for gene curation",
      actor: adminActor,
      databaseUrl: P1_DB_URL,
    });
    expect((rejected as any).state).toBe("rejected");

    // Cannot publish a rejected revision
    await expect(
      publishRevision({
        revisionId: created.revision.id,
        actor: adminActor,
        databaseUrl: P1_DB_URL,
      })
    ).rejects.toMatchObject({ status: 409, code: "INVALID_STATE_TRANSITION" });

    // DB immutability triggers: cannot mutate payload or delete from record_revisions
    await expect(
      sql`UPDATE genomics.record_revisions SET payload = '{}'::jsonb WHERE id = ${created.revision.id}::uuid`
    ).rejects.toThrow(/immutable/i);

    await expect(
      sql`DELETE FROM genomics.record_revisions WHERE id = ${created.revision.id}::uuid`
    ).rejects.toThrow(/immutable|cannot be deleted/i);

    // DB append-only trigger on audit_logs
    await expect(
      sql`DELETE FROM genomics.audit_logs WHERE entity_id = ${created.entityId}`
    ).rejects.toThrow(/append-only/i);
  }, 30000);

  it("supports phenotype, publication, and relationship versioned drafts", async () => {
    const d = await createDraftRecord({
      entityType: "disease",
      data: { slug: `p1-rel-dis-${suffix}`, name: `P1 Rel Disease ${suffix}` },
      actor: curatorActor,
      databaseUrl: P1_DB_URL,
    });
    const g = await createDraftRecord({
      entityType: "gene",
      data: { symbol: `P1RG${suffix}`, name: `P1 Rel Gene ${suffix}` },
      actor: curatorActor,
      databaseUrl: P1_DB_URL,
    });
    const rel = await createDraftRecord({
      entityType: "disease_gene",
      data: { disease_id: d.entityId, gene_id: g.entityId, relationship_type: "causative", evidence_level: "Definitive" },
      actor: curatorActor,
      databaseUrl: P1_DB_URL,
    });
    expect(rel.revision.entity_type).toBe("disease_gene");

    const phen = await createDraftRecord({
      entityType: "phenotype",
      data: { hpo_id: `HP:99${suffix}`, term: `P1 Phenotype ${suffix}` },
      actor: curatorActor,
      databaseUrl: P1_DB_URL,
    });
    expect(phen.revision.entity_type).toBe("phenotype");

    const pub = await createDraftRecord({
      entityType: "publication",
      data: { pmid: `999${suffix}`, title: `P1 Scientific Reference ${suffix}`, pub_year: 2026 },
      actor: curatorActor,
      databaseUrl: P1_DB_URL,
    });
    expect(pub.revision.entity_type).toBe("publication");
  }, 30000);
});
