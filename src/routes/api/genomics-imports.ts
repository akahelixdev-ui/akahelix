import { createFileRoute } from "@tanstack/react-router";
import { neon } from "@neondatabase/serverless";
import { assertAdminSession, assertSameOriginIfBrowser } from "@/genomics/services/auth.server";
import {
  executeBulkImport,
  generateImportTemplate,
  getEvidenceSignedDownload,
  ImportError,
  importExternalScientificRecord,
  listEvidenceAttachments,
  parseAndValidateBulkImport,
  uploadEvidenceAttachment,
  type ExternalSource,
  type ImportFormat,
} from "@/genomics/services/imports/bulk_import.server";
import { getR2Object, isR2Configured } from "@/genomics/services/storage/r2.server";
import { runIncrementalSync } from "@/genomics/services/sync/incremental_sync";
import { VersioningError, type VersionedEntityType } from "@/genomics/services/versioning.server";

function getSql() {
  const url = process.env["DATABASE_URL"];
  if (!url) throw new Error("DATABASE_URL is required");
  return neon(url);
}

function handleError(err: unknown): Response {
  if (err instanceof Response) return err;
  if (err instanceof ImportError || err instanceof VersioningError) {
    return Response.json(
      { error: err.code, message: err.message, ...(err.details ? { details: err.details } : {}) },
      { status: err.status }
    );
  }
  console.error("/api/genomics-imports error:", err);
  return Response.json({ error: "INTERNAL_ERROR", message: "Internal server error." }, { status: 500 });
}

function decodeBase64(b64: string): Uint8Array {
  const clean = b64.includes(",") ? b64.split(",").pop() || "" : b64;
  return new Uint8Array(Buffer.from(clean, "base64"));
}

export const Route = createFileRoute("/api/genomics-imports")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          await assertAdminSession(request, ["admin", "curator", "director"]);
          const url = new URL(request.url);
          const action = url.searchParams.get("action") || "jobs";

          if (action === "template") {
            const entityType = url.searchParams.get("entityType") || "variant";
            const format = (url.searchParams.get("format") || "csv") as ImportFormat;
            const tpl = generateImportTemplate(entityType, format);
            return new Response(tpl.body as any, {
              status: 200,
              headers: {
                "Content-Type": tpl.contentType,
                "Content-Disposition": `attachment; filename="${tpl.filename}"`,
              },
            });
          }

          if (action === "jobs") {
            const sql = getSql();
            const jobs = await sql`
              SELECT * FROM genomics.import_jobs
              ORDER BY created_at DESC
              LIMIT 50
            `;
            return Response.json({ items: jobs });
          }

          if (action === "error_report") {
            const jobId = url.searchParams.get("jobId");
            if (!jobId) {
              return Response.json({ error: "VALIDATION_ERROR", message: "jobId is required." }, { status: 400 });
            }
            const sql = getSql();
            const [job] = await sql`SELECT * FROM genomics.import_jobs WHERE id = ${jobId}::uuid LIMIT 1`;
            if (!job) return Response.json({ error: "NOT_FOUND", message: "Import job not found." }, { status: 404 });

            if ((job as any).r2_report_key && isR2Configured()) {
              try {
                const obj = await getR2Object((job as any).r2_report_key);
                return new Response(obj.body, {
                  status: 200,
                  headers: {
                    "Content-Type": "application/json",
                    "Content-Disposition": `attachment; filename="import-report-${jobId}.json"`,
                  },
                });
              } catch {}
            }
            return new Response(
              JSON.stringify(
                {
                  jobId,
                  jobName: (job as any).job_name,
                  status: (job as any).status,
                  accepted: (job as any).records_accepted,
                  rejected: (job as any).records_rejected,
                  duplicates: (job as any).records_duplicated,
                  errors: (job as any).errors || [],
                },
                null,
                2
              ),
              {
                status: 200,
                headers: {
                  "Content-Type": "application/json",
                  "Content-Disposition": `attachment; filename="import-report-${jobId}.json"`,
                },
              }
            );
          }

          if (action === "evidence") {
            const entityType = url.searchParams.get("entityType") as VersionedEntityType | null;
            const entityId = url.searchParams.get("entityId");
            if (!entityType || !entityId) {
              return Response.json({ error: "VALIDATION_ERROR", message: "entityType and entityId are required." }, { status: 400 });
            }
            const items = await listEvidenceAttachments({ entityType, entityId });
            return Response.json({ items });
          }

          if (action === "evidence_download") {
            const attachmentId = url.searchParams.get("attachmentId");
            if (!attachmentId) {
              return Response.json({ error: "VALIDATION_ERROR", message: "attachmentId is required." }, { status: 400 });
            }
            const res = await getEvidenceSignedDownload({ attachmentId, expiresSeconds: 120 });
            return Response.json(res);
          }

          if (action === "snapshots") {
            const sql = getSql();
            const items = await sql`
              SELECT id, source_id, accession, version_tag, retrieval_date, payload_hash, r2_key, created_at
              FROM genomics.external_snapshots
              ORDER BY retrieval_date DESC
              LIMIT 25
            `;
            return Response.json({ items });
          }

          return Response.json({ error: "INVALID_ACTION", message: `Unsupported GET action: ${action}` }, { status: 400 });
        } catch (err) {
          return handleError(err);
        }
      },

      POST: async ({ request }) => {
        try {
          assertSameOriginIfBrowser(request);
          const actor = await assertAdminSession(request, ["admin", "curator", "director"]);
          const body = await request.json().catch(() => ({}));
          const action = body?.action;

          if (action === "preview_bulk") {
            const bytes = decodeBase64(String(body.contentBase64 || ""));
            const res = await parseAndValidateBulkImport({
              entityType: body.entityType,
              filename: String(body.filename || "import.csv"),
              bytes,
              format: body.format,
              columnMapping: body.columnMapping,
            });
            return Response.json({ success: true, preview: res });
          }

          if (action === "execute_bulk") {
            const bytes = decodeBase64(String(body.contentBase64 || ""));
            const res = await executeBulkImport({
              entityType: body.entityType,
              filename: String(body.filename || "import.csv"),
              bytes,
              format: body.format,
              columnMapping: body.columnMapping,
              provenance: body.provenance,
              actor,
              idempotencyKey: body.idempotencyKey,
              allowDuplicateFile: Boolean(body.allowDuplicateFile),
            });
            return Response.json({ success: true, ...res }, { status: 201 });
          }

          if (action === "external_import") {
            const res = await importExternalScientificRecord({
              source: body.source as ExternalSource,
              identifier: String(body.identifier || ""),
              actor,
            });
            return Response.json({ success: true, ...res }, { status: 201 });
          }

          if (action === "upload_evidence") {
            const bytes = decodeBase64(String(body.contentBase64 || ""));
            const attachment = await uploadEvidenceAttachment({
              entityType: body.entityType,
              entityId: body.entityId,
              revisionId: body.revisionId,
              filename: String(body.filename || "evidence.txt"),
              bytes,
              contentType: String(body.contentType || "application/octet-stream"),
              description: body.description,
              actor,
            });
            return Response.json({ success: true, attachment }, { status: 201 });
          }

          if (action === "trigger_sync") {
            const result = await runIncrementalSync({
              jobName: `Workspace-Proposed-Sync-${new Date().toISOString().split("T")[0]}`,
              geneSymbols: Array.isArray(body.geneSymbols) ? body.geneSymbols : undefined,
              syncType: "incremental",
            });
            return Response.json({ success: true, result });
          }

          return Response.json({ error: "INVALID_ACTION", message: `Unsupported POST action: ${action}` }, { status: 400 });
        } catch (err) {
          return handleError(err);
        }
      },
    },
  },
});
