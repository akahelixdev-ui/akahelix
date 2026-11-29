import React, { useEffect, useState } from "react";
import {
  ArrowClockwise,
  CloudArrowUp,
  DownloadSimple,
  FileText,
  WarningCircle,
} from "@phosphor-icons/react";
import {
  getClerkBearerHeader,
  statusBadgeClass,
  workspaceApiGet,
  workspaceApiPost,
  type VersionedEntityType,
} from "./types";

const ENTITY_OPTIONS: VersionedEntityType[] = ["disease", "gene", "variant", "phenotype", "publication"];

export function ImportCenterTab() {
  const [entityType, setEntityType] = useState<VersionedEntityType>("variant");
  const [filename, setFilename] = useState("");
  const [contentBase64, setContentBase64] = useState("");
  const [columnMappingText, setColumnMappingText] = useState("");
  const [preview, setPreview] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // External scientific import
  const [extSource, setExtSource] = useState<"hgnc" | "clinvar" | "pubmed" | "hpo">("hgnc");
  const [extId, setExtId] = useState("");

  // Import jobs history
  const [jobs, setJobs] = useState<any[]>([]);
  const [jobsLoading, setJobsLoading] = useState(true);

  const loadJobs = async () => {
    setJobsLoading(true);
    try {
      const res = await workspaceApiGet<{ items: any[] }>("/api/genomics-imports?action=jobs");
      setJobs(res.items || []);
    } catch (err: any) {
      setError(err.message || "Failed to load import jobs.");
    } finally {
      setJobsLoading(false);
    }
  };

  useEffect(() => {
    loadJobs();
  }, []);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFilename(file.name);
    setPreview(null);
    setError(null);
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || "");
      setContentBase64(result.includes(",") ? result.split(",").pop() || "" : result);
    };
    reader.readAsDataURL(file);
  };

  const parseMapping = (): Record<string, string> | undefined => {
    if (!columnMappingText.trim()) return undefined;
    return JSON.parse(columnMappingText);
  };

  const handlePreview = async () => {
    if (!contentBase64) return;
    setBusy(true);
    setError(null);
    try {
      const res = await workspaceApiPost("/api/genomics-imports", {
        action: "preview_bulk",
        entityType,
        filename,
        contentBase64,
        columnMapping: parseMapping(),
      });
      setPreview(res.preview);
    } catch (err: any) {
      setError(err.message || "Preview validation failed.");
    } finally {
      setBusy(false);
    }
  };

  const handleExecuteBulk = async () => {
    if (!contentBase64) return;
    setBusy(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await workspaceApiPost("/api/genomics-imports", {
        action: "execute_bulk",
        entityType,
        filename,
        contentBase64,
        columnMapping: parseMapping(),
        idempotencyKey: `ui-${entityType}-${filename}-${Date.now()}`,
      });
      setSuccessMsg(
        `Bulk import completed: ${res.job?.records_accepted ?? 0} draft(s) created, ${res.job?.records_rejected ?? 0} rejected, ${res.job?.records_duplicated ?? 0} duplicate(s).`
      );
      setPreview(null);
      await loadJobs();
    } catch (err: any) {
      setError(err.message || "Bulk import execution failed.");
    } finally {
      setBusy(false);
    }
  };

  const handleExternalImport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!extId.trim()) return;
    setBusy(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await workspaceApiPost("/api/genomics-imports", {
        action: "external_import",
        source: extSource,
        identifier: extId.trim(),
      });
      setSuccessMsg(
        `Imported ${extSource.toUpperCase()} (${extId.trim()}) as unpublished draft revision #${res.revision?.revision_number ?? 1} with snapshot ${res.snapshot?.id?.slice(0, 8)}.`
      );
      setExtId("");
    } catch (err: any) {
      setError(err.message || "External import failed.");
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadAuthed = async (url: string, fallbackName: string) => {
    const authHeaders = await getClerkBearerHeader();
    const res = await fetch(url, { credentials: "include", headers: { ...authHeaders } });
    if (!res.ok) {
      setError(`Download failed (HTTP ${res.status})`);
      return;
    }
    const blob = await res.blob();
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = fallbackName;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <div className="space-y-6">
      {error && (
        <div className="flex items-start gap-2 border border-red-300 bg-red-50 p-3 text-sm text-red-800">
          <WarningCircle size={18} className="mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {successMsg && (
        <div className="border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-900">
          {successMsg}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Bulk File Import Panel */}
        <div className="border border-border p-4 space-y-4">
          <div className="flex items-center justify-between border-b border-border pb-2">
            <span className="font-mono text-xs uppercase tracking-wider text-foreground">
              Bulk File Import (CSV / TSV / XLSX / JSON → Drafts)
            </span>
            <select
              aria-label="Import entity type"
              className="border border-border bg-background px-2 py-1 text-xs"
              value={entityType}
              onChange={(e) => setEntityType(e.target.value as VersionedEntityType)}
            >
              {ENTITY_OPTIONS.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-mono text-muted-foreground">Templates:</span>
            {(["csv", "tsv", "xlsx", "json"] as const).map((fmt) => (
              <button
                key={fmt}
                type="button"
                onClick={() =>
                  handleDownloadAuthed(
                    `/api/genomics-imports?action=template&entityType=${entityType}&format=${fmt}`,
                    `akahelix_${entityType}_template.${fmt}`
                  )
                }
                className="inline-flex items-center gap-1 border border-border px-2 py-1 font-mono uppercase hover:bg-muted cursor-pointer"
              >
                <DownloadSimple size={12} />
                {fmt}
              </button>
            ))}
          </div>

          <div>
            <label className="block font-mono text-[11px] uppercase text-muted-foreground mb-1">
              Select File (max 5 MB)
            </label>
            <input type="file" accept=".csv,.tsv,.xlsx,.json" onChange={handleFileSelect} className="text-xs" />
          </div>

          <div>
            <label className="block font-mono text-[11px] uppercase text-muted-foreground mb-1">
              Optional Column Mapping JSON (e.g. {`{"GeneSymbol":"symbol"}`})
            </label>
            <input
              className="w-full border border-border bg-background px-3 py-1.5 font-mono text-xs"
              placeholder='{"source_col": "target_field"}'
              value={columnMappingText}
              onChange={(e) => setColumnMappingText(e.target.value)}
            />
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={!contentBase64 || busy}
              onClick={handlePreview}
              className="border border-border px-3 py-1.5 text-xs font-medium hover:bg-muted disabled:opacity-40 cursor-pointer"
            >
              Preview & Validate
            </button>
            <button
              type="button"
              disabled={!contentBase64 || busy}
              onClick={handleExecuteBulk}
              className="inline-flex items-center gap-1.5 bg-blue px-4 py-1.5 text-xs font-medium text-on-blue hover:bg-blue-deep disabled:opacity-40 cursor-pointer"
            >
              <CloudArrowUp size={14} />
              Execute Bulk Import (Drafts)
            </button>
          </div>

          {preview && (
            <div className="border-t border-border pt-3 space-y-2 text-xs">
              <p className="font-mono">
                Total: {preview.totalRows} · Accepted: <strong className="text-emerald-700">{preview.acceptedRows?.length}</strong> · Rejected:{" "}
                <strong className="text-red-700">{preview.rejectedRows?.length}</strong> · Duplicates:{" "}
                <strong className="text-amber-700">{preview.duplicateRows?.length}</strong>
              </p>
              {preview.rejectedRows?.length > 0 && (
                <div className="max-h-24 overflow-y-auto border border-red-200 bg-red-50 p-2 font-mono text-[11px] text-red-800">
                  {preview.rejectedRows.map((r: any) => (
                    <div key={r.rowNumber}>Row {r.rowNumber}: {r.error}</div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* External Scientific Import Panel */}
        <div className="border border-border p-4 space-y-4">
          <div className="border-b border-border pb-2">
            <span className="font-mono text-xs uppercase tracking-wider text-foreground">
              External Scientific Source Import → Snapshot + Draft
            </span>
          </div>
          <form onSubmit={handleExternalImport} className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="block font-mono text-[11px] uppercase text-muted-foreground mb-1">Source</label>
                <select
                  aria-label="External source"
                  className="w-full border border-border bg-background px-2 py-1.5 text-xs"
                  value={extSource}
                  onChange={(e) => setExtSource(e.target.value as any)}
                >
                  <option value="hgnc">HGNC (Gene Symbol)</option>
                  <option value="clinvar">ClinVar (VCV / ID)</option>
                  <option value="pubmed">PubMed (PMID)</option>
                  <option value="hpo">HPO (HP:ID)</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block font-mono text-[11px] uppercase text-muted-foreground mb-1">
                  Accession / Symbol
                </label>
                <input
                  className="w-full border border-border bg-background px-3 py-1.5 text-xs"
                  placeholder="e.g. BRCA1, VCV000015126, 38492011, HP:0001903"
                  value={extId}
                  onChange={(e) => setExtId(e.target.value)}
                  required
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={busy}
              className="bg-foreground px-4 py-1.5 text-xs font-medium text-background disabled:opacity-50 cursor-pointer"
            >
              Fetch Snapshot & Create Draft
            </button>
          </form>
        </div>
      </div>

      {/* Import History Table */}
      <div className="border border-border">
        <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
          <span className="font-mono text-xs uppercase tracking-wider text-foreground">
            Import & Synchronization History
          </span>
          <button
            type="button"
            onClick={loadJobs}
            className="inline-flex items-center gap-1 font-mono text-xs text-blue hover:underline cursor-pointer"
          >
            <ArrowClockwise size={12} />
            Refresh
          </button>
        </div>

        {jobsLoading ? (
          <p className="p-4 font-mono text-xs text-muted-foreground">Loading import history...</p>
        ) : jobs.length === 0 ? (
          <p className="p-4 text-sm text-muted-foreground">No import jobs recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border bg-muted/30 font-mono text-[11px] uppercase text-muted-foreground">
                  <th className="px-3 py-2">Job</th>
                  <th className="px-3 py-2">Type</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Progress</th>
                  <th className="px-3 py-2">Accepted / Rejected / Dup</th>
                  <th className="px-3 py-2 text-right">Error Report</th>
                </tr>
              </thead>
              <tbody>
                {jobs.map((job) => (
                  <tr key={job.id} className="border-b border-border/60">
                    <td className="px-3 py-2 font-mono font-medium">{job.job_name}</td>
                    <td className="px-3 py-2 font-mono">{job.job_type || "bulk"}</td>
                    <td className="px-3 py-2">
                      <span className={`border px-1.5 py-0.5 font-mono text-[10px] uppercase ${statusBadgeClass(job.status)}`}>
                        {job.status}
                      </span>
                    </td>
                    <td className="px-3 py-2 font-mono">{job.progress_pct ?? 0}%</td>
                    <td className="px-3 py-2 font-mono">
                      <span className="text-emerald-700">{job.records_accepted ?? job.records_ingested ?? 0}</span> /{" "}
                      <span className="text-red-700">{job.records_rejected ?? 0}</span> /{" "}
                      <span className="text-amber-700">{job.records_duplicated ?? 0}</span>
                    </td>
                    <td className="px-3 py-2 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          handleDownloadAuthed(
                            `/api/genomics-imports?action=error_report&jobId=${job.id}`,
                            `import-report-${job.id}.json`
                          )
                        }
                        className="inline-flex items-center gap-1 border border-border px-2 py-1 text-[11px] hover:bg-muted cursor-pointer"
                      >
                        <FileText size={12} />
                        Report
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
