import React from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowLeft,
  ArrowUpRight,
  Buildings,
  Users,
  Flask,
  CalendarBlank,
  FileText,
  MapPin,
  ChartBar,
} from "@phosphor-icons/react";

import { GenomicsHeader } from "@/genomics/components/GenomicsHeader";
import { GenomicsBreadcrumbs } from "@/genomics/components/GenomicsBreadcrumbs";
import {
  BangladeshEvidenceBadge,
  ResearchUseDisclaimer,
  InheritanceBadge,
} from "@/genomics/components/GenomicsBadges";
import { getPopulationStudyDetailFn } from "@/genomics/functions";
import { Chip, SectionLabel } from "@/components/site/Section";

export const Route = createFileRoute("/genomics/population-studies/$id")({
  loader: async ({ params }) => {
    return await getPopulationStudyDetailFn({ data: params.id });
  },
  head: ({ loaderData }) => {
    const study = (loaderData || {}) as any;
    return {
      meta: [
        {
          title: study?.study_code
            ? `${study.study_code} · Bangladesh Population Study · AKAHELIX`
            : "Population Study Detail · AKAHELIX Genomics",
        },
        {
          name: "description",
          content: study?.title
            ? `${study.title} - Cohort size N=${study.cohort_size || "N/A"}, carrier frequency: ${study.carrier_frequency ? (Number(study.carrier_frequency) * 100).toFixed(2) + "%" : "N/A"}.`
            : "Molecular epidemiological study in Bangladesh.",
        },
      ],
    };
  },
  component: PopulationStudyDetailPage,
});

function PopulationStudyDetailPage() {
  const data = Route.useLoaderData();
  const study = (data || {}) as any;
  const relatedStudies: any[] = study.relatedStudies || [];

  return (
    <div className="min-h-screen bg-background text-foreground pt-14 md:pt-16">
      <GenomicsHeader />

      <main className="container-x py-8 md:py-10">
        <GenomicsBreadcrumbs
          items={[
            { label: "Population Studies", href: "/genomics/population-studies" },
            { label: study.study_code || "Cohort Detail" },
          ]}
        />

        {/* Back navigation */}
        <div className="mb-6">
          <Link
            to="/genomics/population-studies"
            className="inline-flex items-center gap-1.5 label-mono text-muted-foreground hover:text-foreground transition-colors text-[11px]"
          >
            <ArrowLeft size={12} />
            <span>Back to Population Studies Directory</span>
          </Link>
        </div>

        {/* Header Hero Card */}
        <div className="border border-border bg-paper rounded-[3px] p-6 md:p-10 mb-12">
          <div className="flex items-center gap-2 mb-4 flex-wrap">
            <Chip>Population Epidemiology</Chip>
            <BangladeshEvidenceBadge />
            <span className="label-mono text-[11px] bg-mist border border-border px-2.5 py-0.5 rounded-[2px] text-foreground font-semibold">
              SCOPE: {study.observation_scope ? study.observation_scope.toUpperCase() : "REGIONAL"}
            </span>
            {study.division && (
              <span className="label-mono text-[11px] bg-blue/10 border border-blue/20 text-blue px-2.5 py-0.5 rounded-[2px] font-semibold flex items-center gap-1">
                <MapPin size={11} /> {study.division} Division
              </span>
            )}
          </div>

          <div className="font-mono text-xs text-muted-foreground uppercase tracking-wider mb-1">
            STUDY CODE: {study.study_code}
          </div>

          <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-foreground max-w-4xl">
            {study.title}
          </h1>

          {study.uncertainty_note && (
            <p className="text-sm text-muted-foreground mt-4 max-w-3xl leading-relaxed italic border-l-2 border-amber-500 pl-3 py-0.5 bg-amber-500/5">
              {study.uncertainty_note}
            </p>
          )}

          {/* Key Metrics Grid */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-8 pt-8 border-t border-border">
            <div className="bg-muted/40 p-4 rounded border border-border">
              <div className="text-[11px] font-mono text-muted-foreground flex items-center gap-1">
                <Users size={12} /> COHORT SIZE (N)
              </div>
              <div className="text-2xl font-mono font-bold text-foreground mt-1">
                {study.cohort_size ? Number(study.cohort_size).toLocaleString() : "—"}
              </div>
              <div className="text-[10px] text-muted-foreground mt-0.5">Total screened subjects</div>
            </div>

            <div className="bg-muted/40 p-4 rounded border border-border">
              <div className="text-[11px] font-mono text-muted-foreground flex items-center gap-1">
                <ChartBar size={12} /> CARRIER FREQUENCY
              </div>
              <div className="text-2xl font-mono font-bold text-emerald-700 mt-1">
                {study.carrier_frequency !== null && study.carrier_frequency !== undefined
                  ? `${(Number(study.carrier_frequency) * 100).toFixed(2)}%`
                  : "—"}
              </div>
              <div className="text-[10px] text-muted-foreground mt-0.5">
                {study.carrier_count ? `${study.carrier_count} documented carriers` : "Observed frequency"}
              </div>
            </div>

            <div className="bg-muted/40 p-4 rounded border border-border">
              <div className="text-[11px] font-mono text-muted-foreground flex items-center gap-1">
                <Flask size={12} /> ALLELE FREQUENCY
              </div>
              <div className="text-2xl font-mono font-bold text-foreground mt-1">
                {study.allele_frequency !== null && study.allele_frequency !== undefined
                  ? Number(study.allele_frequency).toFixed(4)
                  : "—"}
              </div>
              <div className="text-[10px] text-muted-foreground mt-0.5">Calculated mutant allele ratio</div>
            </div>

            <div className="bg-muted/40 p-4 rounded border border-border">
              <div className="text-[11px] font-mono text-muted-foreground flex items-center gap-1">
                <Buildings size={12} /> PREVALENCE / 100K
              </div>
              <div className="text-2xl font-mono font-bold text-foreground mt-1">
                {study.prevalence_per_100k !== null && study.prevalence_per_100k !== undefined
                  ? Number(study.prevalence_per_100k).toFixed(1)
                  : "—"}
              </div>
              <div className="text-[10px] text-muted-foreground mt-0.5">Estimated population rate</div>
            </div>
          </div>
        </div>

        {/* Section: Methodology & Cohort Characteristics */}
        <section className="mb-12">
          <SectionLabel n="01">Methodology & Population Cohort Characteristics</SectionLabel>

          <div className="grid md:grid-cols-2 gap-6">
            <div className="border border-border bg-paper p-6 rounded-[3px] space-y-4">
              <h3 className="font-semibold text-foreground text-sm uppercase tracking-wide">
                Cohort Demographics
              </h3>
              <dl className="space-y-3 text-sm">
                <div className="flex justify-between py-1.5 border-b border-border">
                  <dt className="text-muted-foreground">Country</dt>
                  <dd className="font-medium text-foreground">{study.country || "Bangladesh"}</dd>
                </div>
                <div className="flex justify-between py-1.5 border-b border-border">
                  <dt className="text-muted-foreground">Administrative Division</dt>
                  <dd className="font-medium text-foreground">{study.division || "National Surveillance"}</dd>
                </div>
                <div className="flex justify-between py-1.5 border-b border-border">
                  <dt className="text-muted-foreground">District / Institution</dt>
                  <dd className="font-medium text-foreground">{study.district || "Multi-center"}</dd>
                </div>
                <div className="flex justify-between py-1.5 border-b border-border">
                  <dt className="text-muted-foreground">Target Population Group</dt>
                  <dd className="font-medium text-foreground text-right">{study.population_group || "General Cohort"}</dd>
                </div>
                <div className="flex justify-between py-1.5 border-b border-border">
                  <dt className="text-muted-foreground">Screening Period</dt>
                  <dd className="font-mono text-foreground">{study.study_period || "Published baseline"}</dd>
                </div>
              </dl>
            </div>

            <div className="border border-border bg-paper p-6 rounded-[3px] space-y-4">
              <h3 className="font-semibold text-foreground text-sm uppercase tracking-wide">
                Laboratory Assay & Clinical Protocol
              </h3>
              <div>
                <div className="text-xs font-mono text-muted-foreground mb-1">EXPERIMENTAL PROTOCOL / METHODOLOGY</div>
                <p className="text-sm text-foreground bg-muted/30 p-3 rounded border border-border leading-relaxed">
                  {study.study_methodology || "High-performance liquid chromatography (HPLC) and molecular genetic confirmatory testing."}
                </p>
              </div>

              {study.affected_count !== null && study.affected_count !== undefined && (
                <div className="text-xs space-y-1">
                  <span className="text-muted-foreground">Confirmed Affected Subjects:</span>{" "}
                  <span className="font-mono font-semibold text-foreground">{study.affected_count}</span>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Section: Linked Disease */}
        {study.disease_name && (
          <section className="mb-12">
            <SectionLabel n="02">Associated Clinical Entity</SectionLabel>
            <div className="border border-border bg-paper p-6 rounded-[3px] flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <Chip>Disease Entity</Chip>
                  {study.disease_inheritance && (
                    <InheritanceBadge mode={study.disease_inheritance} />
                  )}
                </div>
                <div className="text-lg font-bold text-foreground">
                  {study.disease_name}
                </div>
              </div>
              <Link
                to="/genomics/diseases/$id"
                params={{ id: study.disease_slug || String(study.entity_id) }}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-foreground text-background rounded hover:opacity-90 transition-opacity self-start md:self-auto"
              >
                <span>View Full Disease Dossier</span>
                <ArrowUpRight size={14} />
              </Link>
            </div>
          </section>
        )}

        {/* Section: Literature Reference */}
        {study.publication_title && (
          <section className="mb-12">
            <SectionLabel n="03">Authoritative Benchmark Literature</SectionLabel>
            <div className="border border-border bg-paper p-6 rounded-[3px] space-y-3">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <span className="text-xs font-mono px-2 py-0.5 rounded bg-muted text-muted-foreground font-semibold">
                  CITATION: {study.citation_key || "PRIMARY STUDY"}
                </span>
                {study.publication_pmid && (
                  <a
                    href={`https://pubmed.ncbi.nlm.nih.gov/${study.publication_pmid}/`}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs font-mono text-blue hover:underline inline-flex items-center gap-1"
                  >
                    <span>PubMed PMID: {study.publication_pmid}</span>
                    <ArrowUpRight size={12} />
                  </a>
                )}
              </div>
              <h4 className="text-base font-bold text-foreground leading-snug">
                {study.publication_title}
              </h4>
              {study.publication_authors && (
                <div className="text-xs text-muted-foreground font-mono">
                  {study.publication_authors}
                </div>
              )}
              <div className="text-xs text-muted-foreground">
                {study.publication_journal} · {study.publication_year || "Peer-Reviewed"}
              </div>
            </div>
          </section>
        )}

        {/* Section: Related Regional Cohorts for this condition */}
        {relatedStudies.length > 0 && (
          <section className="mb-16">
            <SectionLabel n="04">Related Regional Cohorts in Bangladesh</SectionLabel>
            <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-4">
              {relatedStudies.map((rel: any) => (
                <Link
                  key={rel.study_code}
                  to="/genomics/population-studies/$id"
                  params={{ id: rel.study_code }}
                  className="border border-border bg-paper p-4 rounded hover:border-foreground/30 transition-colors flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between text-xs font-mono text-muted-foreground mb-1">
                      <span>{rel.division || "Regional"}</span>
                      {rel.carrier_frequency && (
                        <span className="text-emerald-700 font-semibold">
                          {(Number(rel.carrier_frequency) * 100).toFixed(1)}%
                        </span>
                      )}
                    </div>
                    <div className="font-medium text-sm text-foreground line-clamp-2">
                      {rel.title}
                    </div>
                  </div>
                  <div className="mt-3 pt-2 border-t border-border flex items-center justify-between text-xs text-muted-foreground">
                    <span className="font-mono">N = {rel.cohort_size ? Number(rel.cohort_size).toLocaleString() : "—"}</span>
                    <span className="text-blue inline-flex items-center gap-0.5 font-mono text-[11px]">
                      View <ArrowUpRight size={10} />
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}

        <ResearchUseDisclaimer />
      </main>
    </div>
  );
}
