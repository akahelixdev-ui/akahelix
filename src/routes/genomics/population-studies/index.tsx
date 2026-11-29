import React from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowUpRight, MagnifyingGlass, Funnel, Buildings, Users, ShieldCheck } from "@phosphor-icons/react";

import { GenomicsHeader } from "@/genomics/components/GenomicsHeader";
import { GenomicsBreadcrumbs } from "@/genomics/components/GenomicsBreadcrumbs";
import { GenomicsDataTable, type ColumnDef } from "@/genomics/components/GenomicsDataTable";
import { BangladeshEvidenceBadge } from "@/genomics/components/GenomicsBadges";
import { getPopulationStudiesFn } from "@/genomics/functions";
import { Chip, SectionLabel } from "@/components/site/Section";
import { cn } from "@/lib/utils";

interface PopulationStudiesSearchParams {
  page?: number | undefined;
  search?: string | undefined;
  division?: string | undefined;
  scope?: string | undefined;
}

export const Route = createFileRoute("/genomics/population-studies/")({
  validateSearch: (search: Record<string, unknown>): PopulationStudiesSearchParams => {
    return {
      page: typeof search["page"] === "number" ? search["page"] : 1,
      search: typeof search["search"] === "string" ? search["search"] : undefined,
      division: typeof search["division"] === "string" ? search["division"] : undefined,
      scope: typeof search["scope"] === "string" ? search["scope"] : undefined,
    };
  },
  loaderDeps: ({ search }) => search,
  loader: async ({ deps }) => {
    return await getPopulationStudiesFn({
      data: {
        page: deps.page || 1,
        limit: 25,
        search: deps.search,
        division: deps.division,
        scope: deps.scope,
      },
    });
  },
  head: () => ({
    meta: [
      { title: "Population Studies & Regional Epidemiology · AKAHELIX Genomics" },
      {
        name: "description",
        content:
          "Authoritative cohort studies, division-level carrier frequencies, and molecular epidemiological surveillance across Bangladeshi populations.",
      },
    ],
  }),
  component: PopulationStudiesIndexPage,
});

const DIVISIONS = [
  "Dhaka",
  "Chattogram",
  "Rajshahi",
  "Khulna",
  "Barishal",
  "Sylhet",
  "Rangpur",
  "Mymensingh",
];

function PopulationStudiesIndexPage() {
  const search = Route.useSearch();
  const data = Route.useLoaderData() as any;
  const navigate = useNavigate();

  const studies: any[] = data?.studies || [];
  const total: number = data?.total || 0;
  const page: number = data?.page || 1;
  const totalPages: number = data?.totalPages || 1;

  const handlePageChange = (newPage: number) => {
    navigate({
      to: "/genomics/population-studies",
      search: { ...search, page: newPage },
    });
  };

  const handleSearchSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const q = (formData.get("q") as string) || undefined;
    navigate({
      to: "/genomics/population-studies",
      search: { ...search, search: q, page: 1 },
    });
  };

  const handleDivisionFilter = (div?: string) => {
    navigate({
      to: "/genomics/population-studies",
      search: { ...search, division: div === search.division ? undefined : div, page: 1 },
    });
  };

  const columns: ColumnDef<any>[] = [
    {
      id: "study_code",
      header: "Study Code / Scope",
      cell: (row) => (
        <div className="space-y-1">
          <Link
            to="/genomics/population-studies/$id"
            params={{ id: row.study_code || String(row.id) }}
            className="font-mono text-sm font-semibold text-blue hover:underline inline-flex items-center gap-1"
          >
            {row.study_code}
            <ArrowUpRight size={12} />
          </Link>
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-muted text-muted-foreground uppercase">
              {row.observation_scope || "Cohort"}
            </span>
            <BangladeshEvidenceBadge />
          </div>
        </div>
      ),
    },
    {
      id: "title",
      header: "Cohort Title & Disease Target",
      cell: (row) => (
        <div className="max-w-[360px] space-y-1">
          <div className="text-sm font-medium text-foreground line-clamp-2">
            {row.title}
          </div>
          {row.disease_name && (
            <div className="text-xs text-muted-foreground">
              Target:{" "}
              <Link
                to="/genomics/diseases/$id"
                params={{ id: row.disease_slug || String(row.entity_id) }}
                className="text-foreground hover:text-blue hover:underline font-mono"
              >
                {row.disease_name}
              </Link>
            </div>
          )}
        </div>
      ),
    },
    {
      id: "division",
      header: "Division / Region",
      cell: (row) => (
        <div className="space-y-0.5">
          <span className="text-sm font-medium text-foreground">{row.division || "National"}</span>
          <div className="text-[11px] text-muted-foreground font-mono">
            {row.district ? `${row.district}, ` : ""}{row.country || "Bangladesh"}
          </div>
        </div>
      ),
    },
    {
      id: "cohort_size",
      header: "Cohort (N)",
      cell: (row) => (
        <span className="font-mono text-sm text-foreground">
          {row.cohort_size ? Number(row.cohort_size).toLocaleString() : "—"}
        </span>
      ),
    },
    {
      id: "carrier_frequency",
      header: "Carrier / Prevalence",
      cell: (row) => (
        <div className="space-y-0.5">
          {row.carrier_frequency !== null && row.carrier_frequency !== undefined ? (
            <span className="font-mono text-sm font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
              {(Number(row.carrier_frequency) * 100).toFixed(2)}% carrier
            </span>
          ) : row.prevalence_per_100k !== null && row.prevalence_per_100k !== undefined ? (
            <span className="font-mono text-xs text-muted-foreground">
              {Number(row.prevalence_per_100k).toFixed(1)} / 100k
            </span>
          ) : (
            <span className="text-xs text-muted-foreground font-mono">—</span>
          )}
        </div>
      ),
    },
    {
      id: "publication",
      header: "Source Publication",
      cell: (row) => (
        <div className="max-w-[220px] text-xs">
          {row.publication_pmid ? (
            <a
              href={`https://pubmed.ncbi.nlm.nih.gov/${row.publication_pmid}/`}
              target="_blank"
              rel="noreferrer"
              className="text-blue hover:underline font-mono inline-flex items-center gap-1"
            >
              PMID: {row.publication_pmid}
              <ArrowUpRight size={10} />
            </a>
          ) : row.citation_key ? (
            <span className="font-mono text-[11px] text-muted-foreground">{row.citation_key}</span>
          ) : (
            <span className="text-muted-foreground">—</span>
          )}
          {row.publication_journal && (
            <div className="text-[11px] text-muted-foreground truncate">{row.publication_journal}</div>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="min-h-screen bg-background text-foreground pt-14 md:pt-16">
      <GenomicsHeader />

      <main className="container-x py-8 md:py-10">
        <GenomicsBreadcrumbs
          items={[{ label: "Population Studies", href: "/genomics/population-studies" }]}
        />

        <div className="mb-8">
          <div className="flex items-center gap-2 mb-3">
            <Chip>Molecular Epidemiology</Chip>
            <BangladeshEvidenceBadge />
          </div>
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-foreground">
            Population Studies & Regional Epidemiology
          </h1>
          <p className="text-sm md:text-base text-muted-foreground mt-2 max-w-3xl leading-relaxed">
            Curated epidemiological surveillance cohorts, regional carrier frequency assessments, and molecular prevalence studies across Bangladesh's eight administrative divisions. Fully benchmarked against published peer-reviewed literature.
          </p>
        </div>

        {/* Division Filter Badges */}
        <div className="mb-6 flex flex-wrap items-center gap-2 border-b border-border pb-4">
          <span className="text-xs font-mono text-muted-foreground flex items-center gap-1 mr-2">
            <Funnel size={12} /> Division:
          </span>
          <button
            onClick={() => handleDivisionFilter(undefined)}
            className={cn(
              "text-xs px-2.5 py-1 rounded-full font-mono transition-colors",
              !search.division
                ? "bg-foreground text-background font-semibold"
                : "bg-muted text-muted-foreground hover:text-foreground"
            )}
          >
            All Divisions
          </button>
          {DIVISIONS.map((div) => (
            <button
              key={div}
              onClick={() => handleDivisionFilter(div)}
              className={cn(
                "text-xs px-2.5 py-1 rounded-full font-mono transition-colors",
                search.division === div
                  ? "bg-foreground text-background font-semibold"
                  : "bg-muted text-muted-foreground hover:text-foreground"
              )}
            >
              {div}
            </button>
          ))}
        </div>

        {/* Search Input Bar */}
        <div className="mb-6">
          <form onSubmit={handleSearchSubmit} className="flex gap-2 max-w-md">
            <div className="relative flex-1">
              <MagnifyingGlass
                size={16}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
              />
              <input
                type="text"
                name="q"
                defaultValue={search.search || ""}
                placeholder="Search cohort title, study code, or condition..."
                className="w-full pl-9 pr-3 py-1.5 text-sm bg-paper border border-border rounded focus:outline-none focus:ring-1 focus:ring-foreground/20 font-sans"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-1.5 text-xs font-semibold bg-foreground text-background rounded hover:opacity-90 transition-opacity"
            >
              Search
            </button>
          </form>
        </div>

        {/* Data Table */}
        <GenomicsDataTable
          data={studies}
          columns={columns}
          page={page}
          totalPages={totalPages}
          total={total}
          onPageChange={handlePageChange}
          emptyMessage="No population studies match your query."
        />
      </main>
    </div>
  );
}
