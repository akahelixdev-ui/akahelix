import crypto from "crypto";
import { neon, Pool } from "@neondatabase/serverless";
import { z } from "zod";
import type { AuthenticatedUser, GenomicsRole } from "./auth.server";

export type VersionedEntityType =
  | "disease"
  | "gene"
  | "variant"
  | "phenotype"
  | "publication"
  | "population_study"
  | "disease_gene"
  | "variant_gene"
  | "variant_disease"
  | "disease_phenotype";

export type RevisionState =
  | "draft"
  | "in_review"
  | "approved"
  | "published"
  | "rejected"
  | "archived";

export class VersioningError extends Error {
  status: number;
  code: string;
  details?: unknown;
  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = "VersioningError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const ProvenanceSchema = z
  .object({
    source_id: z.string().min(1).max(64).default("akahelix_curation"),
    source_url: z.string().url().optional().nullable(),
    version_tag: z.string().max(128).optional().nullable(),
    retrieval_date: z.string().optional().nullable(),
    assembly: z.string().max(32).optional().nullable(),
    transcript_version: z.string().max(64).optional().nullable(),
    external_ids: z.record(z.string(), z.string()).optional().default({}),
    references: z
      .array(
        z.object({
          pmid: z.string().min(1).max(32).optional(),
          doi: z.string().max(128).optional(),
          note: z.string().max(500).optional(),
        })
      )
      .optional()
      .default([]),
  })
  .default({ source_id: "akahelix_curation", external_ids: {}, references: [] });

export const DiseasePayloadSchema = z.object({
  slug: z.string().min(2).max(255).regex(/^[a-z0-9-]+$/),
  name: z.string().min(2).max(255),
  concept_id: z.string().max(64).optional().nullable(),
  omim_id: z.string().max(32).optional().nullable(),
  orpha_code: z.string().max(32).optional().nullable(),
  mondo_id: z.string().max(32).optional().nullable(),
  icd10: z.string().max(32).optional().nullable(),
  inheritance_mode: z.string().max(128).optional().nullable(),
  definition: z.string().optional().nullable(),
  curated_summary: z.string().optional().nullable(),
  clinical_synopsis: z.record(z.string(), z.unknown()).optional().default({}),
  disease_category: z.string().max(64).optional().nullable(),
  diagnostic_procedures: z.array(z.string()).optional().default([]),
  clinical_biochemical_findings: z.array(z.string()).optional().default([]),
  treatment_management: z.record(z.string(), z.unknown()).optional().default({}),
});

export const GenePayloadSchema = z.object({
  symbol: z.string().min(1).max(64),
  name: z.string().min(2).max(255),
  entrez_gene_id: z.string().max(32).optional().nullable(),
  hgnc_id: z.string().max(32).optional().nullable(),
  ensembl_gene_id: z.string().max(64).optional().nullable(),
  omim_id: z.string().max(32).optional().nullable(),
  chromosome: z.string().max(16).optional().nullable(),
  cytogenetic_location: z.string().max(64).optional().nullable(),
  cytoband: z.string().max(64).optional().nullable(),
  nucleotide_accession: z.string().max(64).optional().nullable(),
  protein_accession: z.string().max(64).optional().nullable(),
  genomic_coordinates: z.record(z.string(), z.unknown()).optional().default({}),
  gene_type: z.string().max(64).default("protein-coding"),
  summary: z.string().optional().nullable(),
  curated_notes: z.string().optional().nullable(),
});

export const ConflictingAssertionSchema = z.object({
  scv_accession: z.string().max(64).optional().nullable(),
  rcv_accession: z.string().max(64).optional().nullable(),
  submitter_name: z.string().min(1).max(255),
  clinical_significance: z.string().min(1).max(64),
  disease_name: z.string().max(255).optional().nullable(),
  assertion_criteria: z.string().optional().nullable(),
  review_status: z.string().max(128).optional().nullable(),
});

export const VariantPayloadSchema = z.object({
  clinvar_vcv: z.string().max(64).optional().nullable(),
  preferred_name: z.string().min(2).max(255),
  hgvs_cdna: z.string().optional().nullable(),
  hgvs_protein: z.string().optional().nullable(),
  hgvs_genomic: z.string().optional().nullable(),
  dbsnp_id: z.string().max(32).optional().nullable(),
  variant_type: z.string().max(64).default("single nucleotide variant"),
  molecular_consequence: z.string().max(128).optional().nullable(),
  assembly: z.string().max(16).default("GRCh38"),
  transcript_version: z.string().max(64).optional().nullable(),
  nucleotide_accession: z.string().max(64).optional().nullable(),
  protein_accession: z.string().max(64).optional().nullable(),
  chromosome: z.string().max(16).optional().nullable(),
  position_vcf: z.number().int().positive().optional().nullable(),
  ref_allele: z.string().optional().nullable(),
  alt_allele: z.string().optional().nullable(),
  clinical_significance: z.string().max(64).optional().nullable(),
  review_status_clinvar: z.string().max(128).optional().nullable(),
  gold_stars: z.number().int().min(0).max(4).optional().default(0),
  functional_evidence: z
    .object({
      in_vitro: z.string().optional().nullable(),
      in_vivo: z.string().optional().nullable(),
      in_silico: z.string().optional().nullable(),
    })
    .optional()
    .default({}),
  is_novel: z.boolean().optional().default(false),
  novelty_evidence: z.string().optional().nullable(),
  conflicting_assertions: z.array(ConflictingAssertionSchema).optional().default([]),
}).refine((d) => !d.is_novel || Boolean(d.novelty_evidence && d.novelty_evidence.trim().length >= 5), {
  message: "novelty_evidence is required when is_novel is true.",
});

export const PhenotypePayloadSchema = z.object({
  hpo_id: z.string().min(3).max(32),
  term: z.string().min(2).max(255),
  definition: z.string().optional().nullable(),
});

export const PublicationPayloadSchema = z
  .object({
    pmid: z.string().min(1).max(32).optional().nullable(),
    pmcid: z.string().max(32).optional().nullable(),
    doi: z.string().max(128).optional().nullable(),
    citation_key: z.string().max(128).optional().nullable(),
    journal_url: z.string().url().optional().nullable(),
    title: z.string().min(3),
    authors: z.array(z.string()).optional().default([]),
    journal: z.string().max(255).optional().nullable(),
    pub_year: z.number().int().min(1800).max(2100).optional().nullable(),
    pub_date: z.string().max(64).optional().nullable(),
    abstract: z.string().optional().nullable(),
  })
  .refine((p) => Boolean(p.pmid || p.doi || p.citation_key), {
    message: "At least one of pmid, doi, or citation_key is required.",
  });

export const PopulationStudyPayloadSchema = z
  .object({
    study_code: z.string().min(2).max(128),
    title: z.string().min(3),
    entity_type: z.enum(["disease", "gene", "variant"]),
    entity_id: z.string().uuid(),
    publication_id: z.string().uuid().optional().nullable(),
    country: z.string().min(2).max(100).default("Bangladesh"),
    division: z.string().max(100).optional().nullable(),
    district: z.string().max(100).optional().nullable(),
    observation_scope: z
      .enum(["study_location", "regional_cohort", "national_screening"])
      .default("study_location"),
    population_group: z.string().max(128).optional().nullable(),
    cohort_size: z.number().int().positive(),
    affected_count: z.number().int().min(0).optional().nullable(),
    carrier_count: z.number().int().min(0).optional().nullable(),
    carrier_frequency: z.number().min(0).max(1).optional().nullable(),
    allele_frequency: z.number().min(0).max(1).optional().nullable(),
    prevalence_per_100k: z.number().min(0).optional().nullable(),
    uncertainty_note: z.string().optional().nullable(),
    study_methodology: z.string().min(3),
    study_period: z.string().max(64).optional().nullable(),
  })
  .refine((s) => s.affected_count === null || s.affected_count === undefined || s.affected_count <= s.cohort_size, {
    message: "affected_count cannot exceed cohort_size.",
  })
  .refine((s) => s.carrier_count === null || s.carrier_count === undefined || s.carrier_count <= s.cohort_size, {
    message: "carrier_count cannot exceed cohort_size.",
  });

export const DiseaseGenePayloadSchema = z.object({
  disease_id: z.string().uuid(),
  gene_id: z.string().uuid(),
  relationship_type: z.string().max(64).default("causative"),
  evidence_level: z.string().max(64).default("Definitive"),
  inheritance_pattern: z.string().max(128).optional().nullable(),
  source_id: z.string().max(64).optional().nullable(),
  curator_notes: z.string().optional().nullable(),
});

export const VariantGenePayloadSchema = z.object({
  variant_id: z.string().uuid(),
  gene_id: z.string().uuid(),
  relationship_type: z.string().max(64).default("located_in"),
  exon_number: z.number().int().optional().nullable(),
  intron_number: z.number().int().optional().nullable(),
  consequence: z.string().max(128).optional().nullable(),
});

export const VariantDiseasePayloadSchema = z.object({
  variant_id: z.string().uuid(),
  disease_id: z.string().uuid(),
  clinical_significance: z.string().min(1).max(64),
  review_status_clinvar: z.string().max(128).optional().nullable(),
  gold_stars: z.number().int().min(0).max(4).default(0),
});

export const DiseasePhenotypePayloadSchema = z.object({
  disease_id: z.string().uuid(),
  phenotype_id: z.string().uuid(),
  frequency: z.string().max(64).optional().nullable(),
});

const PAYLOAD_SCHEMAS: Record<VersionedEntityType, z.ZodTypeAny> = {
  disease: DiseasePayloadSchema,
  gene: GenePayloadSchema,
  variant: VariantPayloadSchema,
  phenotype: PhenotypePayloadSchema,
  publication: PublicationPayloadSchema,
  population_study: PopulationStudyPayloadSchema,
  disease_gene: DiseaseGenePayloadSchema,
  variant_gene: VariantGenePayloadSchema,
  variant_disease: VariantDiseasePayloadSchema,
  disease_phenotype: DiseasePhenotypePayloadSchema,
};

const ENTITY_TABLES: Record<VersionedEntityType, string> = {
  disease: "genomics.diseases",
  gene: "genomics.genes",
  variant: "genomics.variants",
  phenotype: "genomics.phenotypes",
  publication: "genomics.publications",
  population_study: "genomics.population_studies",
  disease_gene: "genomics.disease_gene_relationships",
  variant_gene: "genomics.variant_gene_relationships",
  variant_disease: "genomics.variant_disease_relationships",
  disease_phenotype: "genomics.disease_phenotype_relationships",
};

function getDbUrl(overrideUrl?: string): string {
  const url = overrideUrl || process.env["DATABASE_URL"];
  if (!url) throw new Error("DATABASE_URL is required");
  return url;
}

function getSql(overrideUrl?: string) {
  return neon(getDbUrl(overrideUrl));
}

function stableStringify(val: unknown): string {
  if (val === null || typeof val !== "object") return JSON.stringify(val);
  if (Array.isArray(val)) return "[" + val.map(stableStringify).join(",") + "]";
  const keys = Object.keys(val as Record<string, unknown>).sort();
  return (
    "{" +
    keys
      .map((k) => JSON.stringify(k) + ":" + stableStringify((val as Record<string, unknown>)[k]))
      .join(",") +
    "}"
  );
}

function computeContentHash(payload: unknown, provenance: unknown): string {
  return crypto
    .createHash("sha256")
    .update(stableStringify({ payload, provenance }))
    .digest("hex");
}

function assertRole(actor: AuthenticatedUser, allowed: GenomicsRole[], actionLabel: string): void {
  const role = (actor.role || "").toLowerCase() as GenomicsRole;
  if (!allowed.includes(role)) {
    throw new VersioningError(
      403,
      "FORBIDDEN",
      `Role '${actor.role || "none"}' is not permitted to ${actionLabel}. Required: ${allowed.join(" or ")}.`
    );
  }
}

export function validateEntityPayload(entityType: VersionedEntityType, data: unknown) {
  const schema = PAYLOAD_SCHEMAS[entityType];
  if (!schema) {
    throw new VersioningError(400, "INVALID_ENTITY_TYPE", `Unsupported entityType: ${entityType}`);
  }
  const parsed = schema.safeParse(data);
  if (!parsed.success) {
    throw new VersioningError(400, "VALIDATION_ERROR", "Payload failed schema validation.", parsed.error.flatten());
  }
  return parsed.data as any;
}

async function detectDuplicates(
  sql: ReturnType<typeof getSql>,
  entityType: VersionedEntityType,
  payload: any,
  excludeId?: string
): Promise<void> {
  let dupes: any[] = [];
  if (entityType === "disease") {
    dupes = await sql`
      SELECT id, slug, concept_id FROM genomics.diseases
      WHERE (slug = ${payload.slug} OR (${payload.concept_id || null}::text IS NOT NULL AND concept_id = ${payload.concept_id || null}))
        ${excludeId ? sql`AND id != ${excludeId}::uuid` : sql``}
      LIMIT 1
    `;
  } else if (entityType === "gene") {
    dupes = await sql`
      SELECT id, symbol, entrez_gene_id FROM genomics.genes
      WHERE (symbol = ${payload.symbol} OR (${payload.entrez_gene_id || null}::text IS NOT NULL AND entrez_gene_id = ${payload.entrez_gene_id || null}))
        ${excludeId ? sql`AND id != ${excludeId}::uuid` : sql``}
      LIMIT 1
    `;
  } else if (entityType === "variant") {
    dupes = await sql`
      SELECT id, clinvar_vcv FROM genomics.variants
      WHERE (
        (${payload.clinvar_vcv || null}::text IS NOT NULL AND clinvar_vcv = ${payload.clinvar_vcv || null})
        OR (
          ${payload.chromosome || null}::text IS NOT NULL
          AND ${payload.position_vcf || null}::bigint IS NOT NULL
          AND ${payload.ref_allele || null}::text IS NOT NULL
          AND ${payload.alt_allele || null}::text IS NOT NULL
          AND assembly = ${payload.assembly || "GRCh38"}
          AND chromosome = ${payload.chromosome || null}
          AND position_vcf = ${payload.position_vcf || null}
          AND ref_allele = ${payload.ref_allele || null}
          AND alt_allele = ${payload.alt_allele || null}
        )
      )
      ${excludeId ? sql`AND id != ${excludeId}::uuid` : sql``}
      LIMIT 1
    `;
  } else if (entityType === "phenotype") {
    dupes = await sql`
      SELECT id, hpo_id FROM genomics.phenotypes
      WHERE hpo_id = ${payload.hpo_id}
        ${excludeId ? sql`AND id != ${excludeId}::uuid` : sql``}
      LIMIT 1
    `;
  } else if (entityType === "publication") {
    dupes = await sql`
      SELECT id, pmid, doi, citation_key FROM genomics.publications
      WHERE (
        (${payload.pmid || null}::text IS NOT NULL AND pmid = ${payload.pmid || null})
        OR (${payload.doi || null}::text IS NOT NULL AND doi = ${payload.doi || null})
        OR (${payload.citation_key || null}::text IS NOT NULL AND citation_key = ${payload.citation_key || null})
      )
      ${excludeId ? sql`AND id != ${excludeId}::uuid` : sql``}
      LIMIT 1
    `;
  } else if (entityType === "population_study") {
    dupes = await sql`
      SELECT id, study_code FROM genomics.population_studies
      WHERE study_code = ${payload.study_code}
        ${excludeId ? sql`AND id != ${excludeId}::uuid` : sql``}
      LIMIT 1
    `;
  } else if (entityType === "disease_gene") {
    dupes = await sql`
      SELECT id FROM genomics.disease_gene_relationships
      WHERE disease_id = ${payload.disease_id}::uuid
        AND gene_id = ${payload.gene_id}::uuid
        AND relationship_type = ${payload.relationship_type || "causative"}
        ${excludeId ? sql`AND id != ${excludeId}::uuid` : sql``}
      LIMIT 1
    `;
  } else if (entityType === "variant_gene") {
    dupes = await sql`
      SELECT id FROM genomics.variant_gene_relationships
      WHERE variant_id = ${payload.variant_id}::uuid
        AND gene_id = ${payload.gene_id}::uuid
        ${excludeId ? sql`AND id != ${excludeId}::uuid` : sql``}
      LIMIT 1
    `;
  } else if (entityType === "variant_disease") {
    dupes = await sql`
      SELECT id FROM genomics.variant_disease_relationships
      WHERE variant_id = ${payload.variant_id}::uuid
        AND disease_id = ${payload.disease_id}::uuid
        ${excludeId ? sql`AND id != ${excludeId}::uuid` : sql``}
      LIMIT 1
    `;
  } else if (entityType === "disease_phenotype") {
    dupes = await sql`
      SELECT id FROM genomics.disease_phenotype_relationships
      WHERE disease_id = ${payload.disease_id}::uuid
        AND phenotype_id = ${payload.phenotype_id}::uuid
        ${excludeId ? sql`AND id != ${excludeId}::uuid` : sql``}
      LIMIT 1
    `;
  }

  if (dupes.length > 0) {
    throw new VersioningError(
      409,
      "DUPLICATE_RECORD",
      `Duplicate ${entityType} record detected.`,
      dupes[0]
    );
  }
}

async function insertDraftEntityRow(
  client: { query: (text: string, params?: any[]) => Promise<{ rows: any[] }> },
  entityType: VersionedEntityType,
  payload: any
): Promise<string> {
  if (entityType === "disease") {
    const r = await client.query(
      `INSERT INTO genomics.diseases
       (slug, name, concept_id, omim_id, orpha_code, mondo_id, icd10, inheritance_mode, definition, curated_summary, clinical_synopsis, disease_category, diagnostic_procedures, clinical_biochemical_findings, treatment_management, review_status, is_published, is_quarantined, version_lock)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,'draft',false,false,1)
       RETURNING id`,
      [
        payload.slug,
        payload.name,
        payload.concept_id ?? null,
        payload.omim_id ?? null,
        payload.orpha_code ?? null,
        payload.mondo_id ?? null,
        payload.icd10 ?? null,
        payload.inheritance_mode ?? null,
        payload.definition ?? null,
        payload.curated_summary ?? null,
        JSON.stringify(payload.clinical_synopsis || {}),
        payload.disease_category ?? null,
        JSON.stringify(payload.diagnostic_procedures || []),
        JSON.stringify(payload.clinical_biochemical_findings || []),
        JSON.stringify(payload.treatment_management || {}),
      ]
    );
    return r.rows[0].id;
  }
  if (entityType === "gene") {
    const r = await client.query(
      `INSERT INTO genomics.genes
       (symbol, name, entrez_gene_id, hgnc_id, ensembl_gene_id, omim_id, chromosome, cytogenetic_location, cytoband, nucleotide_accession, protein_accession, genomic_coordinates, gene_type, summary, curated_notes, review_status, is_published, is_quarantined, version_lock)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,'draft',false,false,1)
       RETURNING id`,
      [
        payload.symbol,
        payload.name,
        payload.entrez_gene_id ?? null,
        payload.hgnc_id ?? null,
        payload.ensembl_gene_id ?? null,
        payload.omim_id ?? null,
        payload.chromosome ?? null,
        payload.cytogenetic_location ?? null,
        payload.cytoband ?? payload.cytogenetic_location ?? null,
        payload.nucleotide_accession ?? null,
        payload.protein_accession ?? null,
        JSON.stringify(payload.genomic_coordinates || {}),
        payload.gene_type || "protein-coding",
        payload.summary ?? null,
        payload.curated_notes ?? null,
      ]
    );
    return r.rows[0].id;
  }
  if (entityType === "variant") {
    const r = await client.query(
      `INSERT INTO genomics.variants
       (clinvar_vcv, preferred_name, hgvs_cdna, hgvs_protein, hgvs_genomic, dbsnp_id, variant_type, molecular_consequence, assembly, transcript_version, nucleotide_accession, protein_accession, chromosome, position_vcf, ref_allele, alt_allele, clinical_significance, review_status_clinvar, gold_stars, functional_evidence, is_novel, novelty_evidence, review_status, is_published, is_quarantined, version_lock)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,'draft',false,false,1)
       RETURNING id`,
      [
        payload.clinvar_vcv ?? null,
        payload.preferred_name,
        payload.hgvs_cdna ?? null,
        payload.hgvs_protein ?? null,
        payload.hgvs_genomic ?? null,
        payload.dbsnp_id ?? null,
        payload.variant_type || "single nucleotide variant",
        payload.molecular_consequence ?? null,
        payload.assembly || "GRCh38",
        payload.transcript_version ?? null,
        payload.nucleotide_accession ?? null,
        payload.protein_accession ?? null,
        payload.chromosome ?? null,
        payload.position_vcf ?? null,
        payload.ref_allele ?? null,
        payload.alt_allele ?? null,
        payload.clinical_significance ?? null,
        payload.review_status_clinvar ?? null,
        payload.gold_stars ?? 0,
        JSON.stringify(payload.functional_evidence || {}),
        Boolean(payload.is_novel),
        payload.novelty_evidence ?? null,
      ]
    );
    return r.rows[0].id;
  }
  if (entityType === "phenotype") {
    const r = await client.query(
      `INSERT INTO genomics.phenotypes (hpo_id, term, definition, review_status, is_published, is_quarantined, version_lock)
       VALUES ($1,$2,$3,'draft',false,false,1) RETURNING id`,
      [payload.hpo_id, payload.term, payload.definition ?? null]
    );
    return r.rows[0].id;
  }
  if (entityType === "publication") {
    const r = await client.query(
      `INSERT INTO genomics.publications (pmid, pmcid, doi, citation_key, journal_url, title, authors, journal, pub_year, pub_date, abstract, review_status, is_published, is_quarantined, version_lock)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'draft',false,false,1) RETURNING id`,
      [
        payload.pmid ?? null,
        payload.pmcid ?? null,
        payload.doi ?? null,
        payload.citation_key ?? null,
        payload.journal_url ?? null,
        payload.title,
        JSON.stringify(payload.authors || []),
        payload.journal ?? null,
        payload.pub_year ?? null,
        payload.pub_date ?? null,
        payload.abstract ?? null,
      ]
    );
    return r.rows[0].id;
  }
  if (entityType === "population_study") {
    const r = await client.query(
      `INSERT INTO genomics.population_studies
       (study_code, title, entity_type, entity_id, publication_id, country, division, district, observation_scope, population_group, cohort_size, affected_count, carrier_count, carrier_frequency, allele_frequency, prevalence_per_100k, uncertainty_note, study_methodology, study_period, review_status, is_published, is_quarantined, version_lock)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,'draft',false,false,1) RETURNING id`,
      [
        payload.study_code,
        payload.title,
        payload.entity_type,
        payload.entity_id,
        payload.publication_id ?? null,
        payload.country || "Bangladesh",
        payload.division ?? null,
        payload.district ?? null,
        payload.observation_scope || "study_location",
        payload.population_group ?? null,
        payload.cohort_size,
        payload.affected_count ?? null,
        payload.carrier_count ?? null,
        payload.carrier_frequency ?? null,
        payload.allele_frequency ?? null,
        payload.prevalence_per_100k ?? null,
        payload.uncertainty_note ?? null,
        payload.study_methodology,
        payload.study_period ?? null,
      ]
    );
    return r.rows[0].id;
  }
  if (entityType === "disease_gene") {
    const r = await client.query(
      `INSERT INTO genomics.disease_gene_relationships (disease_id, gene_id, relationship_type, evidence_level, inheritance_pattern, source_id, curator_notes, review_status, is_published, is_quarantined, version_lock)
       VALUES ($1,$2,$3,$4,$5,$6,$7,'draft',false,false,1) RETURNING id`,
      [
        payload.disease_id,
        payload.gene_id,
        payload.relationship_type || "causative",
        payload.evidence_level || "Definitive",
        payload.inheritance_pattern ?? null,
        payload.source_id ?? null,
        payload.curator_notes ?? null,
      ]
    );
    return r.rows[0].id;
  }
  if (entityType === "variant_gene") {
    const r = await client.query(
      `INSERT INTO genomics.variant_gene_relationships (variant_id, gene_id, relationship_type, exon_number, intron_number, consequence, review_status, is_published, is_quarantined, version_lock)
       VALUES ($1,$2,$3,$4,$5,$6,'draft',false,false,1) RETURNING id`,
      [
        payload.variant_id,
        payload.gene_id,
        payload.relationship_type || "located_in",
        payload.exon_number ?? null,
        payload.intron_number ?? null,
        payload.consequence ?? null,
      ]
    );
    return r.rows[0].id;
  }
  if (entityType === "variant_disease") {
    const r = await client.query(
      `INSERT INTO genomics.variant_disease_relationships (variant_id, disease_id, clinical_significance, review_status_clinvar, gold_stars, review_status, is_published, is_quarantined, version_lock)
       VALUES ($1,$2,$3,$4,$5,'draft',false,false,1) RETURNING id`,
      [
        payload.variant_id,
        payload.disease_id,
        payload.clinical_significance,
        payload.review_status_clinvar ?? null,
        payload.gold_stars ?? 0,
      ]
    );
    return r.rows[0].id;
  }
  // disease_phenotype
  const r = await client.query(
    `INSERT INTO genomics.disease_phenotype_relationships (disease_id, phenotype_id, frequency, review_status, is_published, is_quarantined, version_lock)
     VALUES ($1,$2,$3,'draft',false,false,1) RETURNING id`,
    [payload.disease_id, payload.phenotype_id, payload.frequency ?? null]
  );
  return r.rows[0].id;
}

async function applyPublishedPayload(
  client: { query: (text: string, params?: any[]) => Promise<{ rows: any[] }> },
  entityType: VersionedEntityType,
  entityId: string,
  revisionId: string,
  payload: any
): Promise<void> {
  if (entityType === "disease") {
    await client.query(
      `UPDATE genomics.diseases
       SET slug=$1, name=$2, concept_id=$3, omim_id=$4, orpha_code=$5, mondo_id=$6, icd10=$7,
           inheritance_mode=$8, definition=$9, curated_summary=$10, clinical_synopsis=$11,
           diagnostic_procedures=$12, clinical_biochemical_findings=$13, treatment_management=$14,
           review_status='published', is_published=true, is_quarantined=false,
           published_revision_id=$15, version_lock=version_lock+1, updated_at=NOW()
       WHERE id=$16`,
      [
        payload.slug,
        payload.name,
        payload.concept_id ?? null,
        payload.omim_id ?? null,
        payload.orpha_code ?? null,
        payload.mondo_id ?? null,
        payload.icd10 ?? null,
        payload.inheritance_mode ?? null,
        payload.definition ?? null,
        payload.curated_summary ?? null,
        JSON.stringify(payload.clinical_synopsis || {}),
        JSON.stringify(payload.diagnostic_procedures || []),
        JSON.stringify(payload.clinical_biochemical_findings || []),
        JSON.stringify(payload.treatment_management || {}),
        revisionId,
        entityId,
      ]
    );
    return;
  }
  if (entityType === "gene") {
    await client.query(
      `UPDATE genomics.genes
       SET symbol=$1, name=$2, entrez_gene_id=$3, hgnc_id=$4, ensembl_gene_id=$5, omim_id=$6,
           chromosome=$7, cytogenetic_location=$8, cytoband=$9, genomic_coordinates=$10,
           gene_type=$11, summary=$12, curated_notes=$13,
           review_status='published', is_published=true, is_quarantined=false,
           published_revision_id=$14, version_lock=version_lock+1, updated_at=NOW()
       WHERE id=$15`,
      [
        payload.symbol,
        payload.name,
        payload.entrez_gene_id ?? null,
        payload.hgnc_id ?? null,
        payload.ensembl_gene_id ?? null,
        payload.omim_id ?? null,
        payload.chromosome ?? null,
        payload.cytogenetic_location ?? null,
        payload.cytoband ?? payload.cytogenetic_location ?? null,
        JSON.stringify(payload.genomic_coordinates || {}),
        payload.gene_type || "protein-coding",
        payload.summary ?? null,
        payload.curated_notes ?? null,
        revisionId,
        entityId,
      ]
    );
    return;
  }
  if (entityType === "variant") {
    await client.query(
      `UPDATE genomics.variants
       SET clinvar_vcv=$1, preferred_name=$2, hgvs_cdna=$3, hgvs_protein=$4, hgvs_genomic=$5,
           dbsnp_id=$6, variant_type=$7, molecular_consequence=$8, assembly=$9, transcript_version=$10,
           chromosome=$11, position_vcf=$12, ref_allele=$13, alt_allele=$14,
           clinical_significance=$15, review_status_clinvar=$16, gold_stars=$17,
           review_status='published', is_published=true, is_quarantined=false,
           published_revision_id=$18, version_lock=version_lock+1, updated_at=NOW()
       WHERE id=$19`,
      [
        payload.clinvar_vcv ?? null,
        payload.preferred_name,
        payload.hgvs_cdna ?? null,
        payload.hgvs_protein ?? null,
        payload.hgvs_genomic ?? null,
        payload.dbsnp_id ?? null,
        payload.variant_type || "single nucleotide variant",
        payload.molecular_consequence ?? null,
        payload.assembly || "GRCh38",
        payload.transcript_version ?? null,
        payload.chromosome ?? null,
        payload.position_vcf ?? null,
        payload.ref_allele ?? null,
        payload.alt_allele ?? null,
        payload.clinical_significance ?? null,
        payload.review_status_clinvar ?? null,
        payload.gold_stars ?? 0,
        revisionId,
        entityId,
      ]
    );
    // Preserve conflicting clinical assertions when provided
    if (Array.isArray(payload.conflicting_assertions)) {
      for (const assertion of payload.conflicting_assertions) {
        if (assertion.scv_accession) {
          await client.query(
            `INSERT INTO genomics.variant_clinical_assertions
             (variant_id, rcv_accession, scv_accession, submitter_name, clinical_significance, disease_name, assertion_criteria, review_status)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
             ON CONFLICT (variant_id, scv_accession) DO UPDATE SET
               clinical_significance = EXCLUDED.clinical_significance,
               submitter_name = EXCLUDED.submitter_name,
               review_status = EXCLUDED.review_status`,
            [
              entityId,
              assertion.rcv_accession ?? null,
              assertion.scv_accession,
              assertion.submitter_name,
              assertion.clinical_significance,
              assertion.disease_name ?? null,
              assertion.assertion_criteria ?? null,
              assertion.review_status ?? null,
            ]
          );
        }
      }
    }
    return;
  }
  if (entityType === "phenotype") {
    await client.query(
      `UPDATE genomics.phenotypes
       SET hpo_id=$1, term=$2, definition=$3,
           review_status='published', is_published=true, is_quarantined=false,
           published_revision_id=$4, version_lock=version_lock+1, updated_at=NOW()
       WHERE id=$5`,
      [payload.hpo_id, payload.term, payload.definition ?? null, revisionId, entityId]
    );
    return;
  }
  if (entityType === "publication") {
    await client.query(
      `UPDATE genomics.publications
       SET pmid=$1, pmcid=$2, doi=$3, title=$4, authors=$5, journal=$6, pub_year=$7, pub_date=$8, abstract=$9,
           review_status='published', is_published=true, is_quarantined=false,
           published_revision_id=$10, version_lock=version_lock+1, updated_at=NOW()
       WHERE id=$11`,
      [
        payload.pmid,
        payload.pmcid ?? null,
        payload.doi ?? null,
        payload.title,
        JSON.stringify(payload.authors || []),
        payload.journal ?? null,
        payload.pub_year ?? null,
        payload.pub_date ?? null,
        payload.abstract ?? null,
        revisionId,
        entityId,
      ]
    );
    return;
  }
  const table = ENTITY_TABLES[entityType];
  await client.query(
    `UPDATE ${table}
     SET review_status='published', is_published=true, is_quarantined=false,
         published_revision_id=$1, version_lock=version_lock+1, updated_at=NOW()
     WHERE id=$2`,
    [revisionId, entityId]
  );
}

export async function createDraftRecord(params: {
  entityType: VersionedEntityType;
  data: unknown;
  provenance?: unknown;
  changeSummary?: string | undefined;
  actor: AuthenticatedUser;
  databaseUrl?: string | undefined;
}) {
  assertRole(params.actor, ["curator", "director", "admin"], "create draft records");
  const payload = validateEntityPayload(params.entityType, params.data);
  const provenance = ProvenanceSchema.parse(params.provenance ?? {});
  const contentHash = computeContentHash(payload, provenance);
  const sql = getSql(params.databaseUrl);

  await detectDuplicates(sql, params.entityType, payload);

  const pool = new Pool({ connectionString: getDbUrl(params.databaseUrl) });
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const entityId = await insertDraftEntityRow(client, params.entityType, payload);
    const revRes = await client.query(
      `INSERT INTO genomics.record_revisions
       (entity_type, entity_id, revision_number, state, payload, provenance, change_summary, author_id, author_email, author_role, content_hash)
       VALUES ($1,$2,1,'draft',$3,$4,$5,$6,$7,$8,$9)
       RETURNING *`,
      [
        params.entityType,
        entityId,
        JSON.stringify(payload),
        JSON.stringify(provenance),
        params.changeSummary || "Initial draft revision",
        params.actor.id,
        params.actor.email,
        params.actor.role,
        contentHash,
      ]
    );
    const revision = revRes.rows[0];
    const table = ENTITY_TABLES[params.entityType];
    await client.query(
      `UPDATE ${table} SET current_draft_revision_id = $1 WHERE id = $2`,
      [revision.id, entityId]
    );
    await client.query(
      `INSERT INTO genomics.audit_logs (actor_email, action, entity_type, entity_id, details)
       VALUES ($1, 'CREATE_DRAFT_REVISION', $2, $3, $4)`,
      [
        params.actor.email,
        params.entityType,
        entityId,
        JSON.stringify({ revisionId: revision.id, revisionNumber: 1, contentHash, provenance }),
      ]
    );
    await client.query("COMMIT");
    return { entityId, versionLock: 1, revision };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

export async function updateDraftRevision(params: {
  entityType: VersionedEntityType;
  entityId: string;
  expectedVersionLock: number;
  data: unknown;
  provenance?: unknown;
  changeSummary?: string | undefined;
  actor: AuthenticatedUser;
  databaseUrl?: string | undefined;
}) {
  assertRole(params.actor, ["curator", "director", "admin"], "edit draft revisions");
  const payload = validateEntityPayload(params.entityType, params.data);
  const provenance = ProvenanceSchema.parse(params.provenance ?? {});
  const contentHash = computeContentHash(payload, provenance);
  const sql = getSql(params.databaseUrl);

  await detectDuplicates(sql, params.entityType, payload, params.entityId);

  const table = ENTITY_TABLES[params.entityType];
  const pool = new Pool({ connectionString: getDbUrl(params.databaseUrl) });
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const rowRes = await client.query(`SELECT id, version_lock FROM ${table} WHERE id = $1 FOR UPDATE`, [
      params.entityId,
    ]);
    if (rowRes.rows.length === 0) {
      throw new VersioningError(404, "NOT_FOUND", `${params.entityType} ${params.entityId} not found.`);
    }
    const currentLock = Number(rowRes.rows[0].version_lock);
    if (currentLock !== params.expectedVersionLock) {
      throw new VersioningError(
        409,
        "CONCURRENT_EDIT_CONFLICT",
        `Expected version_lock ${params.expectedVersionLock}, but current version_lock is ${currentLock}.`
      );
    }

    const maxRevRes = await client.query(
      `SELECT COALESCE(MAX(revision_number), 0)::int AS max_rev FROM genomics.record_revisions WHERE entity_type = $1 AND entity_id = $2`,
      [params.entityType, params.entityId]
    );
    const nextRev = Number(maxRevRes.rows[0].max_rev) + 1;

    const revRes = await client.query(
      `INSERT INTO genomics.record_revisions
       (entity_type, entity_id, revision_number, state, payload, provenance, change_summary, author_id, author_email, author_role, content_hash)
       VALUES ($1,$2,$3,'draft',$4,$5,$6,$7,$8,$9,$10)
       RETURNING *`,
      [
        params.entityType,
        params.entityId,
        nextRev,
        JSON.stringify(payload),
        JSON.stringify(provenance),
        params.changeSummary || `Draft revision #${nextRev}`,
        params.actor.id,
        params.actor.email,
        params.actor.role,
        contentHash,
      ]
    );
    const revision = revRes.rows[0];
    // Update ONLY draft pointer & version_lock; never mutate published columns on core row
    const updatedRow = await client.query(
      `UPDATE ${table} SET current_draft_revision_id = $1, version_lock = version_lock + 1, updated_at = NOW() WHERE id = $2 RETURNING version_lock`,
      [revision.id, params.entityId]
    );
    await client.query(
      `INSERT INTO genomics.audit_logs (actor_email, action, entity_type, entity_id, details)
       VALUES ($1, 'CREATE_DRAFT_REVISION', $2, $3, $4)`,
      [
        params.actor.email,
        params.entityType,
        params.entityId,
        JSON.stringify({ revisionId: revision.id, revisionNumber: nextRev, contentHash }),
      ]
    );
    await client.query("COMMIT");
    return { entityId: params.entityId, versionLock: Number(updatedRow.rows[0].version_lock), revision };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

export async function submitRevisionForReview(params: {
  revisionId: string;
  actor: AuthenticatedUser;
  databaseUrl?: string | undefined;
}) {
  assertRole(params.actor, ["curator", "director", "admin"], "submit revisions for review");
  const sql = getSql(params.databaseUrl);
  const [rev] = await sql`SELECT * FROM genomics.record_revisions WHERE id = ${params.revisionId}::uuid`;
  if (!rev) throw new VersioningError(404, "NOT_FOUND", "Revision not found.");
  if ((rev as any).state !== "draft") {
    throw new VersioningError(409, "INVALID_STATE_TRANSITION", `Only 'draft' revisions can be submitted for review (current: ${(rev as any).state}).`);
  }

  // Prevent submission of superseded/outdated revisions
  const [newerRev] = await sql`
    SELECT id, revision_number FROM genomics.record_revisions
    WHERE entity_type = ${(rev as any).entity_type}
      AND entity_id = ${(rev as any).entity_id}::uuid
      AND revision_number > ${(rev as any).revision_number}
    LIMIT 1
  `;
  if (newerRev) {
    throw new VersioningError(
      409,
      "SUPERSEDED_REVISION",
      `Cannot submit revision #${(rev as any).revision_number} for review because it has been superseded by revision #${(newerRev as any).revision_number}.`
    );
  }

  const [updated] = await sql`
    UPDATE genomics.record_revisions SET state = 'in_review' WHERE id = ${params.revisionId}::uuid RETURNING *
  `;
  await sql`
    INSERT INTO genomics.audit_logs (actor_email, action, entity_type, entity_id, details)
    VALUES (${params.actor.email}, 'SUBMIT_REVISION_FOR_REVIEW', ${(rev as any).entity_type}, ${(rev as any).entity_id}, ${JSON.stringify({ revisionId: params.revisionId })}::jsonb)
  `;
  return updated;
}

export async function reviewRevision(params: {
  revisionId: string;
  decision: "approved" | "rejected";
  notes: string;
  actor: AuthenticatedUser;
  databaseUrl?: string | undefined;
}) {
  assertRole(params.actor, ["director", "admin"], "review and approve revisions");
  if (!params.notes || params.notes.trim().length < 5) {
    throw new VersioningError(400, "VALIDATION_ERROR", "Review notes (at least 5 characters) are required.");
  }

  const sql = getSql(params.databaseUrl);
  const [rev] = await sql`SELECT * FROM genomics.record_revisions WHERE id = ${params.revisionId}::uuid`;
  if (!rev) throw new VersioningError(404, "NOT_FOUND", "Revision not found.");
  if ((rev as any).state !== "in_review") {
    throw new VersioningError(409, "INVALID_STATE_TRANSITION", `Only 'in_review' revisions can be reviewed (current: ${(rev as any).state}).`);
  }

  // Prevent reviewing superseded/outdated revisions
  const [newerRev] = await sql`
    SELECT id, revision_number FROM genomics.record_revisions
    WHERE entity_type = ${(rev as any).entity_type}
      AND entity_id = ${(rev as any).entity_id}::uuid
      AND revision_number > ${(rev as any).revision_number}
    LIMIT 1
  `;
  if (newerRev) {
    throw new VersioningError(
      409,
      "SUPERSEDED_REVISION",
      `Cannot ${params.decision} revision #${(rev as any).revision_number} because it has been superseded by revision #${(newerRev as any).revision_number}.`
    );
  }

  // Self-approval prevention
  if (
    (rev as any).author_id === params.actor.id ||
    String((rev as any).author_email).toLowerCase() === params.actor.email.toLowerCase()
  ) {
    throw new VersioningError(
      403,
      "SELF_APPROVAL_FORBIDDEN",
      "Authors cannot review or approve their own scientific revisions."
    );
  }

  const [updated] = await sql`
    UPDATE genomics.record_revisions
    SET state = ${params.decision},
        reviewer_id = ${params.actor.id},
        reviewer_email = ${params.actor.email},
        review_notes = ${params.notes.trim()},
        reviewed_at = NOW()
    WHERE id = ${params.revisionId}::uuid
    RETURNING *
  `;

  await sql`
    INSERT INTO genomics.scientific_reviews (entity_type, entity_id, reviewer_email, reviewer_name, action, notes, previous_status, new_status)
    VALUES (${(rev as any).entity_type}, ${(rev as any).entity_id}::uuid, ${params.actor.email}, ${params.actor.name || params.actor.email}, ${params.decision}, ${params.notes.trim()}, 'in_review', ${params.decision})
  `;
  await sql`
    INSERT INTO genomics.audit_logs (actor_email, action, entity_type, entity_id, details)
    VALUES (${params.actor.email}, ${params.decision === "approved" ? "APPROVE_REVISION" : "REJECT_REVISION"}, ${(rev as any).entity_type}, ${(rev as any).entity_id}, ${JSON.stringify({ revisionId: params.revisionId, notes: params.notes.trim() })}::jsonb)
  `;

  return updated;
}

export async function publishRevision(params: {
  revisionId: string;
  expectedVersionLock?: number | undefined;
  actor: AuthenticatedUser;
  databaseUrl?: string | undefined;
}) {
  assertRole(params.actor, ["admin"], "publish approved revisions");

  const pool = new Pool({ connectionString: getDbUrl(params.databaseUrl) });
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const revRes = await client.query(`SELECT * FROM genomics.record_revisions WHERE id = $1 FOR UPDATE`, [
      params.revisionId,
    ]);
    if (revRes.rows.length === 0) {
      throw new VersioningError(404, "NOT_FOUND", "Revision not found.");
    }
    const rev = revRes.rows[0];
    if (rev.state !== "approved") {
      throw new VersioningError(
        409,
        "INVALID_STATE_TRANSITION",
        `Only 'approved' revisions can be published (current: ${rev.state}).`
      );
    }

    const table = ENTITY_TABLES[rev.entity_type as VersionedEntityType];
    const rowRes = await client.query(`SELECT id, version_lock FROM ${table} WHERE id = $1 FOR UPDATE`, [
      rev.entity_id,
    ]);
    if (rowRes.rows.length === 0) {
      throw new VersioningError(404, "NOT_FOUND", "Target entity not found.");
    }

    // Prevent publishing of superseded revisions
    const newerRevRes = await client.query(
      `SELECT id, revision_number FROM genomics.record_revisions
       WHERE entity_type = $1 AND entity_id = $2 AND revision_number > $3
       LIMIT 1`,
      [rev.entity_type, rev.entity_id, rev.revision_number]
    );
    if (newerRevRes.rows.length > 0) {
      throw new VersioningError(
        409,
        "SUPERSEDED_REVISION",
        `Cannot publish revision #${rev.revision_number} because it has been superseded by revision #${newerRevRes.rows[0].revision_number}.`
      );
    }

    if (
      typeof params.expectedVersionLock === "number" &&
      Number(rowRes.rows[0].version_lock) !== params.expectedVersionLock
    ) {
      throw new VersioningError(
        409,
        "CONCURRENT_EDIT_CONFLICT",
        `Expected version_lock ${params.expectedVersionLock}, but current version_lock is ${rowRes.rows[0].version_lock}.`
      );
    }

    // Archive any prior published revision for this entity
    await client.query(
      `UPDATE genomics.record_revisions
       SET state = 'archived'
       WHERE entity_type = $1 AND entity_id = $2 AND state = 'published' AND id != $3`,
      [rev.entity_type, rev.entity_id, rev.id]
    );

    const pubRevRes = await client.query(
      `UPDATE genomics.record_revisions
       SET state = 'published',
           published_by_id = $1,
           published_by_email = $2,
           published_at = NOW()
       WHERE id = $3
       RETURNING *`,
      [params.actor.id, params.actor.email, rev.id]
    );

    await applyPublishedPayload(
      client,
      rev.entity_type as VersionedEntityType,
      rev.entity_id,
      rev.id,
      rev.payload
    );

    await client.query(
      `INSERT INTO genomics.scientific_reviews (entity_type, entity_id, reviewer_email, reviewer_name, action, notes, previous_status, new_status)
       VALUES ($1,$2,$3,$4,'published','Transactional publication of approved revision','approved','published')`,
      [rev.entity_type, rev.entity_id, params.actor.email, params.actor.name || params.actor.email]
    );
    await client.query(
      `INSERT INTO genomics.audit_logs (actor_email, action, entity_type, entity_id, details)
       VALUES ($1, 'PUBLISH_REVISION', $2, $3, $4)`,
      [
        params.actor.email,
        rev.entity_type,
        rev.entity_id,
        JSON.stringify({ revisionId: rev.id, revisionNumber: rev.revision_number, contentHash: rev.content_hash }),
      ]
    );

    await client.query("COMMIT");
    return pubRevRes.rows[0];
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

export async function quarantineRecord(params: {
  entityType: VersionedEntityType;
  entityId: string;
  reason: string;
  actor: AuthenticatedUser;
  databaseUrl?: string | undefined;
}) {
  assertRole(params.actor, ["admin"], "quarantine records");
  if (!params.reason || params.reason.trim().length < 5) {
    throw new VersioningError(400, "VALIDATION_ERROR", "Quarantine reason (at least 5 characters) is required.");
  }
  const table = ENTITY_TABLES[params.entityType];
  const sql = getSql(params.databaseUrl);
  const rows = await sql.query(
    `UPDATE ${table}
     SET is_quarantined = true, is_published = false, review_status = 'quarantined',
         version_lock = version_lock + 1, updated_at = NOW()
     WHERE id = $1
     RETURNING id, is_quarantined, is_published, review_status, version_lock`,
    [params.entityId]
  );
  if (rows.length === 0) {
    throw new VersioningError(404, "NOT_FOUND", `${params.entityType} ${params.entityId} not found.`);
  }
  await sql`
    INSERT INTO genomics.audit_logs (actor_email, action, entity_type, entity_id, details)
    VALUES (${params.actor.email}, 'QUARANTINE_RECORD', ${params.entityType}, ${params.entityId}, ${JSON.stringify({ reason: params.reason.trim() })}::jsonb)
  `;
  return rows[0];
}

export async function restoreRevisionAsDraft(params: {
  revisionId: string;
  expectedVersionLock: number;
  actor: AuthenticatedUser;
  databaseUrl?: string | undefined;
}) {
  assertRole(params.actor, ["curator", "director", "admin"], "restore a prior revision as draft");
  const sql = getSql(params.databaseUrl);
  const [sourceRev] = await sql`SELECT * FROM genomics.record_revisions WHERE id = ${params.revisionId}::uuid`;
  if (!sourceRev) throw new VersioningError(404, "NOT_FOUND", "Source revision not found.");

  const table = ENTITY_TABLES[(sourceRev as any).entity_type as VersionedEntityType];
  const pool = new Pool({ connectionString: getDbUrl(params.databaseUrl) });
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const rowRes = await client.query(`SELECT id, version_lock FROM ${table} WHERE id = $1 FOR UPDATE`, [
      (sourceRev as any).entity_id,
    ]);
    if (rowRes.rows.length === 0) {
      throw new VersioningError(404, "NOT_FOUND", "Target entity not found.");
    }
    const currentLock = Number(rowRes.rows[0].version_lock);
    if (currentLock !== params.expectedVersionLock) {
      throw new VersioningError(
        409,
        "CONCURRENT_EDIT_CONFLICT",
        `Expected version_lock ${params.expectedVersionLock}, but current version_lock is ${currentLock}.`
      );
    }

    const maxRevRes = await client.query(
      `SELECT COALESCE(MAX(revision_number), 0)::int AS max_rev FROM genomics.record_revisions WHERE entity_type = $1 AND entity_id = $2`,
      [(sourceRev as any).entity_type, (sourceRev as any).entity_id]
    );
    const nextRev = Number(maxRevRes.rows[0].max_rev) + 1;
    const contentHash = computeContentHash((sourceRev as any).payload, (sourceRev as any).provenance);

    const revRes = await client.query(
      `INSERT INTO genomics.record_revisions
       (entity_type, entity_id, revision_number, state, payload, provenance, change_summary, author_id, author_email, author_role, restored_from_revision_id, content_hash)
       VALUES ($1,$2,$3,'draft',$4,$5,$6,$7,$8,$9,$10,$11)
       RETURNING *`,
      [
        (sourceRev as any).entity_type,
        (sourceRev as any).entity_id,
        nextRev,
        JSON.stringify((sourceRev as any).payload),
        JSON.stringify((sourceRev as any).provenance),
        `Restored as draft from revision #${(sourceRev as any).revision_number}`,
        params.actor.id,
        params.actor.email,
        params.actor.role,
        (sourceRev as any).id,
        contentHash,
      ]
    );
    const restored = revRes.rows[0];
    const updatedRow = await client.query(
      `UPDATE ${table} SET current_draft_revision_id = $1, version_lock = version_lock + 1, updated_at = NOW() WHERE id = $2 RETURNING version_lock`,
      [restored.id, (sourceRev as any).entity_id]
    );
    await client.query(
      `INSERT INTO genomics.audit_logs (actor_email, action, entity_type, entity_id, details)
       VALUES ($1, 'RESTORE_REVISION_AS_DRAFT', $2, $3, $4)`,
      [
        params.actor.email,
        (sourceRev as any).entity_type,
        (sourceRev as any).entity_id,
        JSON.stringify({
          newRevisionId: restored.id,
          restoredFromRevisionId: (sourceRev as any).id,
          revisionNumber: nextRev,
        }),
      ]
    );
    await client.query("COMMIT");
    return { entityId: (sourceRev as any).entity_id, versionLock: Number(updatedRow.rows[0].version_lock), revision: restored };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

export async function compareRevisions(params: {
  revisionAId: string;
  revisionBId: string;
  databaseUrl?: string | undefined;
}) {
  const sql = getSql(params.databaseUrl);
  const rows = await sql`
    SELECT * FROM genomics.record_revisions
    WHERE id IN (${params.revisionAId}::uuid, ${params.revisionBId}::uuid)
  `;
  const revA = rows.find((r: any) => r.id === params.revisionAId) as any;
  const revB = rows.find((r: any) => r.id === params.revisionBId) as any;
  if (!revA || !revB) {
    throw new VersioningError(404, "NOT_FOUND", "One or both revisions were not found.");
  }

  const allKeys = new Set([
    ...Object.keys(revA.payload || {}),
    ...Object.keys(revB.payload || {}),
  ]);
  const payloadDiffs: { field: string; before: unknown; after: unknown }[] = [];
  for (const field of Array.from(allKeys).sort()) {
    const before = revA.payload?.[field] ?? null;
    const after = revB.payload?.[field] ?? null;
    if (stableStringify(before) !== stableStringify(after)) {
      payloadDiffs.push({ field, before, after });
    }
  }

  return {
    revisionA: { id: revA.id, revision_number: revA.revision_number, state: revA.state, content_hash: revA.content_hash },
    revisionB: { id: revB.id, revision_number: revB.revision_number, state: revB.state, content_hash: revB.content_hash },
    payloadDiffs,
    provenanceChanged: stableStringify(revA.provenance) !== stableStringify(revB.provenance),
  };
}

export async function listEntityRevisions(params: {
  entityType: VersionedEntityType;
  entityId: string;
  databaseUrl?: string | undefined;
}) {
  const sql = getSql(params.databaseUrl);
  return await sql`
    SELECT * FROM genomics.record_revisions
    WHERE entity_type = ${params.entityType} AND entity_id = ${params.entityId}::uuid
    ORDER BY revision_number DESC
  `;
}

export async function getEntityRecord(params: {
  entityType: VersionedEntityType;
  entityId: string;
  databaseUrl?: string | undefined;
}) {
  const table = ENTITY_TABLES[params.entityType];
  if (!table) {
    throw new VersioningError(400, "INVALID_ENTITY_TYPE", `Unsupported entityType: ${params.entityType}`);
  }
  const sql = getSql(params.databaseUrl);
  const rows = await sql.query(`SELECT * FROM ${table} WHERE id = $1 LIMIT 1`, [params.entityId]);
  return (rows as any[])[0] || null;
}

export async function getWorkspaceStats(databaseUrl?: string) {
  const sql = getSql(databaseUrl);
  const [counts] = await sql`
    SELECT
      (SELECT count(*)::int FROM genomics.diseases) AS diseases,
      (SELECT count(*)::int FROM genomics.genes) AS genes,
      (SELECT count(*)::int FROM genomics.variants) AS variants,
      (SELECT count(*)::int FROM genomics.phenotypes) AS phenotypes,
      (SELECT count(*)::int FROM genomics.publications) AS publications,
      (SELECT count(*)::int FROM genomics.population_studies) AS population_studies,
      (SELECT count(*)::int FROM genomics.disease_gene_relationships) AS disease_gene,
      (SELECT count(*)::int FROM genomics.variant_gene_relationships) AS variant_gene,
      (SELECT count(*)::int FROM genomics.variant_disease_relationships) AS variant_disease,
      (SELECT count(*)::int FROM genomics.disease_phenotype_relationships) AS disease_phenotype,
      (SELECT count(*)::int FROM genomics.variants WHERE is_quarantined = true) AS quarantined_variants,
      (
        SELECT count(*)::int FROM genomics.record_revisions r
        WHERE r.state = 'draft' AND (
          (r.entity_type = 'disease' AND EXISTS (SELECT 1 FROM genomics.diseases d WHERE d.id = r.entity_id))
          OR (r.entity_type = 'gene' AND EXISTS (SELECT 1 FROM genomics.genes g WHERE g.id = r.entity_id))
          OR (r.entity_type = 'variant' AND EXISTS (SELECT 1 FROM genomics.variants v WHERE v.id = r.entity_id))
          OR (r.entity_type = 'phenotype' AND EXISTS (SELECT 1 FROM genomics.phenotypes p WHERE p.id = r.entity_id))
          OR (r.entity_type = 'publication' AND EXISTS (SELECT 1 FROM genomics.publications pub WHERE pub.id = r.entity_id))
          OR (r.entity_type = 'population_study' AND EXISTS (SELECT 1 FROM genomics.population_studies ps WHERE ps.id = r.entity_id))
          OR (r.entity_type = 'disease_gene' AND EXISTS (SELECT 1 FROM genomics.disease_gene_relationships dgr WHERE dgr.id = r.entity_id))
          OR (r.entity_type = 'variant_gene' AND EXISTS (SELECT 1 FROM genomics.variant_gene_relationships vgr WHERE vgr.id = r.entity_id))
          OR (r.entity_type = 'variant_disease' AND EXISTS (SELECT 1 FROM genomics.variant_disease_relationships vdr WHERE vdr.id = r.entity_id))
          OR (r.entity_type = 'disease_phenotype' AND EXISTS (SELECT 1 FROM genomics.disease_phenotype_relationships dpr WHERE dpr.id = r.entity_id))
        )
      ) AS draft_revisions,
      (
        SELECT count(*)::int FROM genomics.record_revisions r
        WHERE r.state = 'in_review' AND (
          (r.entity_type = 'disease' AND EXISTS (SELECT 1 FROM genomics.diseases d WHERE d.id = r.entity_id))
          OR (r.entity_type = 'gene' AND EXISTS (SELECT 1 FROM genomics.genes g WHERE g.id = r.entity_id))
          OR (r.entity_type = 'variant' AND EXISTS (SELECT 1 FROM genomics.variants v WHERE v.id = r.entity_id))
          OR (r.entity_type = 'phenotype' AND EXISTS (SELECT 1 FROM genomics.phenotypes p WHERE p.id = r.entity_id))
          OR (r.entity_type = 'publication' AND EXISTS (SELECT 1 FROM genomics.publications pub WHERE pub.id = r.entity_id))
          OR (r.entity_type = 'population_study' AND EXISTS (SELECT 1 FROM genomics.population_studies ps WHERE ps.id = r.entity_id))
          OR (r.entity_type = 'disease_gene' AND EXISTS (SELECT 1 FROM genomics.disease_gene_relationships dgr WHERE dgr.id = r.entity_id))
          OR (r.entity_type = 'variant_gene' AND EXISTS (SELECT 1 FROM genomics.variant_gene_relationships vgr WHERE vgr.id = r.entity_id))
          OR (r.entity_type = 'variant_disease' AND EXISTS (SELECT 1 FROM genomics.variant_disease_relationships vdr WHERE vdr.id = r.entity_id))
          OR (r.entity_type = 'disease_phenotype' AND EXISTS (SELECT 1 FROM genomics.disease_phenotype_relationships dpr WHERE dpr.id = r.entity_id))
        )
      ) AS pending_reviews,
      (
        SELECT count(*)::int FROM genomics.record_revisions r
        WHERE r.state = 'approved' AND (
          (r.entity_type = 'disease' AND EXISTS (SELECT 1 FROM genomics.diseases d WHERE d.id = r.entity_id))
          OR (r.entity_type = 'gene' AND EXISTS (SELECT 1 FROM genomics.genes g WHERE g.id = r.entity_id))
          OR (r.entity_type = 'variant' AND EXISTS (SELECT 1 FROM genomics.variants v WHERE v.id = r.entity_id))
          OR (r.entity_type = 'phenotype' AND EXISTS (SELECT 1 FROM genomics.phenotypes p WHERE p.id = r.entity_id))
          OR (r.entity_type = 'publication' AND EXISTS (SELECT 1 FROM genomics.publications pub WHERE pub.id = r.entity_id))
          OR (r.entity_type = 'population_study' AND EXISTS (SELECT 1 FROM genomics.population_studies ps WHERE ps.id = r.entity_id))
          OR (r.entity_type = 'disease_gene' AND EXISTS (SELECT 1 FROM genomics.disease_gene_relationships dgr WHERE dgr.id = r.entity_id))
          OR (r.entity_type = 'variant_gene' AND EXISTS (SELECT 1 FROM genomics.variant_gene_relationships vgr WHERE vgr.id = r.entity_id))
          OR (r.entity_type = 'variant_disease' AND EXISTS (SELECT 1 FROM genomics.variant_disease_relationships vdr WHERE vdr.id = r.entity_id))
          OR (r.entity_type = 'disease_phenotype' AND EXISTS (SELECT 1 FROM genomics.disease_phenotype_relationships dpr WHERE dpr.id = r.entity_id))
        )
      ) AS approved_revisions
  `;
  return counts;
}

export async function listWorkspaceRecords(params: {
  entityType: VersionedEntityType;
  search?: string | undefined;
  status?: string | undefined;
  page?: number | undefined;
  limit?: number | undefined;
  databaseUrl?: string | undefined;
}) {
  const table = ENTITY_TABLES[params.entityType];
  if (!table) {
    throw new VersioningError(400, "INVALID_ENTITY_TYPE", `Unsupported entityType: ${params.entityType}`);
  }
  const sql = getSql(params.databaseUrl);
  const page = Math.max(1, params.page || 1);
  const limit = Math.min(100, Math.max(1, params.limit || 20));
  const offset = (page - 1) * limit;
  const q = params.search ? `%${params.search.trim()}%` : null;
  const status = params.status && params.status !== "all" ? params.status.trim() : null;

  const searchExpr: Record<VersionedEntityType, string> = {
    disease: `(t.name ILIKE $1 OR t.slug ILIKE $1 OR COALESCE(t.concept_id,'') ILIKE $1 OR COALESCE(t.mondo_id,'') ILIKE $1)`,
    gene: `(t.symbol ILIKE $1 OR t.name ILIKE $1 OR COALESCE(t.hgnc_id,'') ILIKE $1 OR COALESCE(t.entrez_gene_id,'') ILIKE $1)`,
    variant: `(t.preferred_name ILIKE $1 OR COALESCE(t.clinvar_vcv,'') ILIKE $1 OR COALESCE(t.dbsnp_id,'') ILIKE $1 OR COALESCE(t.hgvs_cdna,'') ILIKE $1)`,
    phenotype: `(t.hpo_id ILIKE $1 OR t.term ILIKE $1)`,
    publication: `(t.pmid ILIKE $1 OR t.title ILIKE $1 OR COALESCE(t.journal,'') ILIKE $1)`,
    population_study: `(t.study_code ILIKE $1 OR t.title ILIKE $1 OR COALESCE(t.country,'') ILIKE $1 OR COALESCE(t.division,'') ILIKE $1)`,
    disease_gene: `(t.relationship_type ILIKE $1 OR t.evidence_level ILIKE $1 OR t.disease_id::text ILIKE $1 OR t.gene_id::text ILIKE $1)`,
    variant_gene: `(t.relationship_type ILIKE $1 OR COALESCE(t.consequence,'') ILIKE $1 OR t.variant_id::text ILIKE $1 OR t.gene_id::text ILIKE $1)`,
    variant_disease: `(t.clinical_significance ILIKE $1 OR t.variant_id::text ILIKE $1 OR t.disease_id::text ILIKE $1)`,
    disease_phenotype: `(COALESCE(t.frequency,'') ILIKE $1 OR t.disease_id::text ILIKE $1 OR t.phenotype_id::text ILIKE $1)`,
  };

  const whereParts: string[] = ["1=1"];
  const queryParams: any[] = [];
  if (q) {
    queryParams.push(q);
    whereParts.push(searchExpr[params.entityType]);
  }
  if (status) {
    if (status === "quarantined") {
      whereParts.push(`t.is_quarantined = true`);
    } else if (status === "published") {
      whereParts.push(`t.is_published = true AND t.is_quarantined = false`);
    } else {
      queryParams.push(status);
      whereParts.push(`(t.review_status = $${queryParams.length} OR lr.state = $${queryParams.length})`);
    }
  }
  const whereClause = whereParts.join(" AND ");

  const itemsQuery = `
    SELECT t.*,
           lr.id AS latest_revision_id,
           lr.revision_number AS latest_revision_number,
           lr.state AS latest_revision_state,
           lr.author_email AS latest_revision_author,
           lr.created_at AS latest_revision_at
    FROM ${table} t
    LEFT JOIN LATERAL (
      SELECT id, revision_number, state, author_email, created_at
      FROM genomics.record_revisions r
      WHERE r.entity_type = '${params.entityType}' AND r.entity_id = t.id
      ORDER BY r.revision_number DESC
      LIMIT 1
    ) lr ON true
    WHERE ${whereClause}
    ORDER BY t.updated_at DESC NULLS LAST, t.created_at DESC
    LIMIT ${limit} OFFSET ${offset}
  `;

  const countQuery = `
    SELECT count(*)::int AS total
    FROM ${table} t
    LEFT JOIN LATERAL (
      SELECT state
      FROM genomics.record_revisions r
      WHERE r.entity_type = '${params.entityType}' AND r.entity_id = t.id
      ORDER BY r.revision_number DESC
      LIMIT 1
    ) lr ON true
    WHERE ${whereClause}
  `;

  const [items, countRows] = await Promise.all([
    sql.query(itemsQuery, queryParams),
    sql.query(countQuery, queryParams),
  ]);
  const total = Number((countRows as any[])[0]?.total || 0);
  return {
    items: items as any[],
    total,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  };
}

export async function listRevisionsByState(params: {
  state?: string | undefined;
  limit?: number | undefined;
  databaseUrl?: string | undefined;
}) {
  const sql = getSql(params.databaseUrl);
  const limit = Math.min(1000, Math.max(1, params.limit || 50));
  if (params.state && params.state !== "all") {
    return await sql`
      SELECT r.* FROM genomics.record_revisions r
      WHERE r.state = ${params.state}
        AND (
          (r.entity_type = 'disease' AND EXISTS (SELECT 1 FROM genomics.diseases d WHERE d.id = r.entity_id))
          OR (r.entity_type = 'gene' AND EXISTS (SELECT 1 FROM genomics.genes g WHERE g.id = r.entity_id))
          OR (r.entity_type = 'variant' AND EXISTS (SELECT 1 FROM genomics.variants v WHERE v.id = r.entity_id))
          OR (r.entity_type = 'phenotype' AND EXISTS (SELECT 1 FROM genomics.phenotypes p WHERE p.id = r.entity_id))
          OR (r.entity_type = 'publication' AND EXISTS (SELECT 1 FROM genomics.publications pub WHERE pub.id = r.entity_id))
          OR (r.entity_type = 'population_study' AND EXISTS (SELECT 1 FROM genomics.population_studies ps WHERE ps.id = r.entity_id))
          OR (r.entity_type = 'disease_gene' AND EXISTS (SELECT 1 FROM genomics.disease_gene_relationships dgr WHERE dgr.id = r.entity_id))
          OR (r.entity_type = 'variant_gene' AND EXISTS (SELECT 1 FROM genomics.variant_gene_relationships vgr WHERE vgr.id = r.entity_id))
          OR (r.entity_type = 'variant_disease' AND EXISTS (SELECT 1 FROM genomics.variant_disease_relationships vdr WHERE vdr.id = r.entity_id))
          OR (r.entity_type = 'disease_phenotype' AND EXISTS (SELECT 1 FROM genomics.disease_phenotype_relationships dpr WHERE dpr.id = r.entity_id))
        )
      ORDER BY r.created_at DESC
      LIMIT ${limit}
    `;
  }
  return await sql`
    SELECT r.* FROM genomics.record_revisions r
    WHERE (
      (r.entity_type = 'disease' AND EXISTS (SELECT 1 FROM genomics.diseases d WHERE d.id = r.entity_id))
      OR (r.entity_type = 'gene' AND EXISTS (SELECT 1 FROM genomics.genes g WHERE g.id = r.entity_id))
      OR (r.entity_type = 'variant' AND EXISTS (SELECT 1 FROM genomics.variants v WHERE v.id = r.entity_id))
      OR (r.entity_type = 'phenotype' AND EXISTS (SELECT 1 FROM genomics.phenotypes p WHERE p.id = r.entity_id))
      OR (r.entity_type = 'publication' AND EXISTS (SELECT 1 FROM genomics.publications pub WHERE pub.id = r.entity_id))
      OR (r.entity_type = 'population_study' AND EXISTS (SELECT 1 FROM genomics.population_studies ps WHERE ps.id = r.entity_id))
      OR (r.entity_type = 'disease_gene' AND EXISTS (SELECT 1 FROM genomics.disease_gene_relationships dgr WHERE dgr.id = r.entity_id))
      OR (r.entity_type = 'variant_gene' AND EXISTS (SELECT 1 FROM genomics.variant_gene_relationships vgr WHERE vgr.id = r.entity_id))
      OR (r.entity_type = 'variant_disease' AND EXISTS (SELECT 1 FROM genomics.variant_disease_relationships vdr WHERE vdr.id = r.entity_id))
      OR (r.entity_type = 'disease_phenotype' AND EXISTS (SELECT 1 FROM genomics.disease_phenotype_relationships dpr WHERE dpr.id = r.entity_id))
    )
    ORDER BY r.created_at DESC
    LIMIT ${limit}
  `;
}

export async function listWorkspaceAuditLogs(limit = 50, databaseUrl?: string) {
  const sql = getSql(databaseUrl);
  const safeLimit = Math.min(200, Math.max(1, limit));
  return await sql`
    SELECT * FROM genomics.audit_logs
    ORDER BY created_at DESC
    LIMIT ${safeLimit}
  `;
}

export const INGESTION_SYSTEM_ACTOR: AuthenticatedUser = {
  id: "00000000-0000-4000-8000-000000000101",
  email: "ingestion@akahelix.com",
  name: "Automated Scientific Ingestion Engine",
  role: "curator",
  sessionToken: "system_ingestion_token",
  authProvider: "clerk",
  mfaVerified: true,
};

export async function proposeIngestionRevision(params: {
  entityType: VersionedEntityType;
  entityId: string;
  expectedVersionLock: number;
  data: unknown;
  provenance?: unknown;
  changeSummary: string;
  autoSubmitForReview?: boolean;
  databaseUrl?: string | undefined;
}) {
  const sql = getSql(params.databaseUrl);
  const [reg] = await sql`SELECT to_regclass('genomics.record_revisions')::text AS tbl`;
  if (!(reg as any)?.tbl) {
    return null;
  }

  const result = await updateDraftRevision({
    entityType: params.entityType,
    entityId: params.entityId,
    expectedVersionLock: params.expectedVersionLock,
    data: params.data,
    provenance: params.provenance ?? {
      source_id: "automated_ingestion",
      retrieval_date: new Date().toISOString(),
      external_ids: {},
      references: [],
    },
    changeSummary: params.changeSummary,
    actor: INGESTION_SYSTEM_ACTOR,
    databaseUrl: params.databaseUrl,
  });

  let submittedRevision = result.revision;
  if (params.autoSubmitForReview !== false && result.revision) {
    submittedRevision = await submitRevisionForReview({
      revisionId: result.revision.id,
      actor: INGESTION_SYSTEM_ACTOR,
      databaseUrl: params.databaseUrl,
    });
  }

  return {
    entityId: params.entityId,
    versionLock: result.versionLock,
    revision: submittedRevision,
  };
}
