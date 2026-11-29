import { createFileRoute } from "@tanstack/react-router";
import { assertAdminSession, assertSameOriginIfBrowser } from "@/genomics/services/auth.server";
import {
  compareRevisions,
  createDraftRecord,
  getEntityRecord,
  getWorkspaceStats,
  listEntityRevisions,
  listRevisionsByState,
  listWorkspaceAuditLogs,
  listWorkspaceRecords,
  publishRevision,
  quarantineRecord,
  restoreRevisionAsDraft,
  reviewRevision,
  submitRevisionForReview,
  updateDraftRevision,
  VersioningError,
  type VersionedEntityType,
} from "@/genomics/services/versioning.server";

function handleError(err: unknown): Response {
  if (err instanceof Response) return err;
  if (err instanceof VersioningError) {
    return Response.json(
      { error: err.code, message: err.message, ...(err.details ? { details: err.details } : {}) },
      { status: err.status }
    );
  }
  console.error("/api/genomics-revisions error:", err);
  return Response.json({ error: "INTERNAL_ERROR", message: "Internal server error." }, { status: 500 });
}

export const Route = createFileRoute("/api/genomics-revisions")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          await assertAdminSession(request, ["admin", "curator", "director"]);
          const url = new URL(request.url);
          const action = url.searchParams.get("action") || "list";

          if (action === "list") {
            const entityType = url.searchParams.get("entityType") as VersionedEntityType | null;
            const entityId = url.searchParams.get("entityId");
            if (!entityType || !entityId) {
              return Response.json(
                { error: "VALIDATION_ERROR", message: "entityType and entityId are required." },
                { status: 400 }
              );
            }
            const revisions = await listEntityRevisions({ entityType, entityId });
            return Response.json({ revisions });
          }

          if (action === "compare") {
            const revisionAId = url.searchParams.get("revisionAId");
            const revisionBId = url.searchParams.get("revisionBId");
            if (!revisionAId || !revisionBId) {
              return Response.json(
                { error: "VALIDATION_ERROR", message: "revisionAId and revisionBId are required." },
                { status: 400 }
              );
            }
            const comparison = await compareRevisions({ revisionAId, revisionBId });
            return Response.json(comparison);
          }

          if (action === "workspace_stats") {
            const stats = await getWorkspaceStats();
            return Response.json(stats);
          }

          if (action === "workspace_records") {
            const entityType = url.searchParams.get("entityType") as VersionedEntityType | null;
            if (!entityType) {
              return Response.json({ error: "VALIDATION_ERROR", message: "entityType is required." }, { status: 400 });
            }
            const res = await listWorkspaceRecords({
              entityType,
              search: url.searchParams.get("search") || undefined,
              status: url.searchParams.get("status") || undefined,
              page: parseInt(url.searchParams.get("page") || "1", 10),
              limit: parseInt(url.searchParams.get("limit") || "20", 10),
            });
            return Response.json(res);
          }

          if (action === "revisions_queue") {
            const state = url.searchParams.get("state") || "in_review";
            const limit = parseInt(url.searchParams.get("limit") || "50", 10);
            const items = await listRevisionsByState({ state, limit });
            return Response.json({ items });
          }

          if (action === "audit_logs") {
            const limit = parseInt(url.searchParams.get("limit") || "50", 10);
            const items = await listWorkspaceAuditLogs(limit);
            return Response.json({ items });
          }

          if (action === "record") {
            const entityType = url.searchParams.get("entityType") as VersionedEntityType | null;
            const entityId = url.searchParams.get("entityId");
            if (!entityType || !entityId) {
              return Response.json(
                { error: "VALIDATION_ERROR", message: "entityType and entityId are required." },
                { status: 400 }
              );
            }
            const record = await getEntityRecord({ entityType, entityId });
            return Response.json({ record });
          }

          return Response.json({ error: "INVALID_ACTION", message: `Unsupported GET action: ${action}` }, { status: 400 });
        } catch (err) {
          return handleError(err);
        }
      },

      POST: async ({ request }) => {
        try {
          assertSameOriginIfBrowser(request);
          const body = await request.json().catch(() => ({}));
          const action = body?.action;

          if (action === "create_draft") {
            const actor = await assertAdminSession(request, ["curator", "director", "admin"]);
            const result = await createDraftRecord({
              entityType: body.entityType,
              data: body.data,
              provenance: body.provenance,
              changeSummary: body.changeSummary,
              actor,
            });
            return Response.json({ success: true, ...result }, { status: 201 });
          }

          if (action === "update_draft") {
            const actor = await assertAdminSession(request, ["curator", "director", "admin"]);
            const result = await updateDraftRevision({
              entityType: body.entityType,
              entityId: body.entityId,
              expectedVersionLock: Number(body.expectedVersionLock),
              data: body.data,
              provenance: body.provenance,
              changeSummary: body.changeSummary,
              actor,
            });
            return Response.json({ success: true, ...result });
          }

          if (action === "submit_review") {
            const actor = await assertAdminSession(request, ["curator", "director", "admin"]);
            const revision = await submitRevisionForReview({
              revisionId: body.revisionId,
              actor,
            });
            return Response.json({ success: true, revision });
          }

          if (action === "review") {
            const actor = await assertAdminSession(request, ["director", "admin"]);
            const revision = await reviewRevision({
              revisionId: body.revisionId,
              decision: body.decision,
              notes: body.notes,
              actor,
            });
            return Response.json({ success: true, revision });
          }

          if (action === "publish") {
            const actor = await assertAdminSession(request, ["admin"]);
            const revision = await publishRevision({
              revisionId: body.revisionId,
              expectedVersionLock:
                typeof body.expectedVersionLock === "number" ? body.expectedVersionLock : undefined,
              actor,
            });
            return Response.json({ success: true, revision });
          }

          if (action === "restore") {
            const actor = await assertAdminSession(request, ["curator", "director", "admin"]);
            const result = await restoreRevisionAsDraft({
              revisionId: body.revisionId,
              expectedVersionLock: Number(body.expectedVersionLock),
              actor,
            });
            return Response.json({ success: true, ...result });
          }

          if (action === "quarantine") {
            const actor = await assertAdminSession(request, ["admin"]);
            const record = await quarantineRecord({
              entityType: body.entityType,
              entityId: body.entityId,
              reason: body.reason,
              actor,
            });
            return Response.json({ success: true, record });
          }

          return Response.json({ error: "INVALID_ACTION", message: `Unsupported POST action: ${action}` }, { status: 400 });
        } catch (err) {
          return handleError(err);
        }
      },
    },
  },
});
