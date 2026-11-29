import React from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowUpRight,
  ArrowRight,
  MagnifyingGlass,
  Buildings,
  Dna,
  FirstAid,
  Atom,
  BookOpen,
  Bookmarks,
  ShieldCheck,
  ChartBar,
} from "@phosphor-icons/react";

import { GenomicsHeader } from "@/genomics/components/GenomicsHeader";
import { GenomicsSearchInput } from "@/genomics/components/GenomicsSearchInput";
import { GenomicsVisualizations } from "@/genomics/components/GenomicsVisualizations";
import { ResearchUseDisclaimer, BangladeshEvidenceBadge, InheritanceBadge } from "@/genomics/components/GenomicsBadges";
import { getGenomicsOverviewFn, getGenomicsAnalyticsFn } from "@/genomics/functions";
import { Chip, SectionLabel } from "@/components/site/Section";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/genomics/")({
  loader: async () => {
    const [stats, analytics] = await Promise.all([
      getGenomicsOverviewFn(),
      getGenomicsAnalyticsFn(),
    ]);
    return { stats, analytics };
  },
  head: () => ({
    meta: [
      { title: "Genomics Research Database · Clinical Curation & Target Repository · AKAHELIX" },
      {
        name: "description",
        content:
          "Authoritative clinical genomics knowledge base covering molecular genetics, ClinVar variant assertions, disease-gene causality, and Bangladesh population surveillance cohorts.",
      },
      { property: "og:title", content: "Genomics Research Database · AKAHELIX" },
      {
        property: "og:description",
        content:
          "Curated clinical genetics database for diagnostic laboratories, LDT assay validation, and molecular pathology research.",
      },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://www.akahelix.com/genomics" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: "https://www.akahelix.com/genomics" }],
  }),
  component: GenomicsIndexPage,
});

function GenomicsIndexPage() {
  const { stats, analytics } = Route.useLoaderData();

  const coreDiseases = [
    {
      index: "01",
      slug: "beta-thalassemia",
      name: "Beta-thalassemia",
      inheritance: "Autosomal recessive",
      genes: ["HBB"],
      omim: "613985",
      hasBangladeshEvidence: true,
      desc: "Impaired synthesis of adult hemoglobin beta chain, leading to severe microcytic anemia, ineffective erythropoiesis, and lifelong transfusion dependence.",
    },
    {
      index: "02",
      slug: "alpha-thalassemia",
      name: "Alpha-thalassemia",
      inheritance: "Autosomal recessive",
      genes: ["HBA1", "HBA2"],
      omim: "604131",
      hasBangladeshEvidence: false,
      desc: "Reduced production of alpha-globin chains resulting in HbH disease or fatal Hb Barts hydrops fetalis syndrome.",
    },
    {
      index: "03",
      slug: "sickle-cell-disease",
      name: "Sickle Cell Disease",
      inheritance: "Autosomal recessive",
      genes: ["HBB"],
      omim: "603903",
      hasBangladeshEvidence: false,
      desc: "Homozygous or compound heterozygous HBB p.Glu7Val substitution causing HbS polymerization, vaso-occlusive crises, and hemolysis.",
    },
    {
      index: "04",
      slug: "spinal-muscular-atrophy",
      name: "Spinal Muscular Atrophy",
      inheritance: "Autosomal recessive",
      genes: ["SMN1", "SMN2"],
      omim: "253300",
      hasBangladeshEvidence: false,
      desc: "Degeneration of anterior horn alpha motor neurons driven primarily by biallelic SMN1 deletion or loss-of-function variants.",
    },
    {
      index: "05",
      slug: "cystic-fibrosis",
      name: "Cystic Fibrosis",
      inheritance: "Autosomal recessive",
      genes: ["CFTR"],
      omim: "219700",
      hasBangladeshEvidence: true,
      desc: "Multisystem disorder of epithelial chloride transport causing chronic obstructive sinopulmonary disease and exocrine pancreatic insufficiency.",
    },
    {
      index: "06",
      slug: "hereditary-breast-and-ovarian-cancer-brca1",
      name: "BRCA1 Hereditary Cancer",
      inheritance: "Autosomal dominant",
      genes: ["BRCA1"],
      omim: "604370",
      hasBangladeshEvidence: false,
      desc: "Germline DNA double-strand break repair deficiency predisposing to early-onset breast, ovarian, and related epithelial malignancies.",
    },
  ];

  return (
    <div className="min-h-screen bg-background text-foreground pt-14 md:pt-16">
      {/* Sub-navigation bar under fixed header */}
      <GenomicsHeader />

      {/* Hero Section: Scientific Search as Primary Focus */}
      <section className="border-b border-border bg-paper py-12 md:py-16">
        <div className="container-x">
          <div className="max-w-4xl mx-auto text-center">
            <div className="inline-flex items-center gap-2 mb-4 flex-wrap justify-center">
              <Chip>Genomics Research Gateway</Chip>
              <span className="label-mono text-[10px] text-emerald-700 bg-emerald-500/10 border border-emerald-500/30 px-2 py-0.5 rounded-[2px] font-semibold inline-flex items-center gap-1">
                <span>🇧🇩</span>
                <span>BGDD Integrated Knowledge Base</span>
              </span>
              <span className="label-mono text-[10px] text-muted-foreground bg-muted border border-border px-2 py-0.5 rounded-[2px]">
                GRCh38.p14 · RUO
              </span>
            </div>

            <h1 className="text-3xl sm:text-4xl md:text-5xl font-bold tracking-tight text-foreground leading-[1.1] mb-4">
              Molecular Genetics & Reference Curation Repository
            </h1>

            <p className="text-sm md:text-base text-muted-foreground max-w-2xl mx-auto leading-relaxed mb-8">
              Authoritative clinical genetics knowledge base linking human diseases, causative genes, ClinVar assertions, and Bangladesh regional population cohorts with documented provenance.
            </p>

            {/* Primary Search Input */}
            <div className="text-left max-w-3xl mx-auto">
              <GenomicsSearchInput
                placeholder="Search by gene (e.g. HBB, ATP7B), disease, ClinVar VCV, cohort (e.g. Rangpur), or PMID..."
                autoFocus={true}
              />
            </div>

            {/* Quick Category Jump Links */}
            <div className="mt-8 pt-6 border-t border-border flex items-center justify-center flex-wrap gap-2 text-xs font-mono">
              <span className="text-muted-foreground text-[11px] mr-1">Direct Catalogs:</span>
              <Link
                to="/genomics/search"
                search={{ category: "population_studies", bangladeshOnly: true }}
                className="px-2.5 py-1 rounded-[3px] border border-emerald-600/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 hover:border-emerald-600 transition-colors inline-flex items-center gap-1 font-semibold"
              >
                <span>🇧🇩</span>
                <span>Populations ({stats?.populationStudiesCount || 8})</span>
              </Link>
              <Link
                to="/genomics/diseases"
                className="px-2.5 py-1 rounded-[3px] border border-border bg-background text-foreground hover:border-foreground/40 transition-colors inline-flex items-center gap-1"
              >
                <span>Diseases ({stats?.diseasesCount || 0})</span>
              </Link>
              <Link
                to="/genomics/genes"
                className="px-2.5 py-1 rounded-[3px] border border-border bg-background text-foreground hover:border-foreground/40 transition-colors inline-flex items-center gap-1"
              >
                <span>Genes ({stats?.genesCount || 0})</span>
              </Link>
              <Link
                to="/genomics/variants"
                className="px-2.5 py-1 rounded-[3px] border border-border bg-background text-foreground hover:border-foreground/40 transition-colors inline-flex items-center gap-1"
              >
                <span>Variants ({stats?.variantsCount || 0})</span>
              </Link>
              <Link
                to="/genomics/research"
                className="px-2.5 py-1 rounded-[3px] border border-border bg-background text-foreground hover:border-foreground/40 transition-colors inline-flex items-center gap-1"
              >
                <span>Literature ({stats?.publicationsCount || 0})</span>
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Metric Strip: High-Contrast Scientific Inventory */}
      <section className="border-b border-border py-8 md:py-10 bg-background">
        <div className="container-x">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <div className="border border-border bg-paper p-5 rounded-[4px] flex flex-col justify-between">
              <span className="label-mono text-[10px] text-muted-foreground uppercase block">
                01 / Targeted Conditions
              </span>
              <div className="mt-3">
                <span className="font-mono text-3xl md:text-4xl font-bold text-foreground block">
                  {String(stats?.diseasesCount || 0).padStart(2, "0")}
                </span>
                <span className="text-[11px] text-muted-foreground mt-1 block">
                  OMIM & MONDO Entities
                </span>
              </div>
            </div>

            <div className="border border-border bg-paper p-5 rounded-[4px] flex flex-col justify-between">
              <span className="label-mono text-[10px] text-muted-foreground uppercase block">
                02 / Causative Loci
              </span>
              <div className="mt-3">
                <span className="font-mono text-3xl md:text-4xl font-bold text-foreground block">
                  {String(stats?.genesCount || 0).padStart(2, "0")}
                </span>
                <span className="text-[11px] text-muted-foreground mt-1 block">
                  HGNC Approved Genes
                </span>
              </div>
            </div>

            <div className="border border-border bg-paper p-5 rounded-[4px] flex flex-col justify-between">
              <span className="label-mono text-[10px] text-muted-foreground uppercase block">
                03 / Curated Alleles
              </span>
              <div className="mt-3">
                <span className="font-mono text-3xl md:text-4xl font-bold text-foreground block">
                  {String(stats?.variantsCount || 0).padStart(2, "0")}
                </span>
                <span className="text-[11px] text-muted-foreground mt-1 block">
                  ClinVar VCV Accessions
                </span>
              </div>
            </div>

            <div className="border border-border bg-paper p-5 rounded-[4px] flex flex-col justify-between">
              <span className="label-mono text-[10px] text-emerald-700 uppercase block font-semibold">
                04 / BD Populations · 🇧🇩
              </span>
              <div className="mt-3">
                <span className="font-mono text-3xl md:text-4xl font-bold text-emerald-700 block">
                  {String(stats?.populationStudiesCount || 8).padStart(2, "0")}
                </span>
                <span className="text-[11px] text-muted-foreground mt-1 block">
                  Regional Cohorts
                </span>
              </div>
            </div>

            <div className="border border-border bg-paper p-5 rounded-[4px] flex flex-col justify-between">
              <span className="label-mono text-[10px] text-muted-foreground uppercase block">
                05 / Cited Literature
              </span>
              <div className="mt-3">
                <span className="font-mono text-3xl md:text-4xl font-bold text-foreground block">
                  {String(stats?.publicationsCount || 0).padStart(2, "0")}
                </span>
                <span className="text-[11px] text-muted-foreground mt-1 block">
                  PubMed Benchmark PMIDs
                </span>
              </div>
            </div>

            <div className="border border-border bg-paper p-5 rounded-[4px] flex flex-col justify-between">
              <span className="label-mono text-[10px] text-muted-foreground uppercase block">
                06 / Sources & Feeds
              </span>
              <div className="mt-3">
                <span className="font-mono text-3xl md:text-4xl font-bold text-blue block">
                  {String(stats?.sourcesCount || 0).padStart(2, "0")}
                </span>
                <span className="text-[11px] text-muted-foreground mt-1 block">
                  Authoritative Feeds
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Core Reference Disease Panels */}
      <section className="container-x py-12 md:py-16">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8 pb-4 border-b border-border">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <Chip>Clinical Reference Panels</Chip>
              <span className="label-mono text-[10px] text-muted-foreground">Panel Catalog · Index 01</span>
            </div>
            <h2 className="text-2xl md:text-3xl font-bold tracking-tight text-foreground">
              Targeted Genetic Disease Profiles
            </h2>
            <p className="text-sm text-muted-foreground mt-1 max-w-2xl">
              Curation profiles indexing causative genes, inheritance mechanisms, OMIM references, and regional Bangladesh epidemiology.
            </p>
          </div>
          <Link
            to="/genomics/diseases"
            className="text-xs font-mono text-blue hover:underline inline-flex items-center gap-1.5 font-semibold shrink-0"
          >
            <span>Full Disease Directory</span>
            <ArrowRight size={13} />
          </Link>
        </div>

        {/* Clean 3-Column Card Grid (NO gray gap blocks) */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {coreDiseases.map((disease) => (
            <div
              key={disease.slug}
              className="bg-paper border border-border rounded-[4px] p-6 flex flex-col justify-between hover:border-foreground/40 transition-colors"
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-3">
                  <span className="font-mono text-xs text-muted-foreground">
                    P—{disease.index}
                  </span>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {disease.hasBangladeshEvidence && (
                      <BangladeshEvidenceBadge />
                    )}
                    <InheritanceBadge mode={disease.inheritance} />
                  </div>
                </div>

                <h3 className="text-lg font-bold text-foreground mb-2">
                  <Link
                    to="/genomics/diseases/$id"
                    params={{ id: disease.slug }}
                    className="hover:text-blue transition-colors"
                  >
                    {disease.name}
                  </Link>
                </h3>

                <p className="text-xs text-muted-foreground leading-relaxed font-sans line-clamp-3 mb-4">
                  {disease.desc}
                </p>
              </div>

              <div className="pt-4 border-t border-border flex items-center justify-between">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[10px] font-mono text-muted-foreground">Loci:</span>
                  {disease.genes.map((g) => (
                    <Link
                      key={g}
                      to="/genomics/genes/$id"
                      params={{ id: g }}
                      className="font-mono text-xs font-bold text-blue bg-blue/5 border border-blue/20 px-2 py-0.5 rounded-[2px] hover:bg-blue/10 transition-colors"
                    >
                      {g}
                    </Link>
                  ))}
                </div>

                <Link
                  to="/genomics/diseases/$id"
                  params={{ id: disease.slug }}
                  className="font-mono text-xs font-semibold text-blue inline-flex items-center gap-1 hover:underline"
                >
                  <span>Dossier</span>
                  <ArrowUpRight size={12} />
                </Link>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Scientific Analytics, Relationship Graph & Provenance */}
      <section className="container-x py-12 md:py-16 border-t border-border">
        <div className="mb-8 pb-4 border-b border-border">
          <div className="flex items-center gap-2 mb-2">
            <Chip>Relational Analytics</Chip>
            <span className="label-mono text-[10px] text-muted-foreground">Index 02</span>
          </div>
          <h2 className="text-2xl md:text-3xl font-bold tracking-tight text-foreground">
            Relational Causality, Genomic Distribution & Source Provenance
          </h2>
          <p className="text-sm text-muted-foreground mt-1 max-w-3xl">
            Live interactive evidence graph exploring relationships across conditions, causative genes, and ClinVar submitted assertions.
          </p>
        </div>

        <GenomicsVisualizations analytics={analytics} />
      </section>

      {/* Governance & Provenance Section */}
      <section className="bg-paper border-t border-border py-12 md:py-16">
        <div className="container-x">
          <div className="mb-8 pb-4 border-b border-border">
            <div className="flex items-center gap-2 mb-2">
              <Chip>Scientific Governance</Chip>
              <span className="label-mono text-[10px] text-muted-foreground">Index 03</span>
            </div>
            <h2 className="text-2xl md:text-3xl font-bold tracking-tight text-foreground">
              Scientific Standards & Review Workflow
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="border border-border bg-background p-6 rounded-[4px] space-y-3">
              <span className="font-mono text-xs font-semibold text-blue">G—01 / Architecture</span>
              <h3 className="text-base font-bold text-foreground">
                Authoritative Provenance
              </h3>
              <p className="text-xs text-muted-foreground leading-relaxed font-sans">
                Ingested from NCBI Gene, ClinVar, MedGen, PubMed, HGNC, and HPO using rate-limited official APIs and open data dumps. Original source payloads and sync timestamps are preserved separately from scientist curation revisions.
              </p>
            </div>

            <div className="border border-border bg-background p-6 rounded-[4px] space-y-3">
              <span className="font-mono text-xs font-semibold text-blue">G—02 / Guidelines</span>
              <h3 className="text-base font-bold text-foreground">
                ACMG/AMP Framework
              </h3>
              <p className="text-xs text-muted-foreground leading-relaxed font-sans">
                Variant classifications reflect ClinVar submitted assertions (SCVs), reference records (RCVs), and ClinGen expert panel specifications. Incomplete or conflicting evidence is explicitly labeled with review status.
              </p>
            </div>

            <div className="border border-border bg-background p-6 rounded-[4px] space-y-3">
              <span className="font-mono text-xs font-semibold text-blue">G—03 / Curation Status</span>
              <h3 className="text-base font-bold text-foreground">
                Imported vs. Approved Separation
              </h3>
              <p className="text-xs text-muted-foreground leading-relaxed font-sans">
                Automated imports are never automatically approved. Each record displays its curation review status, and unsupported or quarantined revisions remain strictly isolated from public research views.
              </p>
            </div>
          </div>

          <ResearchUseDisclaimer />
        </div>
      </section>
    </div>
  );
}
