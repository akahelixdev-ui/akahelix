import React, { useEffect, useState } from "react";
import { WarningCircle, X } from "@phosphor-icons/react";
import { workspaceApiGet, workspaceApiPost, type VersionedEntityType } from "./types";

interface EntityFormModalProps {
  entityType: VersionedEntityType;
  initialRecord?: any | null;
  onClose: () => void;
  onSaved: (message: string) => void;
}

const INPUT_CLS =
  "w-full border border-border bg-background px-3 py-2 text-sm text-foreground outline-none focus:border-blue";
const LABEL_CLS = "block font-mono text-[11px] uppercase tracking-wider text-muted-foreground mb-1";
const SECTION_LABEL_CLS = "font-mono text-[11px] uppercase tracking-wider text-blue mb-2 mt-4 pb-1 border-b border-border/60";

// Inline repeater for array text fields
function RepeaterField({
  label,
  values,
  onChange,
  placeholder,
}: {
  label: string;
  values: string[];
  onChange: (arr: string[]) => void;
  placeholder?: string;
}) {
  const items = Array.isArray(values) ? values : [];
  return (
    <div className="md:col-span-2">
      <label className={LABEL_CLS}>{label}</label>
      <div className="space-y-1">
        {items.map((v, i) => (
          <div key={i} className="flex gap-2">
            <input
              className={INPUT_CLS}
              value={v}
              placeholder={placeholder}
              onChange={(e) => {
                const next = [...items];
                next[i] = e.target.value;
                onChange(next);
              }}
            />
            <button
              type="button"
              className="border border-border px-2 py-1 text-xs text-muted-foreground hover:text-red-600 cursor-pointer shrink-0"
              onClick={() => onChange(items.filter((_, j) => j !== i))}
            >
              ✕
            </button>
          </div>
        ))}
        <button
          type="button"
          className="border border-border px-3 py-1 text-xs font-medium text-blue hover:bg-blue/5 cursor-pointer"
          onClick={() => onChange([...items, ""])}
        >
          + Add
        </button>
      </div>
    </div>
  );
}

export function EntityFormModal({
  entityType,
  initialRecord,
  onClose,
  onSaved,
}: EntityFormModalProps) {
  const isEdit = Boolean(initialRecord?.id);
  const [form, setForm] = useState<any>(() => buildInitialForm(entityType, initialRecord));
  const [sourceId, setSourceId] = useState("akahelix_curation");
  const [sourceUrl, setSourceUrl] = useState("");
  const [versionTag, setVersionTag] = useState("");
  const [refPmid, setRefPmid] = useState("");
  const [changeSummary, setChangeSummary] = useState("");
  const [dirty, setDirty] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  // Relationship dropdown options (real DB records)
  const [relOptions, setRelOptions] = useState<{
    diseases: any[];
    genes: any[];
    variants: any[];
    phenotypes: any[];
    publications: any[];
  }>({ diseases: [], genes: [], variants: [], phenotypes: [], publications: [] });

  // Population study: entity_id options based on selected entity_type
  const [popStudyEntityOptions, setPopStudyEntityOptions] = useState<any[]>([]);

  useEffect(() => {
    const isRel = ["disease_gene", "variant_gene", "variant_disease", "disease_phenotype"].includes(entityType);
    if (!isRel && entityType !== "population_study") return;
    Promise.all([
      workspaceApiGet("/api/genomics-revisions?action=workspace_records&entityType=disease&limit=100").catch(() => ({ items: [] })),
      workspaceApiGet("/api/genomics-revisions?action=workspace_records&entityType=gene&limit=100").catch(() => ({ items: [] })),
      workspaceApiGet("/api/genomics-revisions?action=workspace_records&entityType=variant&limit=100").catch(() => ({ items: [] })),
      workspaceApiGet("/api/genomics-revisions?action=workspace_records&entityType=phenotype&limit=100").catch(() => ({ items: [] })),
      workspaceApiGet("/api/genomics-revisions?action=workspace_records&entityType=publication&limit=100").catch(() => ({ items: [] })),
    ]).then(([d, g, v, p, pub]) => {
      setRelOptions({
        diseases: d.items || [],
        genes: g.items || [],
        variants: v.items || [],
        phenotypes: p.items || [],
        publications: pub.items || [],
      });
    });
  }, [entityType]);

  // Population study: load entity_id options when entity_type changes
  useEffect(() => {
    if (entityType !== "population_study") return;
    const et = form.entity_type;
    if (!et) return;
    const typeMap: Record<string, string> = { disease: "disease", gene: "gene", variant: "variant" };
    const apiType = typeMap[et];
    if (!apiType) return;
    workspaceApiGet(`/api/genomics-revisions?action=workspace_records&entityType=${apiType}&limit=100`)
      .then((res) => setPopStudyEntityOptions(res.items || []))
      .catch(() => setPopStudyEntityOptions([]));
  }, [entityType, form.entity_type]);

  // Prevent background scrolling while modal is open
  useEffect(() => {
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = originalOverflow;
    };
  }, []);

  // Warn before browser unload if form has unsaved changes
  useEffect(() => {
    if (!dirty) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);

  const setField = (key: string, value: any) => {
    setDirty(true);
    setForm((prev: any) => ({ ...prev, [key]: value }));
  };

  const requestClose = () => {
    if (dirty && !confirmDiscard) {
      setConfirmDiscard(true);
      return;
    }
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const data = normalizePayload(entityType, form);
      const provenance = {
        source_id: sourceId.trim() || "akahelix_curation",
        ...(sourceUrl.trim() ? { source_url: sourceUrl.trim() } : {}),
        ...(versionTag.trim() ? { version_tag: versionTag.trim() } : {}),
        ...(form.assembly ? { assembly: form.assembly } : {}),
        ...(form.transcript_version ? { transcript_version: form.transcript_version } : {}),
        references: refPmid.trim() ? [{ pmid: refPmid.trim() }] : [],
      };

      if (isEdit) {
        const res = await workspaceApiPost("/api/genomics-revisions", {
          action: "update_draft",
          entityType,
          entityId: initialRecord.id,
          expectedVersionLock: Number(initialRecord.version_lock || 1),
          data,
          provenance,
          changeSummary: changeSummary.trim() || "Updated draft revision from Scientist Workspace",
        });
        setDirty(false);
        onSaved(`Saved draft revision #${res.revision.revision_number} for ${entityType}.`);
      } else {
        const res = await workspaceApiPost("/api/genomics-revisions", {
          action: "create_draft",
          entityType,
          data,
          provenance,
          changeSummary: changeSummary.trim() || "Initial draft revision from Scientist Workspace",
        });
        setDirty(false);
        onSaved(`Created draft revision #${res.revision.revision_number} (${res.entityId}).`);
      }
    } catch (err: any) {
      setError(
        err.code === "CONCURRENT_EDIT_CONFLICT"
          ? `Concurrent edit conflict: ${err.message} Reload the table to get the latest version_lock.`
          : err.message || "Failed to save draft."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-2 sm:p-4" role="dialog" aria-modal="true" data-lenis-prevent>
      <div className="flex flex-col w-full max-w-3xl max-h-[calc(100dvh-1rem)] sm:max-h-[90vh] border border-border bg-background shadow-xl" data-lenis-prevent>
        <div className="flex items-center justify-between border-b border-border px-4 py-3 sm:px-6 sm:py-4 shrink-0">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-wider text-blue">
              {isEdit ? `New Draft Revision · Lock v${initialRecord?.version_lock ?? 1}` : "Create Versioned Draft"}
            </p>
            <h3 className="text-lg font-medium text-foreground">
              {entityType.replace(/_/g, " ").toUpperCase()}
            </h3>
          </div>
          <button
            type="button"
            onClick={requestClose}
            aria-label="Close modal"
            className="border border-border p-1.5 text-muted-foreground hover:text-foreground cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col min-h-0 flex-1 overflow-hidden" data-lenis-prevent>
          <div className="flex-1 overflow-y-auto overscroll-contain touch-pan-y px-4 py-4 sm:px-6 sm:py-5 space-y-4" data-lenis-prevent tabIndex={0}>
            {confirmDiscard && (
              <div className="mb-4 flex items-center justify-between border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
                <span>You have unsaved changes. Discard this draft?</span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmDiscard(false)}
                    className="border border-border bg-background px-3 py-1 text-xs font-medium cursor-pointer"
                  >
                    Keep editing
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    className="bg-red-600 px-3 py-1 text-xs font-medium text-white cursor-pointer"
                  >
                    Discard
                  </button>
                </div>
              </div>
            )}

            {error && (
              <div className="mb-4 flex items-start gap-2 border border-red-300 bg-red-50 p-3 text-sm text-red-800">
                <WarningCircle size={18} className="mt-0.5 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {renderEntityFields(entityType, form, setField, relOptions, popStudyEntityOptions)}

            <div className="border-t border-border pt-4">
              <p className="mb-3 font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
                Source Provenance & Audit Summary
              </p>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <div>
                  <label className={LABEL_CLS}>Source ID *</label>
                  <input className={INPUT_CLS} value={sourceId} onChange={(e) => { setDirty(true); setSourceId(e.target.value); }} required />
                </div>
                <div>
                  <label className={LABEL_CLS}>Source Version Tag</label>
                  <input className={INPUT_CLS} placeholder="e.g. ClinVar 2026-11" value={versionTag} onChange={(e) => { setDirty(true); setVersionTag(e.target.value); }} />
                </div>
                <div>
                  <label className={LABEL_CLS}>Reference PMID</label>
                  <input className={INPUT_CLS} placeholder="e.g. 38492011" value={refPmid} onChange={(e) => { setDirty(true); setRefPmid(e.target.value); }} />
                </div>
                <div>
                  <label className={LABEL_CLS}>Source URL</label>
                  <input className={INPUT_CLS} type="url" placeholder="https://..." value={sourceUrl} onChange={(e) => { setDirty(true); setSourceUrl(e.target.value); }} />
                </div>
              </div>
              <div className="mt-3">
                <label className={LABEL_CLS}>Change Summary *</label>
                <input
                  className={INPUT_CLS}
                  placeholder="Describe scientific rationale for this revision"
                  value={changeSummary}
                  onChange={(e) => { setDirty(true); setChangeSummary(e.target.value); }}
                  required
                />
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-border px-4 py-3 sm:px-6 sm:py-4 shrink-0 bg-background">
            <button
              type="button"
              onClick={requestClose}
              className="border border-border px-4 py-2 text-sm font-medium text-foreground hover:bg-muted cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="bg-blue px-5 py-2 text-sm font-medium text-on-blue hover:bg-blue-deep disabled:opacity-50 cursor-pointer"
            >
              {submitting ? "Saving draft..." : isEdit ? "Save New Draft Revision" : "Create Draft"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function buildInitialForm(entityType: VersionedEntityType, rec: any | null): Record<string, any> {
  if (!rec) {
    if (entityType === "variant") return { assembly: "GRCh38", variant_type: "single nucleotide variant", gold_stars: 0 };
    if (entityType === "gene") return { gene_type: "protein-coding" };
    if (entityType === "disease_gene") return { relationship_type: "causative", evidence_level: "Definitive" };
    if (entityType === "variant_gene") return { relationship_type: "located_in" };
    if (entityType === "variant_disease") return { clinical_significance: "Pathogenic", gold_stars: 1 };
    if (entityType === "population_study") return { country: "Bangladesh", observation_scope: "study_location", cohort_size: "", entity_type: "disease" };
    return {};
  }
  let tm = rec.treatment_management;
  if (typeof tm === "string") {
    try {
      tm = JSON.parse(tm);
    } catch {
      tm = {};
    }
  }
  return {
    ...rec,
    treatment_pharmacological: tm?.pharmacological ?? rec.treatment_pharmacological ?? "",
    treatment_surgical: tm?.surgical ?? rec.treatment_surgical ?? "",
    treatment_supportive: tm?.supportive ?? rec.treatment_supportive ?? "",
    treatment_monitoring: tm?.monitoring ?? rec.treatment_monitoring ?? "",
    authors_csv: Array.isArray(rec.authors) ? rec.authors.join(", ") : "",
  };
}

function normalizePayload(entityType: VersionedEntityType, form: any): Record<string, any> {
  if (entityType === "disease") {
    return {
      slug: form.slug,
      name: form.name,
      concept_id: form.concept_id || null,
      omim_id: form.omim_id || null,
      orpha_code: form.orpha_code || null,
      mondo_id: form.mondo_id || null,
      icd10: form.icd10 || null,
      inheritance_mode: form.inheritance_mode || null,
      definition: form.definition || null,
      curated_summary: form.curated_summary || null,
      disease_category: form.disease_category || null,
      diagnostic_procedures: Array.isArray(form.diagnostic_procedures) ? form.diagnostic_procedures.filter(Boolean) : [],
      clinical_biochemical_findings: Array.isArray(form.clinical_biochemical_findings) ? form.clinical_biochemical_findings.filter(Boolean) : [],
      treatment_management: {
        pharmacological: form.treatment_pharmacological || null,
        surgical: form.treatment_surgical || null,
        supportive: form.treatment_supportive || null,
        monitoring: form.treatment_monitoring || null,
      },
    };
  }
  if (entityType === "gene") {
    return {
      symbol: form.symbol,
      name: form.name,
      entrez_gene_id: form.entrez_gene_id || null,
      hgnc_id: form.hgnc_id || null,
      ensembl_gene_id: form.ensembl_gene_id || null,
      omim_id: form.omim_id || null,
      chromosome: form.chromosome || null,
      cytogenetic_location: form.cytogenetic_location || null,
      nucleotide_accession: form.nucleotide_accession || null,
      protein_accession: form.protein_accession || null,
      gene_type: form.gene_type || "protein-coding",
      summary: form.summary || null,
      curated_notes: form.curated_notes || null,
    };
  }
  if (entityType === "variant") {
    return {
      clinvar_vcv: form.clinvar_vcv || null,
      preferred_name: form.preferred_name,
      hgvs_cdna: form.hgvs_cdna || null,
      hgvs_protein: form.hgvs_protein || null,
      hgvs_genomic: form.hgvs_genomic || null,
      dbsnp_id: form.dbsnp_id || null,
      variant_type: form.variant_type || "single nucleotide variant",
      molecular_consequence: form.molecular_consequence || null,
      assembly: form.assembly || "GRCh38",
      transcript_version: form.transcript_version || null,
      nucleotide_accession: form.nucleotide_accession || null,
      protein_accession: form.protein_accession || null,
      chromosome: form.chromosome || null,
      position_vcf: form.position_vcf ? Number(form.position_vcf) : null,
      ref_allele: form.ref_allele || null,
      alt_allele: form.alt_allele || null,
      clinical_significance: form.clinical_significance || null,
      review_status_clinvar: form.review_status_clinvar || null,
      gold_stars: form.gold_stars !== undefined ? Number(form.gold_stars) : 0,
      functional_evidence: {
        in_vitro: form.fe_in_vitro || null,
        in_vivo: form.fe_in_vivo || null,
        in_silico: form.fe_in_silico || null,
      },
      is_novel: Boolean(form.is_novel),
      novelty_evidence: form.novelty_evidence || null,
    };
  }
  if (entityType === "publication") {
    return {
      pmid: form.pmid || null,
      pmcid: form.pmcid || null,
      doi: form.doi || null,
      citation_key: form.citation_key || null,
      journal_url: form.journal_url || null,
      title: form.title,
      authors: typeof form.authors_csv === "string" ? form.authors_csv.split(",").map((s: string) => s.trim()).filter(Boolean) : [],
      journal: form.journal || null,
      pub_year: form.pub_year ? Number(form.pub_year) : null,
      pub_date: form.pub_date || null,
      abstract: form.abstract || null,
    };
  }
  if (entityType === "population_study") {
    return {
      study_code: form.study_code,
      title: form.title,
      entity_type: form.entity_type,
      entity_id: form.entity_id,
      publication_id: form.publication_id || null,
      country: form.country || "Bangladesh",
      division: form.division || null,
      district: form.district || null,
      observation_scope: form.observation_scope || "study_location",
      population_group: form.population_group || null,
      cohort_size: Number(form.cohort_size),
      affected_count: form.affected_count ? Number(form.affected_count) : null,
      carrier_count: form.carrier_count ? Number(form.carrier_count) : null,
      carrier_frequency: form.carrier_frequency !== "" && form.carrier_frequency !== undefined && form.carrier_frequency !== null ? Number(form.carrier_frequency) : null,
      allele_frequency: form.allele_frequency !== "" && form.allele_frequency !== undefined && form.allele_frequency !== null ? Number(form.allele_frequency) : null,
      prevalence_per_100k: form.prevalence_per_100k !== "" && form.prevalence_per_100k !== undefined && form.prevalence_per_100k !== null ? Number(form.prevalence_per_100k) : null,
      uncertainty_note: form.uncertainty_note || null,
      study_methodology: form.study_methodology,
      study_period: form.study_period || null,
    };
  }
  if (entityType === "variant_gene") {
    return {
      variant_id: form.variant_id,
      gene_id: form.gene_id,
      relationship_type: form.relationship_type || "located_in",
      exon_number: form.exon_number ? Number(form.exon_number) : null,
      intron_number: form.intron_number ? Number(form.intron_number) : null,
      consequence: form.consequence || null,
    };
  }
  if (entityType === "variant_disease") {
    return {
      variant_id: form.variant_id,
      disease_id: form.disease_id,
      clinical_significance: form.clinical_significance,
      review_status_clinvar: form.review_status_clinvar || null,
      gold_stars: form.gold_stars !== undefined ? Number(form.gold_stars) : 0,
    };
  }
  return form;
}

function renderEntityFields(
  entityType: VersionedEntityType,
  form: any,
  setField: (k: string, v: any) => void,
  relOptions: { diseases: any[]; genes: any[]; variants: any[]; phenotypes: any[]; publications: any[] },
  popStudyEntityOptions: any[]
) {
  if (entityType === "disease") {
    const tmPharm = form.treatment_pharmacological ?? (form.treatment_management?.pharmacological ?? "");
    const tmSurg = form.treatment_surgical ?? (form.treatment_management?.surgical ?? "");
    const tmSupp = form.treatment_supportive ?? (form.treatment_management?.supportive ?? "");
    const tmMon = form.treatment_monitoring ?? (form.treatment_management?.monitoring ?? "");
    return (
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <div><label className={LABEL_CLS}>Slug (lowercase-hyphen) *</label><input name="slug" className={INPUT_CLS} value={form.slug || ""} onChange={(e) => setField("slug", e.target.value)} required /></div>
        <div><label className={LABEL_CLS}>Disease Name *</label><input name="name" className={INPUT_CLS} value={form.name || ""} onChange={(e) => setField("name", e.target.value)} required /></div>
        <div>
          <label className={LABEL_CLS}>Disease Category</label>
          <select className={INPUT_CLS} value={form.disease_category || ""} onChange={(e) => setField("disease_category", e.target.value)}>
            <option value="">Select category...</option>
            {["Hemoglobinopathy","Lysosomal Storage Disorder","Neuromuscular Disease","Metabolic Disease","Cancer Predisposition","Immunodeficiency","Cardiovascular Genetic Disease","Rare Genetic Disease","Other"].map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        <div>
          <label className={LABEL_CLS}>Inheritance Mode</label>
          <select className={INPUT_CLS} value={form.inheritance_mode || ""} onChange={(e) => setField("inheritance_mode", e.target.value)}>
            <option value="">Select mode...</option>
            {["Autosomal recessive","Autosomal dominant","X-linked recessive","X-linked dominant","Mitochondrial","Polygenic","Unknown"].map((m) => <option key={m} value={m}>{m}</option>)}
          </select>
        </div>
        <div><label className={LABEL_CLS}>MedGen Concept ID</label><input name="concept_id" className={INPUT_CLS} value={form.concept_id || ""} onChange={(e) => setField("concept_id", e.target.value)} /></div>
        <div><label className={LABEL_CLS}>OMIM ID</label><input name="omim_id" className={INPUT_CLS} value={form.omim_id || ""} onChange={(e) => setField("omim_id", e.target.value)} /></div>
        <div><label className={LABEL_CLS}>MONDO ID</label><input name="mondo_id" className={INPUT_CLS} value={form.mondo_id || ""} onChange={(e) => setField("mondo_id", e.target.value)} /></div>
        <div><label className={LABEL_CLS}>ICD-10</label><input name="icd10" className={INPUT_CLS} value={form.icd10 || ""} onChange={(e) => setField("icd10", e.target.value)} /></div>
        <div className="md:col-span-2"><label className={LABEL_CLS}>Clinical Definition</label><textarea name="definition" rows={3} className={INPUT_CLS} value={form.definition || ""} onChange={(e) => setField("definition", e.target.value)} /></div>
        <RepeaterField
          label="Diagnostic Procedures"
          values={form.diagnostic_procedures || []}
          onChange={(arr) => setField("diagnostic_procedures", arr)}
          placeholder="e.g. HPLC, Hb electrophoresis"
        />
        <RepeaterField
          label="Clinical / Biochemical Findings"
          values={form.clinical_biochemical_findings || []}
          onChange={(arr) => setField("clinical_biochemical_findings", arr)}
          placeholder="e.g. Low MCV, Elevated HbA2"
        />
        <div className="md:col-span-2">
          <p className={SECTION_LABEL_CLS}>Treatment & Management</p>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div><label className={LABEL_CLS}>Pharmacological</label><input className={INPUT_CLS} value={tmPharm} onChange={(e) => setField("treatment_pharmacological", e.target.value)} placeholder="e.g. Hydroxyurea" /></div>
            <div><label className={LABEL_CLS}>Surgical</label><input className={INPUT_CLS} value={tmSurg} onChange={(e) => setField("treatment_surgical", e.target.value)} placeholder="e.g. Splenectomy" /></div>
            <div><label className={LABEL_CLS}>Supportive</label><input className={INPUT_CLS} value={tmSupp} onChange={(e) => setField("treatment_supportive", e.target.value)} placeholder="e.g. Blood transfusion" /></div>
            <div><label className={LABEL_CLS}>Monitoring</label><input className={INPUT_CLS} value={tmMon} onChange={(e) => setField("treatment_monitoring", e.target.value)} placeholder="e.g. Annual ferritin" /></div>
          </div>
        </div>
      </div>
    );
  }

  if (entityType === "gene") {
    return (
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <div><label className={LABEL_CLS}>HGNC Symbol *</label><input name="symbol" className={INPUT_CLS} value={form.symbol || ""} onChange={(e) => setField("symbol", e.target.value)} required /></div>
        <div><label className={LABEL_CLS}>Gene Name *</label><input name="name" className={INPUT_CLS} value={form.name || ""} onChange={(e) => setField("name", e.target.value)} required /></div>
        <div><label className={LABEL_CLS}>HGNC ID</label><input name="hgnc_id" className={INPUT_CLS} value={form.hgnc_id || ""} onChange={(e) => setField("hgnc_id", e.target.value)} /></div>
        <div><label className={LABEL_CLS}>Entrez Gene ID</label><input name="entrez_gene_id" className={INPUT_CLS} value={form.entrez_gene_id || ""} onChange={(e) => setField("entrez_gene_id", e.target.value)} /></div>
        <div><label className={LABEL_CLS}>Chromosome</label><input name="chromosome" className={INPUT_CLS} value={form.chromosome || ""} onChange={(e) => setField("chromosome", e.target.value)} /></div>
        <div><label className={LABEL_CLS}>Cytoband</label><input name="cytogenetic_location" className={INPUT_CLS} value={form.cytogenetic_location || ""} onChange={(e) => setField("cytogenetic_location", e.target.value)} /></div>
        <div><label className={LABEL_CLS}>Nucleotide Accession</label><input name="nucleotide_accession" className={INPUT_CLS} placeholder="e.g. NM_000518.5" value={form.nucleotide_accession || ""} onChange={(e) => setField("nucleotide_accession", e.target.value)} /></div>
        <div><label className={LABEL_CLS}>Protein Accession</label><input name="protein_accession" className={INPUT_CLS} placeholder="e.g. NP_000509.1" value={form.protein_accession || ""} onChange={(e) => setField("protein_accession", e.target.value)} /></div>
        <div className="md:col-span-2"><label className={LABEL_CLS}>Summary</label><textarea name="summary" rows={3} className={INPUT_CLS} value={form.summary || ""} onChange={(e) => setField("summary", e.target.value)} /></div>
      </div>
    );
  }

  if (entityType === "variant") {
    const isNovel = Boolean(form.is_novel);
    const noveltyMissing = isNovel && (!form.novelty_evidence || !form.novelty_evidence.trim());
    return (
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <div className="md:col-span-2"><label className={LABEL_CLS}>Preferred Name (HGVS) *</label><input name="preferred_name" className={INPUT_CLS} value={form.preferred_name || ""} onChange={(e) => setField("preferred_name", e.target.value)} required /></div>
        <div><label className={LABEL_CLS}>ClinVar VCV</label><input name="clinvar_vcv" className={INPUT_CLS} value={form.clinvar_vcv || ""} onChange={(e) => setField("clinvar_vcv", e.target.value)} /></div>
        <div><label className={LABEL_CLS}>dbSNP rsID</label><input name="dbsnp_id" className={INPUT_CLS} value={form.dbsnp_id || ""} onChange={(e) => setField("dbsnp_id", e.target.value)} /></div>
        <div><label className={LABEL_CLS}>Reference Assembly *</label><input name="assembly" className={INPUT_CLS} value={form.assembly || "GRCh38"} onChange={(e) => setField("assembly", e.target.value)} required /></div>
        <div><label className={LABEL_CLS}>Transcript Version</label><input name="transcript_version" className={INPUT_CLS} placeholder="e.g. NM_000518.5" value={form.transcript_version || ""} onChange={(e) => setField("transcript_version", e.target.value)} /></div>
        <div><label className={LABEL_CLS}>Nucleotide Accession</label><input name="nucleotide_accession" className={INPUT_CLS} placeholder="e.g. NM_000518.5" value={form.nucleotide_accession || ""} onChange={(e) => setField("nucleotide_accession", e.target.value)} /></div>
        <div><label className={LABEL_CLS}>Protein Accession</label><input name="protein_accession" className={INPUT_CLS} placeholder="e.g. NP_000509.1" value={form.protein_accession || ""} onChange={(e) => setField("protein_accession", e.target.value)} /></div>
        <div>
          <label className={LABEL_CLS}>Molecular Consequence</label>
          <select className={INPUT_CLS} value={form.molecular_consequence || ""} onChange={(e) => setField("molecular_consequence", e.target.value)}>
            <option value="">Select...</option>
            {["missense variant","nonsense variant","splice site variant","frameshift variant","synonymous variant","intron variant","5' UTR variant","3' UTR variant","structural variant","other"].map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        <div><label className={LABEL_CLS}>HGVS cDNA</label><input name="hgvs_cdna" className={INPUT_CLS} value={form.hgvs_cdna || ""} onChange={(e) => setField("hgvs_cdna", e.target.value)} /></div>
        <div><label className={LABEL_CLS}>HGVS Protein</label><input name="hgvs_protein" className={INPUT_CLS} value={form.hgvs_protein || ""} onChange={(e) => setField("hgvs_protein", e.target.value)} /></div>
        <div><label className={LABEL_CLS}>Chromosome</label><input name="chromosome" className={INPUT_CLS} value={form.chromosome || ""} onChange={(e) => setField("chromosome", e.target.value)} /></div>
        <div><label className={LABEL_CLS}>VCF Position</label><input name="position_vcf" type="number" className={INPUT_CLS} value={form.position_vcf || ""} onChange={(e) => setField("position_vcf", e.target.value)} /></div>
        <div><label className={LABEL_CLS}>Ref Allele</label><input name="ref_allele" className={INPUT_CLS} value={form.ref_allele || ""} onChange={(e) => setField("ref_allele", e.target.value)} /></div>
        <div><label className={LABEL_CLS}>Alt Allele</label><input name="alt_allele" className={INPUT_CLS} value={form.alt_allele || ""} onChange={(e) => setField("alt_allele", e.target.value)} /></div>
        <div><label className={LABEL_CLS}>Clinical Significance</label><input name="clinical_significance" className={INPUT_CLS} value={form.clinical_significance || ""} onChange={(e) => setField("clinical_significance", e.target.value)} /></div>
        <div><label className={LABEL_CLS}>Gold Stars (0–4)</label><input name="gold_stars" type="number" min={0} max={4} className={INPUT_CLS} value={form.gold_stars ?? 0} onChange={(e) => setField("gold_stars", e.target.value)} /></div>
        <div className="md:col-span-2">
          <p className={SECTION_LABEL_CLS}>Functional Evidence</p>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <div><label className={LABEL_CLS}>In Vitro</label><input className={INPUT_CLS} value={form.fe_in_vitro || ""} onChange={(e) => setField("fe_in_vitro", e.target.value)} placeholder="e.g. Protein stability assay" /></div>
            <div><label className={LABEL_CLS}>In Vivo</label><input className={INPUT_CLS} value={form.fe_in_vivo || ""} onChange={(e) => setField("fe_in_vivo", e.target.value)} placeholder="e.g. Mouse model data" /></div>
            <div><label className={LABEL_CLS}>In Silico</label><input className={INPUT_CLS} value={form.fe_in_silico || ""} onChange={(e) => setField("fe_in_silico", e.target.value)} placeholder="e.g. CADD 32.5, PolyPhen-2" /></div>
          </div>
        </div>
        <div className="md:col-span-2">
          <div className="flex items-center gap-3 mt-1">
            <input
              id="is_novel_check"
              type="checkbox"
              checked={Boolean(form.is_novel)}
              onChange={(e) => setField("is_novel", e.target.checked)}
              className="h-4 w-4 cursor-pointer"
            />
            <label htmlFor="is_novel_check" className="text-sm font-medium text-foreground cursor-pointer">
              This is a novel variant (not in public databases)
            </label>
          </div>
        </div>
        <div className="md:col-span-2">
          <label className={`${LABEL_CLS} ${noveltyMissing ? "text-red-600" : ""}`}>
            Novelty Evidence{isNovel ? " * (required when novel)" : ""}
            {noveltyMissing && <span className="ml-2 text-red-600 normal-case">Please describe the novelty evidence</span>}
          </label>
          <textarea
            rows={3}
            className={`${INPUT_CLS} ${noveltyMissing ? "border-red-400" : ""}`}
            value={form.novelty_evidence || ""}
            onChange={(e) => setField("novelty_evidence", e.target.value)}
            placeholder="e.g. Not found in ClinVar, gnomAD, or LOVD; first reported in Bangladeshi cohort."
            required={isNovel}
          />
        </div>
      </div>
    );
  }

  if (entityType === "phenotype") {
    return (
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <div><label className={LABEL_CLS}>HPO ID *</label><input name="hpo_id" className={INPUT_CLS} placeholder="HP:0001903" value={form.hpo_id || ""} onChange={(e) => setField("hpo_id", e.target.value)} required /></div>
        <div><label className={LABEL_CLS}>Phenotype Term *</label><input name="term" className={INPUT_CLS} value={form.term || ""} onChange={(e) => setField("term", e.target.value)} required /></div>
        <div className="md:col-span-2"><label className={LABEL_CLS}>Definition</label><textarea name="definition" rows={3} className={INPUT_CLS} value={form.definition || ""} onChange={(e) => setField("definition", e.target.value)} /></div>
      </div>
    );
  }

  if (entityType === "publication") {
    return (
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <div className="md:col-span-2">
          <p className="text-xs text-muted-foreground border border-blue/20 bg-blue/5 px-3 py-2 mb-1">
            At least one of PMID, DOI, or Citation Key is required.
          </p>
        </div>
        <div><label className={LABEL_CLS}>PMID</label><input name="pmid" className={INPUT_CLS} value={form.pmid || ""} onChange={(e) => setField("pmid", e.target.value)} /></div>
        <div><label className={LABEL_CLS}>DOI</label><input name="doi" className={INPUT_CLS} value={form.doi || ""} onChange={(e) => setField("doi", e.target.value)} /></div>
        <div><label className={LABEL_CLS}>Citation Key (local journals)</label><input name="citation_key" className={INPUT_CLS} placeholder="e.g. BD-JGS-2022-001" value={form.citation_key || ""} onChange={(e) => setField("citation_key", e.target.value)} /></div>
        <div><label className={LABEL_CLS}>Publication Year</label><input name="pub_year" type="number" className={INPUT_CLS} value={form.pub_year || ""} onChange={(e) => setField("pub_year", e.target.value)} /></div>
        <div className="md:col-span-2"><label className={LABEL_CLS}>Title *</label><input name="title" className={INPUT_CLS} value={form.title || ""} onChange={(e) => setField("title", e.target.value)} required /></div>
        <div><label className={LABEL_CLS}>Journal</label><input name="journal" className={INPUT_CLS} value={form.journal || ""} onChange={(e) => setField("journal", e.target.value)} /></div>
        <div><label className={LABEL_CLS}>Journal URL</label><input name="journal_url" type="url" className={INPUT_CLS} placeholder="https://..." value={form.journal_url || ""} onChange={(e) => setField("journal_url", e.target.value)} /></div>
        <div><label className={LABEL_CLS}>Publication Date</label><input name="pub_date" className={INPUT_CLS} placeholder="e.g. 2024-03-15" value={form.pub_date || ""} onChange={(e) => setField("pub_date", e.target.value)} /></div>
        <div className="md:col-span-2"><label className={LABEL_CLS}>Authors (comma-separated)</label><input name="authors_csv" className={INPUT_CLS} value={form.authors_csv || ""} onChange={(e) => setField("authors_csv", e.target.value)} /></div>
      </div>
    );
  }

  if (entityType === "population_study") {
    const entityLabelMap: Record<string, string> = {
      disease: "Disease",
      gene: "Gene",
      variant: "Variant",
    };
    const entityOptionLabel = (opt: any) => {
      if (form.entity_type === "disease") return `${opt.name || opt.slug || opt.id}`;
      if (form.entity_type === "gene") return `${opt.symbol || opt.id} — ${opt.name || ""}`;
      if (form.entity_type === "variant") return `${opt.clinvar_vcv || opt.preferred_name || opt.id}`;
      return opt.id;
    };
    return (
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <p className={`md:col-span-2 ${SECTION_LABEL_CLS}`}>Study Identity</p>
        <div>
          <label className={LABEL_CLS}>Study Code *</label>
          <input className={INPUT_CLS} placeholder="e.g. BD-THAL-DHAKA-2019" value={form.study_code || ""} onChange={(e) => setField("study_code", e.target.value)} required />
        </div>
        <div className="md:col-span-2">
          <label className={LABEL_CLS}>Title *</label>
          <textarea rows={2} className={INPUT_CLS} value={form.title || ""} onChange={(e) => setField("title", e.target.value)} required />
        </div>

        <p className={`md:col-span-2 ${SECTION_LABEL_CLS}`}>Linked Entity</p>
        <div>
          <label className={LABEL_CLS}>Entity Type *</label>
          <select className={INPUT_CLS} value={form.entity_type || "disease"} onChange={(e) => { setField("entity_type", e.target.value); setField("entity_id", ""); }} required>
            <option value="disease">Disease</option>
            <option value="gene">Gene</option>
            <option value="variant">Variant</option>
          </select>
        </div>
        <div>
          <label className={LABEL_CLS}>{entityLabelMap[form.entity_type] || "Entity"} *</label>
          <select className={INPUT_CLS} value={form.entity_id || ""} onChange={(e) => setField("entity_id", e.target.value)} required>
            <option value="">Select {entityLabelMap[form.entity_type] || "entity"}...</option>
            {popStudyEntityOptions.map((opt) => (
              <option key={opt.id} value={opt.id}>{entityOptionLabel(opt)}</option>
            ))}
          </select>
        </div>
        <div>
          <label className={LABEL_CLS}>Publication (optional)</label>
          <select className={INPUT_CLS} value={form.publication_id || ""} onChange={(e) => setField("publication_id", e.target.value)}>
            <option value="">None</option>
            {relOptions.publications.map((pub) => (
              <option key={pub.id} value={pub.id}>{pub.title ? pub.title.slice(0, 60) : pub.pmid || pub.id}</option>
            ))}
          </select>
        </div>

        <p className={`md:col-span-2 ${SECTION_LABEL_CLS}`}>Geographical Scope</p>
        <div>
          <label className={LABEL_CLS}>Country</label>
          <input className={INPUT_CLS} value={form.country || "Bangladesh"} onChange={(e) => setField("country", e.target.value)} />
        </div>
        <div>
          <label className={LABEL_CLS}>Division</label>
          <input className={INPUT_CLS} placeholder="e.g. Dhaka, Chittagong, Sylhet..." value={form.division || ""} onChange={(e) => setField("division", e.target.value)} />
        </div>
        <div>
          <label className={LABEL_CLS}>District</label>
          <input className={INPUT_CLS} value={form.district || ""} onChange={(e) => setField("district", e.target.value)} />
        </div>
        <div>
          <label className={LABEL_CLS}>Observation Scope *</label>
          <select className={INPUT_CLS} value={form.observation_scope || "study_location"} onChange={(e) => setField("observation_scope", e.target.value)} required>
            <option value="study_location">Study Location (this study's sample location)</option>
            <option value="regional_cohort">Regional Population Cohort</option>
            <option value="national_screening">National Screening Programme</option>
          </select>
        </div>
        <div>
          <label className={LABEL_CLS}>Population Group</label>
          <input className={INPUT_CLS} placeholder="e.g. Consanguineous families, Neonates" value={form.population_group || ""} onChange={(e) => setField("population_group", e.target.value)} />
        </div>

        <p className={`md:col-span-2 ${SECTION_LABEL_CLS}`}>Cohort & Statistics</p>
        <div>
          <label className={LABEL_CLS}>Cohort Size *</label>
          <input type="number" min={1} className={INPUT_CLS} value={form.cohort_size || ""} onChange={(e) => setField("cohort_size", e.target.value)} required />
        </div>
        <div>
          <label className={LABEL_CLS}>Affected Count <span className="normal-case font-normal">(must not exceed cohort size)</span></label>
          <input type="number" min={0} className={INPUT_CLS} value={form.affected_count || ""} onChange={(e) => setField("affected_count", e.target.value)} />
        </div>
        <div>
          <label className={LABEL_CLS}>Carrier Count <span className="normal-case font-normal">(must not exceed cohort size)</span></label>
          <input type="number" min={0} className={INPUT_CLS} value={form.carrier_count || ""} onChange={(e) => setField("carrier_count", e.target.value)} />
        </div>
        <div>
          <label className={LABEL_CLS}>Carrier Frequency <span className="normal-case font-normal">(0–1, e.g. 0.025 = 2.5%)</span></label>
          <input type="number" min={0} max={1} step="0.000001" className={INPUT_CLS} value={form.carrier_frequency ?? ""} onChange={(e) => setField("carrier_frequency", e.target.value)} />
        </div>
        <div>
          <label className={LABEL_CLS}>Allele Frequency <span className="normal-case font-normal">(0–1)</span></label>
          <input type="number" min={0} max={1} step="0.000001" className={INPUT_CLS} value={form.allele_frequency ?? ""} onChange={(e) => setField("allele_frequency", e.target.value)} />
        </div>
        <div>
          <label className={LABEL_CLS}>Prevalence per 100,000</label>
          <input type="number" min={0} step="0.01" className={INPUT_CLS} value={form.prevalence_per_100k ?? ""} onChange={(e) => setField("prevalence_per_100k", e.target.value)} />
        </div>
        <div className="md:col-span-2">
          <label className={LABEL_CLS}>Uncertainty Note</label>
          <textarea rows={2} className={INPUT_CLS} placeholder="Describe limitations, confidence intervals, or scope restrictions" value={form.uncertainty_note || ""} onChange={(e) => setField("uncertainty_note", e.target.value)} />
        </div>

        <p className={`md:col-span-2 ${SECTION_LABEL_CLS}`}>Methodology</p>
        <div className="md:col-span-2">
          <label className={LABEL_CLS}>Study Methodology *</label>
          <textarea rows={3} className={INPUT_CLS} value={form.study_methodology || ""} onChange={(e) => setField("study_methodology", e.target.value)} required />
        </div>
        <div>
          <label className={LABEL_CLS}>Study Period</label>
          <input className={INPUT_CLS} placeholder="e.g. 2015–2019" value={form.study_period || ""} onChange={(e) => setField("study_period", e.target.value)} />
        </div>
      </div>
    );
  }

  // Relationship forms
  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
      {(entityType === "disease_gene" || entityType === "variant_disease" || entityType === "disease_phenotype") && (
        <div>
          <label className={LABEL_CLS}>Disease *</label>
          <select name="disease_id" className={INPUT_CLS} value={form.disease_id || ""} onChange={(e) => setField("disease_id", e.target.value)} required>
            <option value="">Select disease...</option>
            {relOptions.diseases.map((d) => <option key={d.id} value={d.id}>{d.name} ({d.slug})</option>)}
          </select>
        </div>
      )}
      {(entityType === "disease_gene" || entityType === "variant_gene") && (
        <div>
          <label className={LABEL_CLS}>Gene *</label>
          <select name="gene_id" className={INPUT_CLS} value={form.gene_id || ""} onChange={(e) => setField("gene_id", e.target.value)} required>
            <option value="">Select gene...</option>
            {relOptions.genes.map((g) => <option key={g.id} value={g.id}>{g.symbol} — {g.name}</option>)}
          </select>
        </div>
      )}
      {(entityType === "variant_gene" || entityType === "variant_disease") && (
        <div>
          <label className={LABEL_CLS}>Variant *</label>
          <select name="variant_id" className={INPUT_CLS} value={form.variant_id || ""} onChange={(e) => setField("variant_id", e.target.value)} required>
            <option value="">Select variant...</option>
            {relOptions.variants.map((v) => <option key={v.id} value={v.id}>{v.clinvar_vcv || v.id} — {v.preferred_name}</option>)}
          </select>
        </div>
      )}
      {entityType === "disease_phenotype" && (
        <div>
          <label className={LABEL_CLS}>Phenotype (HPO) *</label>
          <select name="phenotype_id" className={INPUT_CLS} value={form.phenotype_id || ""} onChange={(e) => setField("phenotype_id", e.target.value)} required>
            <option value="">Select phenotype...</option>
            {relOptions.phenotypes.map((p) => <option key={p.id} value={p.id}>{p.hpo_id} — {p.term}</option>)}
          </select>
        </div>
      )}
      {entityType === "disease_gene" && (
        <>
          <div><label className={LABEL_CLS}>Relationship Type</label><input className={INPUT_CLS} value={form.relationship_type || "causative"} onChange={(e) => setField("relationship_type", e.target.value)} /></div>
          <div><label className={LABEL_CLS}>Evidence Level</label><input className={INPUT_CLS} value={form.evidence_level || "Definitive"} onChange={(e) => setField("evidence_level", e.target.value)} /></div>
        </>
      )}
      {entityType === "variant_disease" && (
        <div><label className={LABEL_CLS}>Clinical Significance *</label><input className={INPUT_CLS} value={form.clinical_significance || "Pathogenic"} onChange={(e) => setField("clinical_significance", e.target.value)} required /></div>
      )}
      {entityType === "disease_phenotype" && (
        <div><label className={LABEL_CLS}>Frequency</label><input className={INPUT_CLS} placeholder="e.g. Frequent (79-30%)" value={form.frequency || ""} onChange={(e) => setField("frequency", e.target.value)} /></div>
      )}
    </div>
  );
}
