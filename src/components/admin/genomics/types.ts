import type { GenomicsRole } from "@/genomics/services/auth.server";
import type { VersionedEntityType } from "@/genomics/services/versioning.server";

export type { GenomicsRole, VersionedEntityType };

export type WorkspaceTab =
  | "overview"
  | "diseases"
  | "genes"
  | "variants"
  | "phenotypes"
  | "publications"
  | "population_studies"
  | "relationships"
  | "reviews"
  | "imports"
  | "audits";

export interface WorkspaceStats {
  diseases: number;
  genes: number;
  variants: number;
  phenotypes: number;
  publications: number;
  population_studies: number;
  disease_gene: number;
  variant_gene: number;
  variant_disease: number;
  disease_phenotype: number;
  quarantined_variants: number;
  draft_revisions: number;
  pending_reviews: number;
  approved_revisions: number;
}

export interface RevisionRecord {
  id: string;
  entity_type: VersionedEntityType;
  entity_id: string;
  revision_number: number;
  state: "draft" | "in_review" | "approved" | "published" | "rejected" | "archived";
  payload: Record<string, any>;
  provenance: Record<string, any>;
  change_summary: string | null;
  author_id: string;
  author_email: string;
  author_role: string;
  reviewer_id: string | null;
  reviewer_email: string | null;
  review_notes: string | null;
  reviewed_at: string | null;
  published_by_id: string | null;
  published_by_email: string | null;
  published_at: string | null;
  restored_from_revision_id: string | null;
  content_hash: string;
  created_at: string;
}

export async function getClerkBearerHeader(): Promise<Record<string, string>> {
  try {
    const token = await (window as any)?.Clerk?.session?.getToken?.();
    if (token) return { Authorization: `Bearer ${token}` };
  } catch {}
  return {};
}

export async function workspaceApiGet<T = any>(url: string): Promise<T> {
  const authHeaders = await getClerkBearerHeader();
  const res = await fetch(url, {
    credentials: "include",
    headers: { ...authHeaders },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err: any = new Error(data?.message || data?.error || `HTTP ${res.status}`);
    err.status = res.status;
    err.code = data?.error;
    err.details = data?.details;
    throw err;
  }
  return data as T;
}

export async function workspaceApiPost<T = any>(url: string, body: Record<string, unknown>): Promise<T> {
  const authHeaders = await getClerkBearerHeader();
  const res = await fetch(url, {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...authHeaders,
    },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err: any = new Error(data?.message || data?.error || `HTTP ${res.status}`);
    err.status = res.status;
    err.code = data?.error;
    err.details = data?.details;
    throw err;
  }
  return data as T;
}

export function statusBadgeClass(status: string): string {
  switch (status) {
    case "published":
      return "border-blue/30 bg-blue/10 text-blue";
    case "approved":
      return "border-emerald-300 bg-emerald-50 text-emerald-800";
    case "in_review":
      return "border-amber-300 bg-amber-50 text-amber-800";
    case "draft":
      return "border-border bg-muted text-foreground";
    case "rejected":
    case "quarantined":
      return "border-red-300 bg-red-50 text-red-700";
    case "archived":
      return "border-border bg-muted/50 text-muted-foreground";
    default:
      return "border-border bg-background text-muted-foreground";
  }
}
