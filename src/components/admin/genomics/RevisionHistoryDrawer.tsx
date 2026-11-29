import React, { useEffect, useMemo, useState } from "react";
import { ArrowsLeftRight, CheckCircle, ShieldWarning, WarningCircle, X } from "@phosphor-icons/react";
import {
  statusBadgeClass,
  workspaceApiGet,
  workspaceApiPost,
  type GenomicsRole,
  type RevisionRecord,
  type VersionedEntityType,
} from "./types";

interface RevisionHistoryDrawerProps {
  entityType: VersionedEntityType;
  entityId: string;
  entityLabel: string;
  versionLock?: number | undefined;
  userRole: GenomicsRole;
  userEmail: string;
  onClose: () => void;
  onMutated: (message: string) => void;
}

const SYSTEM_KEYS = new Set([
  "id",
  "created_at",
  "updated_at",
  "version_lock",
  "current_draft_revision_id",
  "published_revision_id",
  "review_status",
  "is_published",
  "is_quarantined",
  "quarantine_reason",
  "source_payload_version",
  "source_retrieval_date",
  "correction_history",
  "authors_csv",
  "source_record",
]);

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

function isEmpty(v: unknown): boolean {
  if (v === undefined || v === null || v === "") return true;
  if (Array.isArray(v) && v.length === 0) return true;
  if (isPlainObject(v) && Object.keys(v).length === 0) return true;
  return false;
}

function formatLabel(path: string): string {
  return path
    .split(".")
    .map((p) => p.replace(/_/g, " ").toUpperCase())
    .join(" → ");
}

export interface FieldDiff {
  path: string;
  label: string;
  before: any;
  after: any;
  type: "added" | "removed" | "changed" | "unchanged";
}

export function buildFieldDiffs(base: Record<string, any> = {}, prop: Record<string, any> = {}, prefix = ""): FieldDiff[] {
  const diffs: FieldDiff[] = [];
  const allKeys = new Set([
    ...Object.keys(base || {}).filter((k) => (!prefix && SYSTEM_KEYS.has(k) ? false : true)),
    ...Object.keys(prop || {}).filter((k) => (!prefix && SYSTEM_KEYS.has(k) ? false : true)),
  ]);

  for (const key of Array.from(allKeys).sort()) {
    const fullPath = prefix ? `${prefix}.${key}` : key;
    const b = base?.[key];
    const p = prop?.[key];

    if (isPlainObject(b) || isPlainObject(p)) {
      if (isEmpty(b) && isEmpty(p)) {
        diffs.push({
          path: fullPath,
          label: formatLabel(fullPath),
          before: null,
          after: null,
          type: "unchanged",
        });
        continue;
      }
      diffs.push(...buildFieldDiffs((b as any) || {}, (p as any) || {}, fullPath));
      continue;
    }

    const bEmpty = isEmpty(b);
    const pEmpty = isEmpty(p);

    let type: "added" | "removed" | "changed" | "unchanged" = "unchanged";
    if (bEmpty && !pEmpty) {
      type = "added";
    } else if (!bEmpty && pEmpty) {
      type = "removed";
    } else if (!bEmpty && !pEmpty && JSON.stringify(b) !== JSON.stringify(p)) {
      type = "changed";
    }

    diffs.push({
      path: fullPath,
      label: formatLabel(fullPath),
      before: b ?? null,
      after: p ?? null,
      type,
    });
  }
  return diffs;
}

function renderFormattedValue(val: any) {
  if (val === null || val === undefined || val === "") {
    return <span className="font-mono text-[11px] text-muted-foreground/60 italic">—</span>;
  }
  if (typeof val === "boolean") {
    return <span className="font-mono text-[11px]">{val ? "true" : "false"}</span>;
  }
  if (Array.isArray(val)) {
    if (val.length === 0) {
      return <span className="font-mono text-[11px] text-muted-foreground/60 italic">[] (empty)</span>;
    }
    return (
      <div className="flex flex-wrap gap-1">
        {val.map((item, idx) => (
          <span key={idx} className="border border-border/80 bg-background px-1.5 py-0.5 font-mono text-[11px]">
            {typeof item === "object" ? JSON.stringify(item) : String(item)}
          </span>
        ))}
      </div>
    );
  }
  if (typeof val === "object") {
    return <pre className="font-mono text-[11px] break-all whitespace-pre-wrap">{JSON.stringify(val, null, 2)}</pre>;
  }
  return <span className="text-xs break-all">{String(val)}</span>;
}

function FieldByFieldDiffTable({
  baseline,
  proposed,
  baselineLabel = "Current Published",
  proposedLabel = "Proposed Revision",
  isPublished,
}: {
  baseline: any;
  proposed: any;
  baselineLabel?: string;
  proposedLabel?: string;
  isPublished?: boolean;
}) {
  const [filter, setFilter] = useState<"diffs" | "all">("diffs");
  const diffs = useMemo(() => buildFieldDiffs(baseline || {}, proposed || {}), [baseline, proposed]);

  const diffCount = diffs.filter((d) => d.type !== "unchanged").length;
  const addedCount = diffs.filter((d) => d.type === "added").length;
  const changedCount = diffs.filter((d) => d.type === "changed").length;
  const removedCount = diffs.filter((d) => d.type === "removed").length;

  const displayList = filter === "diffs" ? diffs.filter((d) => d.type !== "unchanged") : diffs;

  const isPublishedBaseline = isPublished !== undefined ? isPublished : Boolean(baseline?.is_published);
  const baselineNoun = isPublishedBaseline ? "current published baseline" : "current draft baseline";

  return (
    <div className="border border-border bg-background p-3.5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 pb-2.5">
        <div className="flex items-center gap-2">
          <span className="font-mono text-xs uppercase tracking-wider font-semibold text-foreground">
            Scientific Field Comparison
          </span>
          <div className="flex items-center gap-1.5 text-[11px] font-mono">
            {changedCount > 0 && (
              <span className="border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-amber-800">
                {changedCount} changed
              </span>
            )}
            {addedCount > 0 && (
              <span className="border border-emerald-300 bg-emerald-50 px-1.5 py-0.5 text-emerald-800">
                +{addedCount} added
              </span>
            )}
            {removedCount > 0 && (
              <span className="border border-red-300 bg-red-50 px-1.5 py-0.5 text-red-800">
                -{removedCount} removed
              </span>
            )}
            {diffCount === 0 && (
              <span className="border border-border bg-muted/50 px-1.5 py-0.5 text-muted-foreground">
                No differences
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1 text-[11px] font-mono">
          <button
            type="button"
            onClick={() => setFilter("diffs")}
            className={`px-2 py-0.5 border cursor-pointer ${
              filter === "diffs"
                ? "bg-foreground text-background border-foreground font-medium"
                : "border-border text-muted-foreground hover:bg-muted"
            }`}
          >
            Differences ({diffCount})
          </button>
          <button
            type="button"
            onClick={() => setFilter("all")}
            className={`px-2 py-0.5 border cursor-pointer ${
              filter === "all"
                ? "bg-foreground text-background border-foreground font-medium"
                : "border-border text-muted-foreground hover:bg-muted"
            }`}
          >
            All Fields ({diffs.length})
          </button>
        </div>
      </div>

      {displayList.length === 0 ? (
        <p className="py-2 text-xs text-muted-foreground">
          {filter === "diffs"
            ? `All proposed scientific fields are identical to the ${baselineNoun}.`
            : "No scientific fields to display."}
        </p>
      ) : (
        <div className="overflow-x-auto max-h-72 overflow-y-auto overscroll-contain touch-pan-y" data-lenis-prevent>
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-border font-mono text-[11px] uppercase text-muted-foreground">
                <th className="py-1.5 pr-2 w-1/4">Field</th>
                <th className="py-1.5 pr-2 w-1/3">{baselineLabel}</th>
                <th className="py-1.5 pr-2 w-1/3">{proposedLabel}</th>
                <th className="py-1.5 w-16 text-right">Change</th>
              </tr>
            </thead>
            <tbody>
              {displayList.map((d) => {
                let badgeClass = "text-muted-foreground border-border bg-muted/40";
                let rowBg = "";
                let changeText = "SAME";

                if (d.type === "added") {
                  badgeClass = "text-emerald-800 border-emerald-300 bg-emerald-50";
                  rowBg = "bg-emerald-50/20";
                  changeText = "+ ADDED";
                } else if (d.type === "removed") {
                  badgeClass = "text-red-800 border-red-300 bg-red-50";
                  rowBg = "bg-red-50/20";
                  changeText = "- REMOVED";
                } else if (d.type === "changed") {
                  badgeClass = "text-amber-800 border-amber-300 bg-amber-50";
                  rowBg = "bg-amber-50/20";
                  changeText = "~ CHANGED";
                }

                return (
                  <tr key={d.path} className={`border-b border-border/40 hover:bg-muted/30 ${rowBg}`}>
                    <td className="py-2 pr-2 font-mono text-[11px] font-medium text-foreground align-top">
                      {d.label}
                    </td>
                    <td className="py-2 pr-2 text-muted-foreground align-top">
                      {renderFormattedValue(d.before)}
                    </td>
                    <td className="py-2 pr-2 text-foreground font-medium align-top">
                      {renderFormattedValue(d.after)}
                    </td>
                    <td className="py-2 text-right align-top">
                      <span className={`inline-block px-1.5 py-0.5 font-mono text-[10px] uppercase border ${badgeClass}`}>
                        {changeText}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function LegacyRecordBaselineView({ record }: { record: any }) {
  const fields = useMemo(() => {
    if (!record) return [];
    return buildFieldDiffs({}, record).map((d) => ({
      label: d.label,
      value: d.after,
    }));
  }, [record]);

  const isPublished = Boolean(record?.is_published);
  const statusLabel = record?.review_status
    ? String(record.review_status).replace(/_/g, " ")
    : isPublished
    ? "published"
    : "draft";

  return (
    <div className="border border-border bg-muted/15 p-4 space-y-3">
      <div className="flex items-center justify-between border-b border-border pb-2">
        <div>
          <span className="font-mono text-xs uppercase tracking-wider font-semibold text-foreground">
            {isPublished ? "Legacy Published Record (Baseline)" : `Unpublished Draft Record (${statusLabel})`}
          </span>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {isPublished
              ? "This record was published prior to revision history tracking. No pending or historical revisions exist."
              : `This record is currently unpublished (${statusLabel}). No versioned revisions exist yet.`}
          </p>
        </div>
        <span className="border border-border bg-background px-2 py-0.5 font-mono text-[11px] text-muted-foreground uppercase">
          v{record?.version_lock ?? 1} {isPublished ? "Published Baseline" : `${statusLabel} Baseline`}
        </span>
      </div>

      <div className="overflow-x-auto max-h-80 overflow-y-auto overscroll-contain touch-pan-y" data-lenis-prevent>
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="border-b border-border font-mono text-[11px] uppercase text-muted-foreground">
              <th className="py-1.5 pr-3 w-1/3">Field</th>
              <th className="py-1.5">{isPublished ? "Current Published Value" : "Current Draft Value"}</th>
            </tr>
          </thead>
          <tbody>
            {fields.map((f) => (
              <tr key={f.label} className="border-b border-border/40 hover:bg-muted/30">
                <td className="py-2 pr-3 font-mono text-[11px] font-medium text-foreground align-top">
                  {f.label}
                </td>
                <td className="py-2 text-foreground align-top">
                  {renderFormattedValue(f.value)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function RevisionHistoryDrawer({
  entityType,
  entityId,
  entityLabel,
  versionLock,
  userRole,
  userEmail,
  onClose,
  onMutated,
}: RevisionHistoryDrawerProps) {
  const [revisions, setRevisions] = useState<RevisionRecord[]>([]);
  const [publishedRecord, setPublishedRecord] = useState<any>(null);
  const [expandedDiffId, setExpandedDiffId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionBusy, setActionBusy] = useState(false);

  // Comparison state
  const [revAId, setRevAId] = useState("");
  const [revBId, setRevBId] = useState("");
  const [diffResult, setDiffResult] = useState<any>(null);

  // Review / Publish / Quarantine confirmation state
  const [reviewTargetId, setReviewTargetId] = useState<string | null>(null);
  const [reviewDecision, setReviewDecision] = useState<"approved" | "rejected">("approved");
  const [reviewNotes, setReviewNotes] = useState("");
  const [confirmPublishId, setConfirmPublishId] = useState<string | null>(null);
  const [confirmRestoreId, setConfirmRestoreId] = useState<string | null>(null);
  const [quarantineOpen, setQuarantineOpen] = useState(false);
  const [quarantineReason, setQuarantineReason] = useState("");
  const [evidence, setEvidence] = useState<any[]>([]);
  const [evidenceDesc, setEvidenceDesc] = useState("");

  const loadEvidence = async () => {
    try {
      const res = await workspaceApiGet<{ items: any[] }>(
        `/api/genomics-imports?action=evidence&entityType=${entityType}&entityId=${entityId}`
      );
      setEvidence(res.items || []);
    } catch {}
  };

  const loadRevisions = async () => {
    setLoading(true);
    setError(null);
    try {
      const [revData, recData] = await Promise.all([
        workspaceApiGet<{ revisions: RevisionRecord[] }>(
          `/api/genomics-revisions?action=list&entityType=${entityType}&entityId=${entityId}`
        ),
        workspaceApiGet<{ record: any }>(
          `/api/genomics-revisions?action=record&entityType=${entityType}&entityId=${entityId}`
        ).catch(() => ({ record: null })),
      ]);
      const list = revData.revisions || [];
      setRevisions(list);
      setPublishedRecord(recData.record || null);
      if (list[0] && list[1]) {
        setRevAId(list[1].id);
        setRevBId(list[0].id);
      } else if (list[0]) {
        setRevAId(list[0].id);
        setRevBId(list[0].id);
      }
    } catch (err: any) {
      setError(err.message || "Failed to load revisions.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRevisions();
    loadEvidence();
  }, [entityType, entityId]);

  const handleUploadEvidence = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setActionBusy(true);
    setError(null);
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const raw = String(reader.result || "");
        const contentBase64 = raw.includes(",") ? raw.split(",").pop() || "" : raw;
        await workspaceApiPost("/api/genomics-imports", {
          action: "upload_evidence",
          entityType,
          entityId,
          filename: file.name,
          contentType: file.type || "application/octet-stream",
          contentBase64,
          description: evidenceDesc.trim() || undefined,
        });
        setEvidenceDesc("");
        await loadEvidence();
        onMutated(`Uploaded evidence attachment ${file.name}.`);
      } catch (err: any) {
        setError(err.message || "Evidence upload failed.");
      } finally {
        setActionBusy(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleDownloadEvidence = async (attachmentId: string) => {
    setError(null);
    try {
      const res = await workspaceApiGet<{ signedUrl: string }>(
        `/api/genomics-imports?action=evidence_download&attachmentId=${attachmentId}`
      );
      window.open(res.signedUrl, "_blank", "noopener,noreferrer");
    } catch (err: any) {
      setError(err.message || "Failed to generate signed evidence URL.");
    }
  };

  const handleCompare = async () => {
    if (!revAId || !revBId) return;
    setError(null);
    try {
      const res = await workspaceApiGet(
        `/api/genomics-revisions?action=compare&revisionAId=${revAId}&revisionBId=${revBId}`
      );
      setDiffResult(res);
    } catch (err: any) {
      setError(err.message || "Failed to compare revisions.");
    }
  };

  const runAction = async (body: Record<string, unknown>, msg: string) => {
    setActionBusy(true);
    setError(null);
    try {
      await workspaceApiPost("/api/genomics-revisions", body);
      setReviewTargetId(null);
      setReviewNotes("");
      setConfirmPublishId(null);
      setConfirmRestoreId(null);
      setQuarantineOpen(false);
      setQuarantineReason("");
      await loadRevisions();
      onMutated(msg);
    } catch (err: any) {
      setError(err.message || "Action failed.");
    } finally {
      setActionBusy(false);
    }
  };

  const canReview = userRole === "director" || userRole === "admin";
  const canPublishOrQuarantine = userRole === "admin";

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40" role="dialog" aria-modal="true" data-lenis-prevent>
      <div className="flex h-full w-full max-w-3xl flex-col border-l border-border bg-background shadow-2xl" data-lenis-prevent>
        <div className="flex items-center justify-between border-b border-border px-6 py-4 shrink-0">
          <div>
            <div className="flex items-center gap-2">
              <p className="font-mono text-[11px] uppercase tracking-wider text-blue">
                Revision History · {entityType}{typeof versionLock === "number" ? ` · Lock v${versionLock}` : ""}
              </p>
              {publishedRecord && (
                <span className={`border px-1.5 py-0.5 font-mono text-[10px] uppercase font-semibold ${
                  publishedRecord.is_quarantined
                    ? "border-red-300 bg-red-50 text-red-700"
                    : publishedRecord.is_published
                    ? "border-emerald-300 bg-emerald-50 text-emerald-700"
                    : "border-amber-300 bg-amber-50 text-amber-700"
                }`}>
                  {publishedRecord.is_quarantined
                    ? "Quarantined"
                    : publishedRecord.is_published
                    ? "Published"
                    : publishedRecord.review_status
                    ? String(publishedRecord.review_status).replace(/_/g, " ")
                    : "Draft"}
                </span>
              )}
            </div>
            <h3 className="text-base font-medium text-foreground">{entityLabel}</h3>
          </div>
          <div className="flex items-center gap-2">
            {canPublishOrQuarantine && (
              <button
                type="button"
                onClick={() => setQuarantineOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 border border-red-300 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100 cursor-pointer"
              >
                <ShieldWarning size={14} />
                Quarantine
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close drawer"
              className="border border-border p-1.5 text-muted-foreground hover:text-foreground cursor-pointer"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto overscroll-contain touch-pan-y p-6 space-y-6" data-lenis-prevent tabIndex={0}>
          {error && (
            <div className="flex items-start gap-2 border border-red-300 bg-red-50 p-3 text-sm text-red-800">
              <WarningCircle size={18} className="mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {quarantineOpen && canPublishOrQuarantine && (
            <div className="border border-red-300 bg-red-50/70 p-4 space-y-3">
              <p className="text-sm font-medium text-red-900">
                Confirm Quarantine: This will immediately remove the record from public APIs and search.
              </p>
              <input
                className="w-full border border-red-300 bg-background px-3 py-2 text-sm"
                placeholder="Mandatory quarantine reason (min 5 chars)"
                value={quarantineReason}
                onChange={(e) => setQuarantineReason(e.target.value)}
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setQuarantineOpen(false)}
                  className="border border-border bg-background px-3 py-1.5 text-xs font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={actionBusy || quarantineReason.trim().length < 5}
                  onClick={() =>
                    runAction(
                      { action: "quarantine", entityType, entityId, reason: quarantineReason.trim() },
                      `Quarantined ${entityType} ${entityLabel}.`
                    )
                  }
                  className="bg-red-600 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50 cursor-pointer"
                >
                  Confirm Quarantine
                </button>
              </div>
            </div>
          )}

          {/* Revision Comparison */}
          {revisions.length >= 2 && (
            <div className="border border-border bg-muted/20 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-xs uppercase tracking-wider text-foreground">
                  Compare Revisions
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Previous revision"
                    className="border border-border bg-background px-2 py-1 text-xs font-mono"
                    value={revAId}
                    onChange={(e) => setRevAId(e.target.value)}
                  >
                    {revisions.map((r) => (
                      <option key={r.id} value={r.id}>
                        v{r.revision_number} ({r.state})
                      </option>
                    ))}
                  </select>
                  <ArrowsLeftRight size={14} className="text-muted-foreground" />
                  <select
                    aria-label="Proposed revision"
                    className="border border-border bg-background px-2 py-1 text-xs font-mono"
                    value={revBId}
                    onChange={(e) => setRevBId(e.target.value)}
                  >
                    {revisions.map((r) => (
                      <option key={r.id} value={r.id}>
                        v{r.revision_number} ({r.state})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={handleCompare}
                    className="bg-foreground px-3 py-1 text-xs font-medium text-background cursor-pointer"
                  >
                    Compare
                  </button>
                </div>
              </div>

              {diffResult && (
                <div className="border-t border-border pt-3">
                  {diffResult.payloadDiffs?.length === 0 ? (
                    <p className="text-xs text-muted-foreground">No payload field differences between selected revisions.</p>
                  ) : (
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-border font-mono text-[11px] uppercase text-muted-foreground">
                          <th className="py-1.5 pr-3">Field</th>
                          <th className="py-1.5 pr-3">Previous (v{diffResult.revisionA.revision_number})</th>
                          <th className="py-1.5">Proposed (v{diffResult.revisionB.revision_number})</th>
                        </tr>
                      </thead>
                      <tbody>
                        {diffResult.payloadDiffs.map((d: any) => (
                          <tr key={d.field} className="border-b border-border/50">
                            <td className="py-1.5 pr-3 font-mono font-medium">{d.field}</td>
                            <td className="py-1.5 pr-3 text-red-700 break-all">{JSON.stringify(d.before)}</td>
                            <td className="py-1.5 text-emerald-700 break-all">{JSON.stringify(d.after)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Revisions List */}
          {loading ? (
            <p className="font-mono text-xs text-muted-foreground">Loading immutable revision history...</p>
          ) : revisions.length === 0 ? (
            <div className="space-y-4">
              <div className="border border-border p-4 text-sm text-muted-foreground">
                {publishedRecord?.is_published
                  ? <>No versioned revisions recorded for this legacy record yet. Click &ldquo;Edit Draft&rdquo; to create Revision #1.</>
                  : <>No versioned revisions recorded for this unpublished record yet (Status: <span className="font-mono font-medium uppercase">{publishedRecord?.review_status ? String(publishedRecord.review_status).replace(/_/g, " ") : "draft"}</span>). Click &ldquo;Edit Draft&rdquo; to create Revision #1.</>}
              </div>
              {publishedRecord && <LegacyRecordBaselineView record={publishedRecord} />}
            </div>
          ) : (
            <div className="space-y-3">
              {revisions.map((rev) => {
                const isSelf = rev.author_email.toLowerCase() === userEmail.toLowerCase();
                return (
                  <div key={rev.id} className="border border-border p-4 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-sm font-semibold">v{rev.revision_number}</span>
                        <span className={`border px-2 py-0.5 font-mono text-[11px] uppercase ${statusBadgeClass(rev.state)}`}>
                          {rev.state}
                        </span>
                        <span className="font-mono text-[11px] text-muted-foreground">
                          #{rev.content_hash.slice(0, 10)}
                        </span>
                      </div>
                      <span className="font-mono text-[11px] text-muted-foreground">
                        {new Date(rev.created_at).toLocaleString()}
                      </span>
                    </div>

                    <p className="text-sm text-foreground">{rev.change_summary || "No change summary"}</p>
                    <p className="font-mono text-[11px] text-muted-foreground">
                      Author: {rev.author_email} ({rev.author_role})
                      {rev.reviewer_email ? ` · Reviewer: ${rev.reviewer_email}` : ""}
                      {rev.published_by_email ? ` · Published by: ${rev.published_by_email}` : ""}
                    </p>
                    {rev.review_notes && (
                      <p className="border-l-2 border-border pl-2 text-xs text-muted-foreground">
                        Review notes: {rev.review_notes}
                      </p>
                    )}

                    {/* Action Bar */}
                    <div className="flex flex-wrap items-center gap-2 pt-2">
                      {rev.state === "draft" && (
                        <button
                          type="button"
                          disabled={actionBusy}
                          onClick={() =>
                            runAction({ action: "submit_review", revisionId: rev.id }, `Submitted v${rev.revision_number} for review.`)
                          }
                          className="border border-blue bg-blue/10 px-3 py-1 text-xs font-medium text-blue hover:bg-blue/20 cursor-pointer"
                        >
                          Submit for Review
                        </button>
                      )}

                      {rev.state === "in_review" && canReview && (
                        <button
                          type="button"
                          disabled={actionBusy || isSelf}
                          title={isSelf ? "Self-approval is prohibited" : "Review this revision"}
                          onClick={() => {
                            setReviewTargetId(rev.id);
                            setReviewDecision("approved");
                          }}
                          className="border border-emerald-600 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-800 disabled:opacity-40 cursor-pointer"
                        >
                          {isSelf ? "Self-Review Blocked" : "Review (Approve / Reject)"}
                        </button>
                      )}

                      {rev.state === "approved" && canPublishOrQuarantine && (
                        <button
                          type="button"
                          disabled={actionBusy}
                          onClick={() => setConfirmPublishId(rev.id)}
                          className="inline-flex items-center gap-1 bg-blue px-3 py-1 text-xs font-medium text-on-blue hover:bg-blue-deep cursor-pointer"
                        >
                          <CheckCircle size={14} />
                          Publish
                        </button>
                      )}

                      {(rev.state === "published" || rev.state === "archived") && (
                        <button
                          type="button"
                          disabled={actionBusy}
                          onClick={() => setConfirmRestoreId(rev.id)}
                          className="border border-border px-3 py-1 text-xs font-medium text-foreground hover:bg-muted cursor-pointer"
                        >
                          Restore as Draft
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => setExpandedDiffId((curr) => (curr === rev.id ? null : rev.id))}
                        className="border border-border px-3 py-1 text-xs font-mono text-muted-foreground hover:text-foreground cursor-pointer"
                      >
                        {expandedDiffId === rev.id ? "Hide Comparison" : (publishedRecord?.is_published ? "Compare with Published" : "Compare with Draft Baseline")}
                      </button>
                    </div>

                    {/* Expandable Field-by-Field Comparison */}
                    {expandedDiffId === rev.id && (
                      <div className="pt-2">
                        <FieldByFieldDiffTable
                          baseline={publishedRecord || {}}
                          proposed={rev.payload || {}}
                          baselineLabel={publishedRecord?.is_published ? "Current Published" : "Draft Baseline"}
                          proposedLabel={`Revision v${rev.revision_number}`}
                          isPublished={Boolean(publishedRecord?.is_published)}
                        />
                      </div>
                    )}

                    {/* Inline Review Decision Form with Pre-Approval Field-by-Field Comparison */}
                    {reviewTargetId === rev.id && (
                      <div className="mt-3 border border-emerald-600/40 bg-emerald-50/20 p-4 space-y-4">
                        <div className="border-b border-border pb-2">
                          <p className="font-mono text-xs uppercase tracking-wider font-semibold text-emerald-900">
                            Pre-Approval Scientific Review: {publishedRecord?.is_published ? "Published Baseline" : "Draft Baseline"} vs Proposed v{rev.revision_number}
                          </p>
                          <p className="text-xs text-muted-foreground mt-0.5">
                            Verify all highlighted field additions, changes, and deletions before confirming your review decision.
                          </p>
                        </div>

                        {/* Pre-approval field-by-field diff comparison table */}
                        <FieldByFieldDiffTable
                          baseline={publishedRecord || {}}
                          proposed={rev.payload || {}}
                          baselineLabel={publishedRecord?.is_published ? "Current Published" : "Draft Baseline"}
                          proposedLabel={`Proposed v${rev.revision_number}`}
                          isPublished={Boolean(publishedRecord?.is_published)}
                        />

                        <div className="border-t border-border pt-3 space-y-3">
                          <div className="flex items-center gap-4 text-xs font-medium">
                            <label className="flex items-center gap-1.5 cursor-pointer">
                              <input
                                type="radio"
                                name={`decision_${rev.id}`}
                                checked={reviewDecision === "approved"}
                                onChange={() => setReviewDecision("approved")}
                              />
                              <span className="text-emerald-900 font-semibold">Approve Revision</span>
                            </label>
                            <label className="flex items-center gap-1.5 cursor-pointer">
                              <input
                                type="radio"
                                name={`decision_${rev.id}`}
                                checked={reviewDecision === "rejected"}
                                onChange={() => setReviewDecision("rejected")}
                              />
                              <span className="text-red-900 font-semibold">Reject Revision</span>
                            </label>
                          </div>
                          <textarea
                            rows={2}
                            className="w-full border border-border bg-background p-2 text-xs"
                            placeholder="Mandatory scientific review rationale (min 5 chars)"
                            value={reviewNotes}
                            onChange={(e) => setReviewNotes(e.target.value)}
                          />
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setReviewTargetId(null)}
                              className="border border-border px-3 py-1 text-xs cursor-pointer hover:bg-muted"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              disabled={actionBusy || reviewNotes.trim().length < 5}
                              onClick={() =>
                                runAction(
                                  { action: "review", revisionId: rev.id, decision: reviewDecision, notes: reviewNotes.trim() },
                                  `Marked v${rev.revision_number} as ${reviewDecision}.`
                                )
                              }
                              className="bg-foreground px-4 py-1.5 text-xs font-medium text-background disabled:opacity-50 cursor-pointer"
                            >
                              Confirm {reviewDecision === "approved" ? "Approval" : "Rejection"}
                            </button>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Confirm Publish */}
                    {confirmPublishId === rev.id && (
                      <div className="mt-2 flex items-center justify-between border border-blue/40 bg-blue/5 p-3 text-xs">
                        <span>Publish v{rev.revision_number} to live public genomics APIs?</span>
                        <div className="flex gap-2">
                          <button type="button" onClick={() => setConfirmPublishId(null)} className="border border-border bg-background px-2.5 py-1 cursor-pointer">
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={actionBusy}
                            onClick={() =>
                              runAction(
                                {
                                  action: "publish",
                                  revisionId: rev.id,
                                  ...(typeof versionLock === "number" ? { expectedVersionLock: versionLock } : {}),
                                },
                                `Published v${rev.revision_number} to public genomics database.`
                              )
                            }
                            className="bg-blue px-3 py-1 font-medium text-on-blue cursor-pointer"
                          >
                            Confirm Publish
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Confirm Restore */}
                    {confirmRestoreId === rev.id && (
                      <div className="mt-2 flex items-center justify-between border border-border bg-muted/40 p-3 text-xs">
                        <span>Restore v{rev.revision_number} as a new draft revision?</span>
                        <div className="flex gap-2">
                          <button type="button" onClick={() => setConfirmRestoreId(null)} className="border border-border bg-background px-2.5 py-1 cursor-pointer">
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={actionBusy}
                            onClick={() =>
                              runAction(
                                { action: "restore", revisionId: rev.id, expectedVersionLock: versionLock },
                                `Restored v${rev.revision_number} as a new draft.`
                              )
                            }
                            className="bg-foreground px-3 py-1 font-medium text-background cursor-pointer"
                          >
                            Confirm Restore
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
          {/* Evidence Attachments (Private R2) */}
          <div className="border border-border p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2">
              <span className="font-mono text-xs uppercase tracking-wider text-foreground">
                Scientific Evidence Attachments ({evidence.length})
              </span>
              <div className="flex items-center gap-2">
                <input
                  className="border border-border bg-background px-2 py-1 text-xs"
                  placeholder="Optional evidence note"
                  value={evidenceDesc}
                  onChange={(e) => setEvidenceDesc(e.target.value)}
                />
                <label className="border border-blue/40 bg-blue/5 px-2.5 py-1 text-xs font-medium text-blue hover:bg-blue/15 cursor-pointer">
                  Attach File
                  <input type="file" className="hidden" onChange={handleUploadEvidence} disabled={actionBusy} />
                </label>
              </div>
            </div>
            {evidence.length === 0 ? (
              <p className="text-xs text-muted-foreground">No evidence attachments uploaded for this record.</p>
            ) : (
              <ul className="space-y-1.5 text-xs">
                {evidence.map((att) => (
                  <li key={att.id} className="flex items-center justify-between border-b border-border/50 pb-1.5">
                    <div>
                      <span className="font-mono font-medium">{att.filename}</span>
                      <span className="ml-2 font-mono text-[11px] text-muted-foreground">
                        ({Math.round(att.size_bytes / 1024)} KB · {att.uploaded_by_email})
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDownloadEvidence(att.id)}
                      className="font-mono text-[11px] text-blue hover:underline cursor-pointer"
                    >
                      Signed Download
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
