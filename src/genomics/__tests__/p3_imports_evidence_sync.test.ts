import { describe, it, expect, beforeAll } from "vitest";
import { neon } from "@neondatabase/serverless";
import * as XLSX from "xlsx";
import type { AuthenticatedUser } from "../services/auth.server";
import {
  executeBulkImport,
  generateImportTemplate,
  getEvidenceSignedDownload,
  importExternalScientificRecord,
  parseAndValidateBulkImport,
  uploadEvidenceAttachment,
} from "../services/imports/bulk_import.server";
import { getVariantByIdOrVcv } from "../db/client";
import { deleteR2Object, isR2Configured } from "../services/storage/r2.server";

const P1_DB_URL = process.env["P1_DATABASE_URL"];
const runIfIsolated = P1_DB_URL ? describe : describe.skip;

const curatorActor: AuthenticatedUser = {
  id: "00000000-0000-4000-8000-00000000c301",
  email: "p3.curator@akahelix.com",
  name: "P3 Curator",
  role: "curator",
  sessionToken: "p3_curator_token",
  authProvider: "clerk",
  mfaVerified: true,
};

runIfIsolated("P3 — Bulk Imports, R2 Evidence Storage, Malware Quarantine & External Provenance (Isolated Dev DB)", () => {
  const suffix = Date.now().toString().slice(-6);
  let sql: ReturnType<typeof neon>;
  let prevDbUrl: string | undefined;

  beforeAll(() => {
    sql = neon(P1_DB_URL!);
    prevDbUrl = process.env["DATABASE_URL"];
    process.env["DATABASE_URL"] = P1_DB_URL!;
    return () => {
      if (prevDbUrl !== undefined) process.env["DATABASE_URL"] = prevDbUrl;
    };
  });

  it("generates entity-specific templates in CSV, TSV, XLSX and JSON", () => {
    for (const fmt of ["csv", "tsv", "xlsx", "json"] as const) {
      const tpl = generateImportTemplate("variant", fmt);
      expect(tpl.filename).toBe(`akahelix_variant_template.${fmt}`);
      expect(tpl.body.length).toBeGreaterThan(10);
    }
  });

  it("validates CSV/TSV/XLSX/JSON with column mapping, rejects invalid rows, detects duplicate files & keeps drafts unpublished", async () => {
    const vcv1 = `VCV771${suffix}`;
    const vcv2 = `VCV772${suffix}`;
    const csvText = [
      "ClinVarAcc,Name,RefBuild,Transcript,Sig",
      `${vcv1},NM_000518.5(HBB):c.771A>T,GRCh38,NM_000518.5,Pathogenic`,
      `${vcv2},,GRCh38,NM_000518.5,Benign`, // invalid: missing preferred_name
      `${vcv1},NM_000518.5(HBB):c.771A>T,GRCh38,NM_000518.5,Pathogenic`, // in-file duplicate
    ].join("\n");

    const mapping = {
      ClinVarAcc: "clinvar_vcv",
      Name: "preferred_name",
      RefBuild: "assembly",
      Transcript: "transcript_version",
      Sig: "clinical_significance",
    };

    const preview = await parseAndValidateBulkImport({
      entityType: "variant",
      filename: `variants_${suffix}.csv`,
      bytes: new TextEncoder().encode(csvText),
      columnMapping: mapping,
      databaseUrl: P1_DB_URL,
    });
    expect(preview.acceptedRows.length).toBe(1);
    expect(preview.rejectedRows.length).toBe(1);
    expect(preview.duplicateRows.length).toBe(1);

    const execRes = await executeBulkImport({
      entityType: "variant",
      filename: `variants_${suffix}.csv`,
      bytes: new TextEncoder().encode(csvText),
      columnMapping: mapping,
      actor: curatorActor,
      idempotencyKey: `p3-idem-${suffix}`,
      databaseUrl: P1_DB_URL,
    });
    expect(execRes.deduplicated).toBe(false);
    expect((execRes.job as any).records_accepted).toBe(1);
    expect((execRes.job as any).records_rejected).toBe(1);
    expect((execRes.job as any).records_duplicated).toBe(1);
    if (isR2Configured()) {
      expect((execRes.job as any).r2_key).toMatch(/^dev-p3\/imports\//);
      expect((execRes.job as any).r2_report_key).toMatch(/^dev-p3\/reports\//);
    }

    // Imported record MUST remain unpublished (hidden from public API)
    const pub = await getVariantByIdOrVcv(vcv1);
    expect(pub).toBeNull();

    // Idempotency key returns existing job without duplicating
    const idemRes = await executeBulkImport({
      entityType: "variant",
      filename: `variants_${suffix}.csv`,
      bytes: new TextEncoder().encode(csvText),
      columnMapping: mapping,
      actor: curatorActor,
      idempotencyKey: `p3-idem-${suffix}`,
      databaseUrl: P1_DB_URL,
    });
    expect(idemRes.deduplicated).toBe(true);

    // Duplicate file (different idempotency key, same bytes) -> 409 DUPLICATE_FILE
    await expect(
      executeBulkImport({
        entityType: "variant",
        filename: `variants_${suffix}_copy.csv`,
        bytes: new TextEncoder().encode(csvText),
        columnMapping: mapping,
        actor: curatorActor,
        idempotencyKey: `p3-idem-dup-${suffix}`,
        databaseUrl: P1_DB_URL,
      })
    ).rejects.toMatchObject({ status: 409, code: "DUPLICATE_FILE" });

    // XLSX parsing check
    const ws = XLSX.utils.json_to_sheet([{ hpo_id: `HP:77${suffix}`, term: `P3 XLSX Term ${suffix}` }]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "phenotype");
    const xlsxBuf = new Uint8Array(XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer);
    const xlsxPreview = await parseAndValidateBulkImport({
      entityType: "phenotype",
      filename: `phen_${suffix}.xlsx`,
      bytes: xlsxBuf,
      databaseUrl: P1_DB_URL,
    });
    expect(xlsxPreview.acceptedRows.length).toBe(1);
  }, 60000);

  it("quarantines unsafe/EICAR uploads and supports private R2 evidence attachments with short-lived signed URLs", async () => {
    const eicar = "X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*";
    let quarantineKey: string | undefined;
    try {
      await parseAndValidateBulkImport({
        entityType: "gene",
        filename: `malware_${suffix}.csv`,
        bytes: new TextEncoder().encode(eicar),
        databaseUrl: P1_DB_URL,
      });
      throw new Error("Expected malware upload to be rejected");
    } catch (err: any) {
      expect(err.status).toBe(422);
      expect(err.code).toBe("MALWARE_OR_UNSAFE_CONTENT");
      quarantineKey = err.details?.quarantineKey;
    } finally {
      if (quarantineKey) await deleteR2Object(quarantineKey).catch(() => {});
    }

    if (isR2Configured()) {
      const dummyEntityId = "00000000-0000-4000-8000-00000000e301";
      const content = `Evidence report for P3 ${suffix}`;
      const att = await uploadEvidenceAttachment({
        entityType: "variant",
        entityId: dummyEntityId,
        filename: `evidence_${suffix}.txt`,
        bytes: new TextEncoder().encode(content),
        contentType: "text/plain",
        description: "P3 verification evidence",
        actor: curatorActor,
        databaseUrl: P1_DB_URL,
      });
      expect((att as any).r2_key).toMatch(/^dev-p3\/evidence\//);

      const dl = await getEvidenceSignedDownload({
        attachmentId: (att as any).id,
        expiresSeconds: 120,
        databaseUrl: P1_DB_URL,
      });
      expect(dl.expiresSeconds).toBe(120);
      expect(dl.signedUrl).toContain("X-Amz-Expires=120");
      const fetched = await fetch(dl.signedUrl);
      expect(fetched.status).toBe(200);
      expect(await fetched.text()).toBe(content);

      await deleteR2Object((att as any).r2_key).catch(() => {});
    }
  }, 30000);

  it("imports external HPO term as unpublished draft with preserved raw snapshot provenance", async () => {
    // Use unique HPO term that isn't already in DB or handle duplicate gracefully
    const res = await importExternalScientificRecord({
      source: "hpo",
      identifier: "HP:0001250", // Seizure
      actor: curatorActor,
      databaseUrl: P1_DB_URL,
    }).catch((err) => {
      // If HP:0001250 already exists in dev DB, that's valid duplicate protection
      if (err.code === "DUPLICATE_RECORD") return { duplicate: true };
      throw err;
    });
    expect(res).toBeDefined();
    if (!(res as any).duplicate) {
      expect((res as any).revision.state).toBe("draft");
      expect((res as any).snapshot.source_id).toBe("hpo");
    }
  }, 30000);
});
