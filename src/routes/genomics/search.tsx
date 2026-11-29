import React from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  ArrowUpRight,
  DownloadSimple,
  Funnel,
  X,
  Buildings,
  Dna,
  FirstAid,
  Atom,
  BookOpen,
  Bookmarks,
  Sliders,
} from "@phosphor-icons/react";

import { GenomicsHeader } from "@/genomics/components/GenomicsHeader";
import { GenomicsBreadcrumbs } from "@/genomics/components/GenomicsBreadcrumbs";
import { GenomicsSearchInput } from "@/genomics/components/GenomicsSearchInput";
import {
  PathogenicityBadge,
  ClinVarStarsBadge,
  InheritanceBadge,
  BangladeshEvidenceBadge,
  ResearchUseDisclaimer,
} from "@/genomics/components/GenomicsBadges";
import { searchGenomicsFn } from "@/genomics/functions";
import type { SearchCategory } from "@/genomics/db/client";
import { Chip, SectionLabel } from "@/components/site/Section";
import { cn } from "@/lib/utils";

interface SearchParams {
  q?: string | undefined;
  category?: SearchCategory | undefined;
  significance?: string | undefined;
  chromosome?: string | undefined;
  inheritance?: string | undefined;
  evidenceLevel?: string | undefined;
  reviewStatus?: string | undefined;
  division?: string | undefined;
  bangladeshOnly?: boolean | undefined;
}

const VALID_CATEGORIES: SearchCategory[] = [
  "all",
  "population_studies",
  "variants",
  "diseases",
  "genes",
  "phenotypes",
  "publications",
];

export const Route = createFileRoute("/genomics/search")({
  validateSearch: (search: Record<string, unknown>): SearchParams => {
    const rawCat = typeof search["category"] === "string" ? search["category"] : "all";
    return {
      q: typeof search["q"] === "string" ? search["q"] : "",
      category: VALID_CATEGORIES.includes(rawCat as SearchCategory)
        ? (rawCat as SearchCategory)
        : "all",
      significance: typeof search["significance"] === "string" && search["significance"] ? search["significance"] : undefined,
      chromosome: typeof search["chromosome"] === "string" && search["chromosome"] ? search["chromosome"] : undefined,
      inheritance: typeof search["inheritance"] === "string" && search["inheritance"] ? search["inheritance"] : undefined,
      evidenceLevel: typeof search["evidenceLevel"] === "string" && search["evidenceLevel"] ? search["evidenceLevel"] : undefined,
      reviewStatus: typeof search["reviewStatus"] === "string" && search["reviewStatus"] ? search["reviewStatus"] : undefined,
      division: typeof search["division"] === "string" && search["division"] ? search["division"] : undefined,
      bangladeshOnly: search["bangladeshOnly"] === true || search["bangladeshOnly"] === "true",
    };
  },
  loaderDeps: ({ search }) => search,
  loader: async ({ deps }) => {
    return await searchGenomicsFn({
      data: {
        q: deps.q || "",
        category: deps.category || "all",
        significance: deps.significance,
        chromosome: deps.chromosome,
        inheritance: deps.inheritance,
        evidenceLevel: deps.evidenceLevel,
        reviewStatus: deps.reviewStatus,
        division: deps.division,
        bangladeshOnly: deps.bangladeshOnly,
        limit: 30,
      },
    });
  },
  head: () => ({
    meta: [
      {
        title: "Clinical Genomics Scientific Search Engine · AKAHELIX",
      },
      {
        name: "description",
        content:
          "Search human genetic diseases, causative genes, ClinVar variants, HGVS coordinates, Bangladesh population surveillance cohorts, and clinical assertions in the AKAHELIX Genomics Database.",
      },
    ],
  }),
  component: GenomicsSearchPage,
});

function GenomicsSearchPage() {
  const search = Route.useSearch();
  const searchResult: any = Route.useLoaderData();
  const navigate = useNavigate();

  const updateFilter = (patch: Partial<SearchParams>) => {
    navigate({
      to: "/genomics/search",
      search: { ...search, ...patch },
    });
  };

  const clearAllFilters = () => {
    navigate({
      to: "/genomics/search",
      search: { q: search.q || "", category: "all" },
    });
  };

  const buildExportUrl = (format: "csv" | "json") => {
    const params = new URLSearchParams();
    params.set("action", "export");
    params.set("format", format);
    if (search.category) params.set("entity", search.category);
    if (search.q) params.set("q", search.q);
    if (search.chromosome) params.set("chromosome", search.chromosome);
    if (search.inheritance) params.set("inheritance", search.inheritance);
    if (search.significance) params.set("significance", search.significance);
    if (search.evidenceLevel) params.set("evidenceLevel", search.evidenceLevel);
    if (search.reviewStatus) params.set("reviewStatus", search.reviewStatus);
    if (search.division) params.set("division", search.division);
    if (search.bangladeshOnly) params.set("bangladeshOnly", "true");
    return `/api/genomics?${params.toString()}`;
  };

  const facets = searchResult?.facets || {
    chromosomes: [],
    inheritances: [],
    significances: [],
    evidenceLevels: [],
    reviewStatuses: ["approved", "pending_review"],
    divisions: ["Dhaka", "Chattogram", "Rajshahi", "Khulna", "Barishal", "Sylhet", "Rangpur", "Mymensingh"],
  };

  const diseases = searchResult?.diseases || [];
  const genes = searchResult?.genes || [];
  const variants = searchResult?.variants || [];
  const phenotypes = searchResult?.phenotypes || [];
  const populationStudies = searchResult?.population_studies || [];
  const publications = searchResult?.publications || [];

  const [showFilters, setShowFilters] = useState(false);

  const activeFilters = [
    search.division && `Division: ${search.division}`,
    search.significance && `Significance: ${search.significance}`,
    search.inheritance && `Inheritance: ${search.inheritance}`,
    search.chromosome && `Chr: ${search.chromosome}`,
    search.evidenceLevel && `Evidence: ${search.evidenceLevel}`,
    search.reviewStatus && `Review: ${search.reviewStatus}`,
    search.bangladeshOnly && "Bangladesh Evidence Only",
  ].filter(Boolean);
  const activeFilterCount = activeFilters.length;
  const hasActiveFilters = activeFilterCount > 0;

  return (
    <div className="min-h-screen bg-background text-foreground pt-14 md:pt-16">
      <GenomicsHeader />

      <main className="container-x py-5 md:py-8">
        {/* Compact, Focused Search Header (Immediate Results Focus) */}
        <div className="mb-5">
          <div className="flex items-center justify-between gap-3 mb-2.5 flex-wrap text-xs font-mono text-muted-foreground">
            <div className="flex items-center gap-2">
              <Link to="/genomics" className="hover:text-foreground transition-colors inline-flex items-center gap-1">
                <span>← Genomics Catalog</span>
              </Link>
              <span>/</span>
              <span className="text-foreground font-semibold">Scientific Query</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] text-emerald-700 bg-emerald-500/10 border border-emerald-500/30 px-2 py-0.5 rounded-[2px] font-semibold inline-flex items-center gap-1">
                <span>🇧🇩</span>
                <span>BGDD Integrated</span>
              </span>
              <span className="text-[10px] bg-muted border border-border px-1.5 py-0.5 rounded text-muted-foreground">
                GRCh38.p14
              </span>
            </div>
          </div>

          <GenomicsSearchInput
            initialQuery={search.q || ""}
            initialCategory={search.category || "all"}
            autoFocus={!search.q}
            compact={true}
            showQuickChips={!search.q}
          />
        </div>

        {/* Results Toolbar: Count, Category Tabs & Filter Toggle */}
        <div className="mb-6 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-2.5 border-b border-border">
            {/* Direct Result Status */}
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-foreground">
                {search.q ? (
                  <>
                    <span className="font-mono text-blue font-bold">{searchResult.total || 0}</span> {searchResult.total === 1 ? "record" : "records"} found for{" "}
                    <span className="underline underline-offset-2 decoration-foreground/30 font-bold">"{search.q}"</span>
                  </>
                ) : (
                  <>
                    <span className="font-mono text-blue font-bold">{searchResult.total || 0}</span> total scientific records
                  </>
                )}
              </span>
            </div>

            {/* Quick Filter & Action Controls */}
            <div className="flex items-center gap-2 flex-wrap">
              {/* Prioritize Bangladesh Evidence Quick Toggle */}
              <button
                type="button"
                onClick={() => updateFilter({ bangladeshOnly: !search.bangladeshOnly })}
                className={cn(
                  "px-2.5 py-1 label-mono text-xs rounded-[3px] border transition-colors inline-flex items-center gap-1.5 cursor-pointer font-medium",
                  search.bangladeshOnly
                    ? "bg-emerald-700 text-white border-emerald-700 font-semibold shadow-xs"
                    : "bg-paper text-muted-foreground border-border hover:border-foreground/40 hover:text-foreground"
                )}
              >
                <span>🇧🇩</span>
                <span>BD Evidence Only</span>
                {search.bangladeshOnly && <span className="text-[10px] ml-0.5">✕</span>}
              </button>

              {/* Collapsible Filter Toggle */}
              <button
                type="button"
                onClick={() => setShowFilters(!showFilters)}
                className={cn(
                  "px-2.5 py-1 label-mono text-xs rounded-[3px] border transition-colors inline-flex items-center gap-1.5 cursor-pointer",
                  showFilters || hasActiveFilters
                    ? "bg-foreground text-background font-semibold"
                    : "bg-paper text-muted-foreground border-border hover:border-foreground/40 hover:text-foreground"
                )}
              >
                <Sliders size={13} />
                <span>Filters</span>
                {hasActiveFilters && (
                  <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-blue text-white font-mono">
                    {activeFilterCount}
                  </span>
                )}
              </button>

              {/* Exports */}
              <a
                href={buildExportUrl("csv")}
                className="px-2.5 py-1 border border-border bg-paper hover:border-foreground/50 rounded-[3px] label-mono text-xs inline-flex items-center gap-1 transition-colors text-muted-foreground hover:text-foreground shadow-xs"
                title="Export CSV"
              >
                <DownloadSimple size={12} />
                <span>CSV</span>
              </a>
              <a
                href={buildExportUrl("json")}
                className="px-2.5 py-1 border border-border bg-paper hover:border-foreground/50 rounded-[3px] label-mono text-xs inline-flex items-center gap-1 transition-colors text-muted-foreground hover:text-foreground shadow-xs"
                title="Export JSON"
              >
                <DownloadSimple size={12} />
                <span>JSON</span>
              </a>
            </div>
          </div>

          {/* Category Navigation Pills (Scientific Hierarchy: All, Diseases, Genes, Variants, Populations, Phenotypes, Literature) */}
          <div className="flex items-center flex-wrap gap-1.5">
            {(
              [
                { id: "all", label: "All", count: searchResult.total || 0 },
                { id: "diseases", label: "Diseases", count: diseases.length },
                { id: "genes", label: "Genes", count: genes.length },
                { id: "variants", label: "Variants", count: variants.length },
                { id: "population_studies", label: "Populations · 🇧🇩", count: populationStudies.length },
                { id: "phenotypes", label: "Phenotypes", count: phenotypes.length },
                { id: "publications", label: "Literature", count: publications.length },
              ] as const
            ).map((tab) => {
              const isSelected = (search.category || "all") === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => updateFilter({ category: tab.id })}
                  className={cn(
                    "px-3 py-1 label-mono text-xs rounded-[3px] transition-all cursor-pointer inline-flex items-center gap-1.5 font-medium border",
                    isSelected
                      ? "bg-foreground text-background border-foreground font-semibold shadow-xs"
                      : "bg-paper text-muted-foreground border-border hover:text-foreground hover:border-foreground/30"
                  )}
                >
                  <span>{tab.label}</span>
                  <span
                    className={cn(
                      "text-[10px] px-1.5 py-0.2 rounded-full font-mono",
                      isSelected
                        ? "bg-background/20 text-background"
                        : "bg-muted text-muted-foreground"
                    )}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Faceted Filter Toolbar - Collapsible Shelf */}
          {(showFilters || hasActiveFilters) && (
            <div className="border border-border bg-paper rounded-[4px] p-4 shadow-xs space-y-3 mt-3">
              <div className="flex items-center justify-between pb-2 border-b border-border/60">
                <span className="text-xs font-mono text-muted-foreground font-semibold flex items-center gap-1.5">
                  <Sliders size={13} /> Faceted Evidence Filters
                </span>
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={clearAllFilters}
                    className="text-xs text-blue hover:underline font-mono inline-flex items-center gap-1 cursor-pointer"
                  >
                    <X size={11} /> Clear All Filters
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                <select
                  aria-label="Filter by Geographic Division"
                  value={search.division || ""}
                  onChange={(e) => updateFilter({ division: e.target.value || undefined })}
                  className="px-2.5 py-1.5 border border-border bg-background rounded-[3px] text-xs font-mono text-foreground focus:outline-none focus:ring-1 focus:ring-foreground/20"
                >
                  <option value="">All BD Divisions</option>
                  {(facets.divisions || []).map((div: string) => (
                    <option key={div} value={div}>
                      {div} Division
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filter by Clinical Significance"
                  value={search.significance || ""}
                  onChange={(e) => updateFilter({ significance: e.target.value || undefined })}
                  className="px-2.5 py-1.5 border border-border bg-background rounded-[3px] text-xs font-mono text-foreground focus:outline-none focus:ring-1 focus:ring-foreground/20"
                >
                  <option value="">All Significance</option>
                  {facets.significances.map((sig: string) => (
                    <option key={sig} value={sig}>
                      {sig}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filter by Inheritance Pattern"
                  value={search.inheritance || ""}
                  onChange={(e) => updateFilter({ inheritance: e.target.value || undefined })}
                  className="px-2.5 py-1.5 border border-border bg-background rounded-[3px] text-xs font-mono text-foreground focus:outline-none focus:ring-1 focus:ring-foreground/20"
                >
                  <option value="">All Inheritance</option>
                  {facets.inheritances.map((inh: string) => (
                    <option key={inh} value={inh}>
                      {inh}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filter by Chromosome"
                  value={search.chromosome || ""}
                  onChange={(e) => updateFilter({ chromosome: e.target.value || undefined })}
                  className="px-2.5 py-1.5 border border-border bg-background rounded-[3px] text-xs font-mono text-foreground focus:outline-none focus:ring-1 focus:ring-foreground/20"
                >
                  <option value="">All Chromosomes</option>
                  {facets.chromosomes.map((c: string) => (
                    <option key={c} value={c}>
                      Chr {c}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filter by Evidence Level"
                  value={search.evidenceLevel || ""}
                  onChange={(e) => updateFilter({ evidenceLevel: e.target.value || undefined })}
                  className="px-2.5 py-1.5 border border-border bg-background rounded-[3px] text-xs font-mono text-foreground focus:outline-none focus:ring-1 focus:ring-foreground/20"
                >
                  <option value="">All Evidence Levels</option>
                  {facets.evidenceLevels.map((ev: string) => (
                    <option key={ev} value={ev}>
                      {ev}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filter by Review Status"
                  value={search.reviewStatus || ""}
                  onChange={(e) => updateFilter({ reviewStatus: e.target.value || undefined })}
                  className="px-2.5 py-1.5 border border-border bg-background rounded-[3px] text-xs font-mono text-foreground focus:outline-none focus:ring-1 focus:ring-foreground/20"
                >
                  <option value="">All Review Status</option>
                  {facets.reviewStatuses.map((rs: string) => (
                    <option key={rs} value={rs}>
                      {rs === "approved" ? "Scientist-Approved" : "Pending Review"}
                    </option>
                  ))}
                </select>
              </div>

              {/* Active Filter Chips */}
              {hasActiveFilters && (
                <div className="flex items-center gap-2 pt-2 border-t border-border/40 flex-wrap">
                  <span className="text-[10px] font-mono text-muted-foreground uppercase">Active:</span>
                  {search.bangladeshOnly && (
                    <span className="label-mono text-xs bg-emerald-500/10 border border-emerald-500/30 text-emerald-800 dark:text-emerald-300 px-2.5 py-0.5 rounded-[3px] inline-flex items-center gap-1.5">
                      <span>🇧🇩 Bangladesh Only</span>
                      <button
                        type="button"
                        onClick={() => updateFilter({ bangladeshOnly: undefined })}
                        className="hover:text-red-500 font-bold cursor-pointer"
                      >
                        ✕
                      </button>
                    </span>
                  )}
                  {search.division && (
                    <span className="label-mono text-xs bg-blue/10 border border-blue/20 text-blue px-2.5 py-0.5 rounded-[3px] inline-flex items-center gap-1.5">
                      <span>Division: {search.division}</span>
                      <button
                        type="button"
                        onClick={() => updateFilter({ division: undefined })}
                        className="hover:text-red-500 font-bold cursor-pointer"
                      >
                        ✕
                      </button>
                    </span>
                  )}
                  {search.significance && (
                    <span className="label-mono text-xs bg-muted border border-border px-2.5 py-0.5 rounded-[3px] text-muted-foreground inline-flex items-center gap-1.5">
                      <span>Significance: {search.significance}</span>
                      <button
                        type="button"
                        onClick={() => updateFilter({ significance: undefined })}
                        className="hover:text-foreground font-bold cursor-pointer"
                      >
                        ✕
                      </button>
                    </span>
                  )}
                  {search.chromosome && (
                    <span className="label-mono text-xs bg-muted border border-border px-2.5 py-0.5 rounded-[3px] text-muted-foreground inline-flex items-center gap-1.5">
                      <span>Chr: {search.chromosome}</span>
                      <button
                        type="button"
                        onClick={() => updateFilter({ chromosome: undefined })}
                        className="hover:text-foreground font-bold cursor-pointer"
                      >
                        ✕
                      </button>
                    </span>
                  )}
                  {search.inheritance && (
                    <span className="label-mono text-xs bg-muted border border-border px-2.5 py-0.5 rounded-[3px] text-muted-foreground inline-flex items-center gap-1.5">
                      <span>Inheritance: {search.inheritance}</span>
                      <button
                        type="button"
                        onClick={() => updateFilter({ inheritance: undefined })}
                        className="hover:text-foreground font-bold cursor-pointer"
                      >
                        ✕
                      </button>
                    </span>
                  )}
                  {search.evidenceLevel && (
                    <span className="label-mono text-xs bg-muted border border-border px-2.5 py-0.5 rounded-[3px] text-muted-foreground inline-flex items-center gap-1.5">
                      <span>Evidence: {search.evidenceLevel}</span>
                      <button
                        type="button"
                        onClick={() => updateFilter({ evidenceLevel: undefined })}
                        className="hover:text-foreground font-bold cursor-pointer"
                      >
                        ✕
                      </button>
                    </span>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Results Area */}
        {searchResult.total === 0 ? (
          <div className="border border-border bg-paper rounded-[4px] p-12 text-center shadow-xs">
            <span className="label-mono text-muted-foreground text-xs uppercase block mb-2">
              0 Matches Found
            </span>
            <h2 className="text-xl font-bold text-foreground mb-2">
              No scientific records matched "{search.q || "selected filters"}"
            </h2>
            <p className="text-sm text-muted-foreground max-w-md mx-auto mb-6">
              Try searching with standard HGVS cDNA notation (e.g., c.79G&gt;A), official HGNC gene symbols (e.g., HBB, CFTR, SMN1), division names (Rangpur, Khulna), or clear your active filters.
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearAllFilters}
                className="px-4 py-2 text-xs font-semibold bg-foreground text-background rounded hover:opacity-90 transition-opacity"
              >
                Reset All Filters
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-10">
            {/* 1. Diseases Section (Primary Clinical Focus) */}
            {(search.category === "all" || search.category === "diseases") &&
              diseases.length > 0 && (
                <section>
                  <div className="flex items-center justify-between mb-3.5 flex-wrap gap-2">
                    <SectionLabel n="01" className="mb-0">
                      Targeted Genetic Diseases ({diseases.length})
                    </SectionLabel>
                    {search.category === "all" && (
                      <button
                        type="button"
                        onClick={() => updateFilter({ category: "diseases" })}
                        className="text-xs font-mono text-blue hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        <span>View all {diseases.length} diseases</span>
                        <ArrowUpRight size={12} />
                      </button>
                    )}
                  </div>

                  {/* Clean 3-column Card Grid */}
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {diseases.map((d: any) => (
                      <div
                        key={d.id}
                        className="bg-paper border border-border rounded-[4px] p-5 flex flex-col justify-between hover:border-foreground/40 hover:shadow-xs transition-all"
                      >
                        <div>
                          <div className="flex items-center justify-between mb-2.5 gap-2 flex-wrap">
                            <Link
                              to="/genomics/diseases/$id"
                              params={{ id: d.slug }}
                              className="font-bold text-base md:text-lg text-foreground hover:text-blue transition-colors line-clamp-1"
                            >
                              {d.name}
                            </Link>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              {d.has_bangladesh_evidence && (
                                <BangladeshEvidenceBadge />
                              )}
                              <InheritanceBadge mode={d.inheritance_mode} />
                            </div>
                          </div>

                          <div className="flex items-center gap-2 text-[10px] font-mono text-muted-foreground mb-3 flex-wrap">
                            {d.omim_id && <span className="bg-muted px-1.5 py-0.5 rounded border border-border/50">OMIM:{d.omim_id}</span>}
                            {d.mondo_id && <span className="bg-muted px-1.5 py-0.5 rounded border border-border/50">MONDO:{d.mondo_id}</span>}
                          </div>

                          {d.definition && (
                            <p className="text-xs text-muted-foreground line-clamp-3 font-sans leading-relaxed">
                              {d.definition}
                            </p>
                          )}
                        </div>

                        <div className="mt-4 pt-3 border-t border-border flex items-center justify-between text-xs font-mono">
                          <span className="text-muted-foreground text-[11px] truncate max-w-[150px]">
                            {d.inheritance_mode || "Clinical Phenotype"}
                          </span>
                          <Link
                            to="/genomics/diseases/$id"
                            params={{ id: d.slug }}
                            className="text-blue hover:underline inline-flex items-center gap-1 font-semibold text-[11px]"
                          >
                            <span>Disease Dossier</span>
                            <ArrowUpRight size={11} />
                          </Link>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

            {/* 2. Genes Section */}
            {(search.category === "all" || search.category === "genes") &&
              genes.length > 0 && (
                <section>
                  <div className="flex items-center justify-between mb-3.5 flex-wrap gap-2">
                    <SectionLabel n="02" className="mb-0">
                      Validated Causative Genes ({genes.length})
                    </SectionLabel>
                    {search.category === "all" && (
                      <button
                        type="button"
                        onClick={() => updateFilter({ category: "genes" })}
                        className="text-xs font-mono text-blue hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        <span>View all {genes.length} genes</span>
                        <ArrowUpRight size={12} />
                      </button>
                    )}
                  </div>

                  {/* Clean 3-column Card Grid */}
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {genes.map((g: any) => (
                      <div
                        key={g.id}
                        className="bg-paper border border-border rounded-[4px] p-5 flex flex-col justify-between hover:border-foreground/40 hover:shadow-xs transition-all"
                      >
                        <div>
                          <div className="flex items-center justify-between mb-2 gap-2 flex-wrap">
                            <Link
                              to="/genomics/genes/$id"
                              params={{ id: g.symbol }}
                              className="font-bold text-xl md:text-2xl font-mono text-foreground hover:text-blue transition-colors"
                            >
                              {g.symbol}
                            </Link>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              {g.has_bangladesh_evidence && (
                                <BangladeshEvidenceBadge />
                              )}
                              <span className="font-mono text-[10px] bg-muted border border-border px-2 py-0.5 rounded text-muted-foreground font-semibold">
                                Chr {g.chromosome}:{g.cytoband || g.cytogenetic_location || "q"}
                              </span>
                            </div>
                          </div>

                          <div className="text-xs md:text-sm text-foreground font-medium mb-3">{g.name}</div>

                          <div className="text-[11px] font-mono text-muted-foreground space-y-1">
                            <div>Entrez Gene ID: <span className="font-semibold text-foreground">{g.entrez_gene_id}</span></div>
                            {g.hgnc_id && <div>HGNC Accession: <span className="font-semibold text-foreground">{g.hgnc_id}</span></div>}
                          </div>
                        </div>

                        <div className="mt-4 pt-3 border-t border-border text-right">
                          <Link
                            to="/genomics/genes/$id"
                            params={{ id: g.symbol }}
                            className="text-xs font-mono text-blue hover:underline inline-flex items-center gap-1 font-semibold"
                          >
                            <span>Gene Profile</span>
                            <ArrowUpRight size={11} />
                          </Link>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

            {/* 3. Curated Variants Section */}
            {(search.category === "all" || search.category === "variants") &&
              variants.length > 0 && (
                <section>
                  <div className="flex items-center justify-between mb-3.5 flex-wrap gap-2">
                    <SectionLabel n="03" className="mb-0">
                      Curated Clinical Variants ({variants.length})
                    </SectionLabel>
                    {search.category === "all" && (
                      <button
                        type="button"
                        onClick={() => updateFilter({ category: "variants" })}
                        className="text-xs font-mono text-blue hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        <span>View all {variants.length} variants</span>
                        <ArrowUpRight size={12} />
                      </button>
                    )}
                  </div>

                  {/* Redesigned Variants Table */}
                  <div className="border border-border bg-paper rounded-[4px] overflow-hidden shadow-xs">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left font-mono text-xs">
                        <thead>
                          <tr className="bg-muted/60 border-b border-border text-muted-foreground label-mono text-[10px]">
                            <th className="py-2.5 px-3 md:px-4">Gene / Locus</th>
                            <th className="py-2.5 px-3 md:px-4">HGVS cDNA & Protein</th>
                            <th className="py-2.5 px-3 md:px-4">Evidence</th>
                            <th className="py-2.5 px-3 md:px-4">Clinical Significance</th>
                            <th className="py-2.5 px-3 md:px-4">ClinVar</th>
                            <th className="py-2.5 px-3 md:px-4 text-right">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                          {variants.map((v: any) => {
                            const geneMatch = v.preferred_name?.match(/\(([^)]+)\)/);
                            const geneSymbol = geneMatch ? geneMatch[1] : null;

                            return (
                              <tr key={v.id} className="hover:bg-muted/30 transition-colors">
                                <td className="py-2.5 px-3 md:px-4">
                                  <div className="flex items-center gap-2">
                                    {geneSymbol && (
                                      <span className="font-mono text-xs font-bold px-1.5 py-0.5 rounded bg-blue/10 text-blue border border-blue/20">
                                        {geneSymbol}
                                      </span>
                                    )}
                                    <div className="text-[11px] text-muted-foreground">
                                      {v.chromosome ? `Chr ${v.chromosome}:${v.position_vcf || ""}` : "GRCh38"}
                                    </div>
                                  </div>
                                  <div className="text-[10px] text-muted-foreground mt-0.5">
                                    VCV: {v.clinvar_vcv || "ClinVar"} {v.dbsnp_id && `· rs${v.dbsnp_id.replace(/^rs/, "")}`}
                                  </div>
                                </td>
                                <td className="py-2.5 px-3 md:px-4">
                                  <Link
                                    to="/genomics/variants/$id"
                                    params={{ id: v.clinvar_vcv || v.id }}
                                    className="font-bold text-foreground hover:text-blue hover:underline transition-colors block text-xs"
                                  >
                                    {v.hgvs_cdna || v.preferred_name || v.clinvar_vcv}
                                  </Link>
                                  {v.hgvs_protein && (
                                    <div className="text-[11px] text-muted-foreground mt-0.5 font-sans">
                                      {v.hgvs_protein}
                                    </div>
                                  )}
                                </td>
                                <td className="py-2.5 px-3 md:px-4">
                                  {v.has_bangladesh_evidence ? (
                                    <BangladeshEvidenceBadge />
                                  ) : (
                                    <span className="text-[10px] text-muted-foreground font-mono">Global ClinVar</span>
                                  )}
                                </td>
                                <td className="py-2.5 px-3 md:px-4">
                                  <PathogenicityBadge significance={v.clinical_significance} />
                                </td>
                                <td className="py-2.5 px-3 md:px-4">
                                  <ClinVarStarsBadge
                                    stars={v.gold_stars}
                                    reviewStatus={v.review_status_clinvar}
                                  />
                                </td>
                                <td className="py-2.5 px-3 md:px-4 text-right">
                                  <Link
                                    to="/genomics/variants/$id"
                                    params={{ id: v.clinvar_vcv || v.id }}
                                    className="px-2 py-1 text-[11px] font-semibold text-blue hover:bg-blue/10 rounded transition-colors inline-flex items-center gap-1"
                                  >
                                    <span>Evidence</span>
                                    <ArrowUpRight size={11} />
                                  </Link>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </section>
              )}

            {/* 4. Population Studies Section (BGDD Integrated) */}
            {(search.category === "all" || search.category === "population_studies") &&
              populationStudies.length > 0 && (
                <section>
                  <div className="flex items-center justify-between mb-3.5 flex-wrap gap-2">
                    <div className="flex items-center gap-2">
                      <SectionLabel n="04" className="mb-0">
                        Bangladesh Population Studies & Regional Epidemiology ({populationStudies.length})
                      </SectionLabel>
                      <span className="label-mono text-[10px] text-emerald-700 bg-emerald-500/10 border border-emerald-500/30 px-2 py-0.5 rounded-[2px] font-semibold">
                        🇧🇩 BGDD Surveillance
                      </span>
                    </div>
                    {search.category === "all" && (
                      <button
                        type="button"
                        onClick={() => updateFilter({ category: "population_studies" })}
                        className="text-xs font-mono text-blue hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        <span>View all {populationStudies.length} studies</span>
                        <ArrowUpRight size={12} />
                      </button>
                    )}
                  </div>

                  {/* Clean 3-column Card Grid */}
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {populationStudies.map((ps: any) => (
                      <div
                        key={ps.id}
                        className="bg-paper border border-border rounded-[4px] p-5 flex flex-col justify-between hover:border-foreground/40 hover:shadow-xs transition-all"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2 mb-2 flex-wrap">
                            <span className="font-mono text-xs font-bold text-blue">
                              {ps.study_code}
                            </span>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <BangladeshEvidenceBadge division={ps.division || "National"} />
                              {ps.observation_scope && (
                                <span className="label-mono text-[9px] bg-muted border border-border px-1.5 py-0.5 rounded-[2px] text-muted-foreground uppercase">
                                  {ps.observation_scope.replace(/_/g, " ")}
                                </span>
                              )}
                            </div>
                          </div>

                          <h3 className="font-semibold text-sm md:text-base text-foreground mb-3 leading-snug">
                            <Link
                              to="/genomics/population-studies/$id"
                              params={{ id: ps.study_code }}
                              className="hover:text-blue transition-colors line-clamp-2"
                            >
                              {ps.title}
                            </Link>
                          </h3>

                          {/* Key Statistics Grid */}
                          <div className="grid grid-cols-3 gap-2 my-3 p-2.5 bg-muted/40 border border-border rounded-[3px] text-xs font-mono">
                            <div>
                              <span className="text-[9px] text-muted-foreground block uppercase">Cohort (N)</span>
                              <span className="font-bold text-foreground text-sm">
                                {ps.cohort_size ? Number(ps.cohort_size).toLocaleString() : "—"}
                              </span>
                            </div>
                            <div>
                              <span className="text-[9px] text-muted-foreground block uppercase">Carrier Rate</span>
                              <span className="font-bold text-emerald-700 text-sm">
                                {ps.carrier_frequency != null
                                  ? `${(Number(ps.carrier_frequency) * 100).toFixed(1)}%`
                                  : "—"}
                              </span>
                            </div>
                            <div>
                              <span className="text-[9px] text-muted-foreground block uppercase">Prevalence</span>
                              <span className="font-bold text-foreground text-sm">
                                {ps.prevalence_per_100k != null
                                  ? `${Number(ps.prevalence_per_100k).toFixed(0)}/100k`
                                  : "—"}
                              </span>
                            </div>
                          </div>

                          {ps.disease_name && (
                            <div className="text-xs text-muted-foreground flex items-center gap-1.5 mt-2">
                              <span>Target Condition:</span>
                              <Link
                                to="/genomics/diseases/$id"
                                params={{ id: ps.disease_slug || ps.entity_id }}
                                className="text-foreground hover:text-blue hover:underline font-mono font-medium"
                              >
                                {ps.disease_name}
                              </Link>
                            </div>
                          )}
                        </div>

                        <div className="mt-4 pt-3 border-t border-border flex items-center justify-between text-xs font-mono">
                          <span className="text-muted-foreground text-[11px] truncate max-w-[180px]">
                            {ps.citation_key || "Primary Surveillance"}
                          </span>

                          <Link
                            to="/genomics/population-studies/$id"
                            params={{ id: ps.study_code }}
                            className="text-blue hover:underline inline-flex items-center gap-1 font-semibold text-[11px]"
                          >
                            <span>Dossier</span>
                            <ArrowUpRight size={11} />
                          </Link>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

            {/* 5. Phenotypes Section */}
            {(search.category === "all" || search.category === "phenotypes") &&
              phenotypes.length > 0 && (
                <section>
                  <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
                    <SectionLabel n="05" className="mb-0">
                      Clinical Phenotypes (HPO) ({phenotypes.length})
                    </SectionLabel>
                    {search.category === "all" && (
                      <button
                        type="button"
                        onClick={() => updateFilter({ category: "phenotypes" })}
                        className="text-xs font-mono text-blue hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        <span>View all {phenotypes.length} phenotypes</span>
                        <ArrowUpRight size={12} />
                      </button>
                    )}
                  </div>

                  {/* Clean 3-column Card Grid (NO gray void block) */}
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {phenotypes.map((p: any) => (
                      <div
                        key={p.id}
                        className="bg-paper border border-border rounded-[4px] p-5 flex flex-col justify-between hover:border-foreground/40 hover:shadow-xs transition-all"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2 mb-2">
                            <span className="font-mono text-xs text-blue font-bold">
                              {p.hpo_id}
                            </span>
                            <span className="text-[10px] font-mono text-muted-foreground uppercase">
                              HPO Term
                            </span>
                          </div>
                          <h3 className="font-semibold text-base text-foreground mb-2">{p.term}</h3>
                          {p.definition && (
                            <p className="text-xs text-muted-foreground font-sans line-clamp-3 leading-relaxed">
                              {p.definition}
                            </p>
                          )}
                        </div>
                        {Array.isArray(p.diseases) && p.diseases.length > 0 && (
                          <div className="mt-4 pt-3 border-t border-border flex items-center gap-1.5 flex-wrap">
                            <span className="text-[10px] font-mono text-muted-foreground">
                              Associated:
                            </span>
                            {p.diseases.map((d: any) => (
                              <Link
                                key={d.slug}
                                to="/genomics/diseases/$id"
                                params={{ id: d.slug }}
                                className="text-xs font-mono text-blue hover:underline"
                              >
                                {d.name}
                              </Link>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </section>
              )}

            {/* 6. Publications Section */}
            {(search.category === "all" || search.category === "publications") &&
              publications.length > 0 && (
                <section>
                  <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
                    <SectionLabel n="06" className="mb-0">
                      Benchmark Research Publications ({publications.length})
                    </SectionLabel>
                    {search.category === "all" && (
                      <button
                        type="button"
                        onClick={() => updateFilter({ category: "publications" })}
                        className="text-xs font-mono text-blue hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        <span>View all {publications.length} publications</span>
                        <ArrowUpRight size={12} />
                      </button>
                    )}
                  </div>

                  <div className="border border-border bg-paper rounded-[4px] divide-y divide-border shadow-xs">
                    {publications.map((pub: any) => (
                      <div key={pub.id} className="p-5 hover:bg-muted/20 transition-colors">
                        <div className="flex items-center justify-between gap-3 mb-1.5 flex-wrap">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs text-blue font-bold">
                              {pub.pmid ? `PMID:${pub.pmid}` : pub.doi || pub.citation_key || "Reference"}
                            </span>
                            {pub.has_bangladesh_evidence && (
                              <BangladeshEvidenceBadge />
                            )}
                          </div>
                          <span className="text-xs font-mono text-muted-foreground">
                            {pub.journal} {pub.pub_year ? `(${pub.pub_year})` : ""}
                          </span>
                        </div>
                        <h3 className="font-medium text-sm text-foreground leading-snug">
                          {pub.pmid ? (
                            <a
                              href={`https://pubmed.ncbi.nlm.nih.gov/${pub.pmid}/`}
                              target="_blank"
                              rel="noreferrer"
                              className="hover:text-blue hover:underline inline-flex items-center gap-1"
                            >
                              <span>{pub.title}</span>
                              <ArrowUpRight size={11} className="shrink-0" />
                            </a>
                          ) : (
                            pub.title
                          )}
                        </h3>
                        {pub.authors && (
                          <p className="text-xs text-muted-foreground font-mono mt-1 truncate">
                            {Array.isArray(pub.authors) ? pub.authors.join(", ") : String(pub.authors)}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </section>
              )}
          </div>
        )}
        <ResearchUseDisclaimer />
      </main>
    </div>
  );
}
