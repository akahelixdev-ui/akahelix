import React, { useEffect, useState } from "react";
import {
  ArrowClockwise,
  BookOpen,
  ChartBar,
  CheckCircle,
  ClockCounterClockwise,
  CloudArrowUp,
  Database,
  Dna,
  FirstAid,
  GitBranch,
  Link as LinkIcon,
  MagnifyingGlass,
  Plus,
  ShieldCheck,
  WarningCircle,
} from "@phosphor-icons/react";
import { EntityFormModal } from "./genomics/EntityFormModal";
import { ImportCenterTab } from "./genomics/ImportCenterTab";
import { RevisionHistoryDrawer } from "./genomics/RevisionHistoryDrawer";
import {
  statusBadgeClass,
  workspaceApiGet,
  type GenomicsRole,
  type RevisionRecord,
  type VersionedEntityType,
  type WorkspaceStats,
  type WorkspaceTab,
} from "./genomics/types";

interface GenomicsManagerProps {
  userRole?: GenomicsRole | string | undefined;
  userEmail?: string | undefined;
}

const TAB_TO_ENTITY: Partial<Record<WorkspaceTab, VersionedEntityType>> = {
  diseases: "disease",
  genes: "gene",
  variants: "variant",
  phenotypes: "phenotype",
  publications: "publication",
  population_studies: "population_study",
};

const RELATIONSHIP_TYPES: { value: VersionedEntityType; label: string }[] = [
  { value: "disease_gene", label: "Disease ↔ Gene" },
  { value: "variant_gene", label: "Variant ↔ Gene" },
  { value: "variant_disease", label: "Variant ↔ Disease" },
  { value: "disease_phenotype", label: "Disease ↔ Phenotype" },
];

export function GenomicsManager({ userRole: propRole, userEmail: propEmail }: GenomicsManagerProps) {
  const [tab, setTab] = useState<WorkspaceTab>("overview");
  const [relType, setRelType] = useState<VersionedEntityType>("disease_gene");
  const [userRole, setUserRole] = useState<GenomicsRole>((propRole as GenomicsRole) || "curator");
  const [userEmail, setUserEmail] = useState<string>(propEmail || "");

  // Overview state
  const [stats, setStats] = useState<WorkspaceStats | null>(null);
  const [pendingReviews, setPendingReviews] = useState<RevisionRecord[]>([]);
  const [overviewLoading, setOverviewLoading] = useState(true);

  // Table state
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [records, setRecords] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [tableLoading, setTableLoading] = useState(false);

  // Review queue & Audit logs state
  const [queueState, setQueueState] = useState("in_review");
  const [queueItems, setQueueItems] = useState<RevisionRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);

  // Feedback & Modals
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [modalEntity, setModalEntity] = useState<{ type: VersionedEntityType; record: any | null } | null>(null);
  const [drawerEntity, setDrawerEntity] = useState<{
    type: VersionedEntityType;
    id: string;
    label: string;
    versionLock?: number | undefined;
  } | null>(null);

  // Resolve current server-verified role & email if not provided
  useEffect(() => {
    if (propRole && propEmail) {
      setUserRole(propRole as GenomicsRole);
      setUserEmail(propEmail);
      return;
    }
    workspaceApiGet("/api/auth/session")
      .then((res) => {
        if (res?.user?.role) setUserRole(res.user.role);
        if (res?.user?.email) setUserEmail(res.user.email);
      })
      .catch(() => {});
  }, [propRole, propEmail]);

  const activeEntityType: VersionedEntityType | null =
    tab === "relationships" ? relType : TAB_TO_ENTITY[tab] || null;

  const loadOverview = async () => {
    setOverviewLoading(true);
    setError(null);
    try {
      const [s, q] = await Promise.all([
        workspaceApiGet<WorkspaceStats>("/api/genomics-revisions?action=workspace_stats"),
        workspaceApiGet<{ items: RevisionRecord[] }>("/api/genomics-revisions?action=revisions_queue&state=in_review&limit=25"),
      ]);
      setStats(s);
      setPendingReviews(q.items || []);
    } catch (err: any) {
      setError(err.message || "Failed to load workspace overview.");
    } finally {
      setOverviewLoading(false);
    }
  };

  const loadRecords = async (entityType: VersionedEntityType, targetPage = page) => {
    setTableLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({
        action: "workspace_records",
        entityType,
        page: String(targetPage),
        limit: "15",
        ...(search.trim() ? { search: search.trim() } : {}),
        ...(statusFilter !== "all" ? { status: statusFilter } : {}),
      });
      const res = await workspaceApiGet(`/api/genomics-revisions?${qs.toString()}`);
      setRecords(res.items || []);
      setTotal(res.total || 0);
      setTotalPages(res.totalPages || 1);
    } catch (err: any) {
      setError(err.message || "Failed to load records.");
    } finally {
      setTableLoading(false);
    }
  };

  const loadReviewQueue = async (state = queueState) => {
    setTableLoading(true);
    setError(null);
    try {
      const res = await workspaceApiGet<{ items: RevisionRecord[] }>(
        `/api/genomics-revisions?action=revisions_queue&state=${state}&limit=50`
      );
      setQueueItems(res.items || []);
    } catch (err: any) {
      setError(err.message || "Failed to load review queue.");
    } finally {
      setTableLoading(false);
    }
  };

  const loadAuditLogs = async () => {
    setTableLoading(true);
    setError(null);
    try {
      const res = await workspaceApiGet<{ items: any[] }>("/api/genomics-revisions?action=audit_logs&limit=75");
      setAuditLogs(res.items || []);
    } catch (err: any) {
      setError(err.message || "Failed to load audit logs.");
    } finally {
      setTableLoading(false);
    }
  };

  useEffect(() => {
    if (tab === "overview") loadOverview();
    else if (tab === "reviews") loadReviewQueue(queueState);
    else if (tab === "audits") loadAuditLogs();
    else if (activeEntityType) loadRecords(activeEntityType, page);
  }, [tab, relType, page, statusFilter, queueState]);

  const refreshActive = () => {
    if (tab === "overview") loadOverview();
    else if (tab === "reviews") loadReviewQueue(queueState);
    else if (tab === "audits") loadAuditLogs();
    else if (activeEntityType) loadRecords(activeEntityType, page);
  };

  const navItems: { id: WorkspaceTab; label: string; icon: React.ReactNode }[] = [
    { id: "overview", label: "Overview", icon: <Database size={15} /> },
    { id: "diseases", label: "Diseases", icon: <FirstAid size={15} /> },
    { id: "genes", label: "Genes", icon: <Dna size={15} /> },
    { id: "variants", label: "Variants", icon: <GitBranch size={15} /> },
    { id: "phenotypes", label: "Phenotypes", icon: <ShieldCheck size={15} /> },
    { id: "publications", label: "Publications", icon: <BookOpen size={15} /> },
    { id: "population_studies", label: "Population Studies", icon: <ChartBar size={15} /> },
    { id: "relationships", label: "Relationships", icon: <LinkIcon size={15} /> },
    { id: "reviews", label: "Review Queue", icon: <CheckCircle size={15} /> },
    { id: "imports", label: "Import Center", icon: <CloudArrowUp size={15} /> },
    { id: "audits", label: "Audit Logs", icon: <ClockCounterClockwise size={15} /> },
  ];

  return (
    <div className="space-y-6">
      {/* Workspace Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-wider text-blue">
            AKAHELIX Scientist Workspace · Role: {userRole.toUpperCase()}
          </p>
          <h2 className="text-xl font-medium tracking-tight text-foreground">
            Scientific Record Versioning & Curation
          </h2>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={refreshActive}
            className="inline-flex items-center gap-1.5 border border-border px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted cursor-pointer"
          >
            <ArrowClockwise size={14} />
            Refresh
          </button>
          {activeEntityType && (
            <button
              type="button"
              onClick={() => setModalEntity({ type: activeEntityType, record: null })}
              className="inline-flex items-center gap-1.5 bg-blue px-3.5 py-1.5 text-xs font-medium text-on-blue hover:bg-blue-deep cursor-pointer"
            >
              <Plus size={14} />
              New {activeEntityType.replace("_", " ")} Draft
            </button>
          )}
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-1 border-b border-border pb-2" role="tablist">
        {navItems.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            onClick={() => {
              setTab(item.id);
              setPage(1);
              setSearch("");
              setStatusFilter("all");
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              tab === item.id
                ? "bg-foreground text-background"
                : "text-muted-foreground hover:bg-muted hover:text-foreground"
            }`}
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        ))}
      </div>

      {/* Feedback Banners */}
      {error && (
        <div className="flex items-start gap-2 border border-red-300 bg-red-50 p-3 text-sm text-red-800">
          <WarningCircle size={18} className="mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {successMsg && (
        <div className="flex items-center justify-between border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-900">
          <span>{successMsg}</span>
          <button type="button" onClick={() => setSuccessMsg(null)} className="font-mono text-xs underline cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {/* TAB: OVERVIEW */}
      {tab === "overview" && (
        <div className="space-y-6">
          {overviewLoading ? (
            <p className="font-mono text-xs text-muted-foreground">Loading live database metrics...</p>
          ) : stats ? (
            <>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
                {[
                  { label: "Diseases", value: stats.diseases },
                  { label: "Genes", value: stats.genes },
                  { label: "Variants", value: stats.variants },
                  { label: "Phenotypes", value: stats.phenotypes },
                  { label: "Publications", value: stats.publications },
                  { label: "Population Studies", value: stats.population_studies ?? 0 },
                  { label: "Disease↔Gene", value: stats.disease_gene },
                  { label: "Variant↔Gene", value: stats.variant_gene },
                  { label: "Draft Revisions", value: stats.draft_revisions },
                  { label: "Pending Reviews", value: stats.pending_reviews },
                  { label: "Approved (Unpublished)", value: stats.approved_revisions },
                ].map((m) => (
                  <div key={m.label} className="border border-border bg-background p-3">
                    <p className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">{m.label}</p>
                    <p className="mt-1 font-mono text-xl font-semibold text-foreground">{m.value}</p>
                  </div>
                ))}
              </div>

              <div className="border border-border">
                <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
                  <span className="font-mono text-xs uppercase tracking-wider text-foreground">
                    Pending Scientific Reviews ({pendingReviews.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => setTab("reviews")}
                    className="font-mono text-xs text-blue hover:underline cursor-pointer"
                  >
                    Open full queue →
                  </button>
                </div>
                {pendingReviews.length === 0 ? (
                  <p className="p-4 text-sm text-muted-foreground">No revisions currently in review.</p>
                ) : (
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-border bg-muted/30 font-mono text-[11px] uppercase text-muted-foreground">
                        <th className="px-4 py-2">Entity</th>
                        <th className="px-4 py-2">Rev</th>
                        <th className="px-4 py-2">Summary</th>
                        <th className="px-4 py-2">Author</th>
                        <th className="px-4 py-2">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pendingReviews.map((r) => (
                        <tr key={r.id} className="border-b border-border/60">
                          <td className="px-4 py-2 font-mono">{r.entity_type}</td>
                          <td className="px-4 py-2 font-mono">v{r.revision_number}</td>
                          <td className="px-4 py-2">{r.change_summary || "—"}</td>
                          <td className="px-4 py-2 font-mono">{r.author_email}</td>
                          <td className="px-4 py-2">
                            <button
                              type="button"
                              onClick={() =>
                                setDrawerEntity({
                                  type: r.entity_type,
                                  id: r.entity_id,
                                  label: `${r.entity_type} (${r.entity_id.slice(0, 8)})`,
                                })
                              }
                              className="text-blue hover:underline cursor-pointer"
                            >
                              Inspect / Review
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </>
          ) : null}
        </div>
      )}

      {/* TAB: ENTITY TABLES & RELATIONSHIPS */}
      {activeEntityType && (
        <div className="space-y-4">
          {tab === "relationships" && (
            <div className="flex flex-wrap gap-2">
              {RELATIONSHIP_TYPES.map((rt) => (
                <button
                  key={rt.value}
                  type="button"
                  onClick={() => {
                    setRelType(rt.value);
                    setPage(1);
                  }}
                  className={`border px-3 py-1 text-xs font-medium cursor-pointer ${
                    relType === rt.value
                      ? "border-blue bg-blue/10 text-blue"
                      : "border-border text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {rt.label}
                </button>
              ))}
            </div>
          )}

          {/* Search & Filter Toolbar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setPage(1);
              loadRecords(activeEntityType, 1);
            }}
            className="flex flex-wrap items-center gap-2"
          >
            <div className="relative flex-1 min-w-[220px]">
              <MagnifyingGlass size={15} className="absolute left-3 top-2.5 text-muted-foreground" />
              <input
                className="w-full border border-border bg-background py-1.5 pl-9 pr-3 text-sm outline-none focus:border-blue"
                placeholder={`Search ${activeEntityType.replace("_", " ")}...`}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <select
              aria-label="Filter by status"
              className="border border-border bg-background px-3 py-1.5 text-sm"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="all">All statuses</option>
              <option value="draft">Draft</option>
              <option value="in_review">In Review</option>
              <option value="approved">Approved</option>
              <option value="published">Published</option>
              <option value="quarantined">Quarantined</option>
            </select>
            <button type="submit" className="bg-foreground px-4 py-1.5 text-xs font-medium text-background cursor-pointer">
              Search
            </button>
          </form>

          {/* Data Table */}
          <div className="overflow-x-auto border border-border">
            {tableLoading ? (
              <p className="p-4 font-mono text-xs text-muted-foreground">Loading records...</p>
            ) : records.length === 0 ? (
              <p className="p-4 text-sm text-muted-foreground">No matching records found.</p>
            ) : (
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-border bg-muted/30 font-mono text-[11px] uppercase text-muted-foreground">
                    <th className="px-3 py-2">Identifier</th>
                    <th className="px-3 py-2">Title / Summary</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2">Latest Rev</th>
                    <th className="px-3 py-2">Lock</th>
                    <th className="px-3 py-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {records.map((rec) => {
                    const ident =
                      rec.clinvar_vcv || rec.symbol || rec.slug || rec.study_code || rec.hpo_id || rec.pmid || rec.id.slice(0, 8);
                    const title =
                      rec.preferred_name ||
                      rec.name ||
                      rec.term ||
                      rec.title ||
                      rec.study_code ||
                      rec.relationship_type ||
                      rec.clinical_significance ||
                      rec.frequency ||
                      rec.id;
                    const displayStatus = rec.is_quarantined
                      ? "quarantined"
                      : rec.is_published
                      ? "published"
                      : rec.latest_revision_state || rec.review_status || "draft";

                    return (
                      <tr key={rec.id} className="border-b border-border/60 hover:bg-muted/20">
                        <td className="px-3 py-2 font-mono font-medium">{ident}</td>
                        <td className="px-3 py-2 max-w-[340px] truncate">{title}</td>
                        <td className="px-3 py-2">
                          <span className={`border px-1.5 py-0.5 font-mono text-[10px] uppercase ${statusBadgeClass(displayStatus)}`}>
                            {displayStatus}
                          </span>
                        </td>
                        <td className="px-3 py-2 font-mono">
                          {rec.latest_revision_number
                            ? `v${rec.latest_revision_number} (${rec.latest_revision_state})`
                            : rec.is_published
                            ? "legacy published"
                            : rec.review_status
                            ? String(rec.review_status).replace(/_/g, " ")
                            : "draft"}
                        </td>
                        <td className="px-3 py-2 font-mono">v{rec.version_lock ?? 1}</td>
                        <td className="px-3 py-2 text-right space-x-2 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => setModalEntity({ type: activeEntityType, record: rec })}
                            className="border border-border px-2 py-1 text-[11px] font-medium hover:bg-muted cursor-pointer"
                          >
                            Edit Draft
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setDrawerEntity({
                                type: activeEntityType,
                                id: rec.id,
                                label: `${ident} — ${String(title).slice(0, 50)}`,
                                versionLock: Number(rec.version_lock ?? 1),
                              })
                            }
                            className="border border-blue/40 bg-blue/5 px-2 py-1 text-[11px] font-medium text-blue hover:bg-blue/15 cursor-pointer"
                          >
                            Revisions
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>

          {/* Pagination */}
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span className="font-mono">
              Total: {total} · Page {page} of {totalPages}
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="border border-border px-3 py-1 disabled:opacity-40 cursor-pointer"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="border border-border px-3 py-1 disabled:opacity-40 cursor-pointer"
              >
                Next
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB: REVIEW QUEUE */}
      {tab === "reviews" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {["in_review", "approved", "draft", "rejected", "published", "all"].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setQueueState(st)}
                className={`border px-3 py-1 font-mono text-xs uppercase cursor-pointer ${
                  queueState === st ? "border-foreground bg-foreground text-background" : "border-border text-muted-foreground"
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          <div className="overflow-x-auto border border-border">
            {tableLoading ? (
              <p className="p-4 font-mono text-xs text-muted-foreground">Loading review queue...</p>
            ) : queueItems.length === 0 ? (
              <p className="p-4 text-sm text-muted-foreground">No revisions in state &ldquo;{queueState}&rdquo;.</p>
            ) : (
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-border bg-muted/30 font-mono text-[11px] uppercase text-muted-foreground">
                    <th className="px-3 py-2">Entity</th>
                    <th className="px-3 py-2">Rev</th>
                    <th className="px-3 py-2">State</th>
                    <th className="px-3 py-2">Summary</th>
                    <th className="px-3 py-2">Author</th>
                    <th className="px-3 py-2">Created</th>
                    <th className="px-3 py-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {queueItems.map((rev) => (
                    <tr key={rev.id} className="border-b border-border/60">
                      <td className="px-3 py-2 font-mono">
                        <div>
                          <span className="font-semibold text-foreground">
                            {(rev.payload as any)?.name ||
                              (rev.payload as any)?.symbol ||
                              (rev.payload as any)?.preferred_name ||
                              (rev.payload as any)?.title ||
                              rev.entity_type}
                          </span>
                          <span className="block text-[10px] text-muted-foreground uppercase">{rev.entity_type}</span>
                        </div>
                      </td>
                      <td className="px-3 py-2 font-mono">v{rev.revision_number}</td>
                      <td className="px-3 py-2">
                        <span className={`border px-1.5 py-0.5 font-mono text-[10px] uppercase ${statusBadgeClass(rev.state)}`}>
                          {rev.state}
                        </span>
                      </td>
                      <td className="px-3 py-2 max-w-[280px] truncate">{rev.change_summary || "—"}</td>
                      <td className="px-3 py-2 font-mono">{rev.author_email}</td>
                      <td className="px-3 py-2 font-mono">{new Date(rev.created_at).toLocaleDateString()}</td>
                      <td className="px-3 py-2 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            setDrawerEntity({
                              type: rev.entity_type,
                              id: rev.entity_id,
                              label:
                                (rev.payload as any)?.name ||
                                (rev.payload as any)?.symbol ||
                                (rev.payload as any)?.preferred_name ||
                                `${rev.entity_type} (${rev.entity_id.slice(0, 8)})`,
                            })
                          }
                          className="border border-blue/40 bg-blue/5 px-2.5 py-1 text-[11px] font-medium text-blue cursor-pointer"
                        >
                          Open Revisions
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* TAB: IMPORT CENTER */}
      {tab === "imports" && <ImportCenterTab />}

      {/* TAB: READ-ONLY AUDIT LOGS */}
      {tab === "audits" && (
        <div className="overflow-x-auto border border-border">
          {tableLoading ? (
            <p className="p-4 font-mono text-xs text-muted-foreground">Loading append-only audit logs...</p>
          ) : auditLogs.length === 0 ? (
            <p className="p-4 text-sm text-muted-foreground">No audit log entries recorded.</p>
          ) : (
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border bg-muted/30 font-mono text-[11px] uppercase text-muted-foreground">
                  <th className="px-3 py-2">Timestamp</th>
                  <th className="px-3 py-2">Actor</th>
                  <th className="px-3 py-2">Action</th>
                  <th className="px-3 py-2">Entity</th>
                  <th className="px-3 py-2">Details</th>
                </tr>
              </thead>
              <tbody>
                {auditLogs.map((log) => (
                  <tr key={log.id} className="border-b border-border/60">
                    <td className="px-3 py-2 font-mono whitespace-nowrap">{new Date(log.created_at).toLocaleString()}</td>
                    <td className="px-3 py-2 font-mono">{log.actor_email}</td>
                    <td className="px-3 py-2 font-mono font-medium">{log.action}</td>
                    <td className="px-3 py-2 font-mono">{log.entity_type}:{String(log.entity_id).slice(0, 8)}</td>
                    <td className="px-3 py-2 max-w-[360px] truncate font-mono text-[11px] text-muted-foreground">
                      {JSON.stringify(log.details)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Entity Create / Edit Draft Modal */}
      {modalEntity && (
        <EntityFormModal
          entityType={modalEntity.type}
          initialRecord={modalEntity.record}
          onClose={() => setModalEntity(null)}
          onSaved={(msg) => {
            setModalEntity(null);
            setSuccessMsg(msg);
            refreshActive();
          }}
        />
      )}

      {/* Revision History & Diff Drawer */}
      {drawerEntity && (
        <RevisionHistoryDrawer
          entityType={drawerEntity.type}
          entityId={drawerEntity.id}
          entityLabel={drawerEntity.label}
          versionLock={drawerEntity.versionLock}
          userRole={userRole}
          userEmail={userEmail}
          onClose={() => setDrawerEntity(null)}
          onMutated={(msg) => {
            setSuccessMsg(msg);
            refreshActive();
          }}
        />
      )}
    </div>
  );
}
