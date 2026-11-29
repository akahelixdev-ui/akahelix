-- ============================================================================
-- Migration 010: Bangladesh Genetic Disease Database Scientific Foundation (P4)
-- Additive, non-destructive DDL for isolated dev-p1-versioning verification
-- ============================================================================

-- 1. Support publications without PMID (local journals via DOI, citation_key, journal_url)
ALTER TABLE genomics.publications
    ALTER COLUMN pmid DROP NOT NULL;

ALTER TABLE genomics.publications
    ADD COLUMN IF NOT EXISTS citation_key VARCHAR(128),
    ADD COLUMN IF NOT EXISTS journal_url TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_genomics_publications_citation_key
    ON genomics.publications (citation_key)
    WHERE citation_key IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_genomics_publications_doi
    ON genomics.publications (doi)
    WHERE doi IS NOT NULL;

-- 2. Disease classification, diagnostic procedures, findings, treatment & management
ALTER TABLE genomics.diseases
    ADD COLUMN IF NOT EXISTS disease_category VARCHAR(64),
    ADD COLUMN IF NOT EXISTS diagnostic_procedures JSONB NOT NULL DEFAULT '[]'::jsonb,
    ADD COLUMN IF NOT EXISTS clinical_biochemical_findings JSONB NOT NULL DEFAULT '[]'::jsonb,
    ADD COLUMN IF NOT EXISTS treatment_management JSONB NOT NULL DEFAULT '{}'::jsonb;

-- 3. Molecular accessions & functional evidence
ALTER TABLE genomics.genes
    ADD COLUMN IF NOT EXISTS nucleotide_accession VARCHAR(64),
    ADD COLUMN IF NOT EXISTS protein_accession VARCHAR(64);

ALTER TABLE genomics.variants
    ADD COLUMN IF NOT EXISTS nucleotide_accession VARCHAR(64),
    ADD COLUMN IF NOT EXISTS protein_accession VARCHAR(64),
    ADD COLUMN IF NOT EXISTS functional_evidence JSONB NOT NULL DEFAULT '{}'::jsonb,
    ADD COLUMN IF NOT EXISTS is_novel BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS novelty_evidence TEXT;

-- 4. Versioned Population Genetics & Geographical Observations Table
CREATE TABLE IF NOT EXISTS genomics.population_studies (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    study_code VARCHAR(128) UNIQUE NOT NULL,
    title TEXT NOT NULL,
    entity_type VARCHAR(32) NOT NULL CHECK (entity_type IN ('disease', 'gene', 'variant')),
    entity_id UUID NOT NULL,
    publication_id UUID REFERENCES genomics.publications(id) ON DELETE SET NULL,
    country VARCHAR(100) NOT NULL DEFAULT 'Bangladesh',
    division VARCHAR(100),
    district VARCHAR(100),
    observation_scope VARCHAR(32) NOT NULL DEFAULT 'study_location' CHECK (
        observation_scope IN ('study_location', 'regional_cohort', 'national_screening')
    ),
    population_group VARCHAR(128),
    cohort_size INT NOT NULL CHECK (cohort_size > 0),
    affected_count INT CHECK (affected_count >= 0),
    carrier_count INT CHECK (carrier_count >= 0),
    carrier_frequency NUMERIC(10, 6) CHECK (carrier_frequency >= 0 AND carrier_frequency <= 1),
    allele_frequency NUMERIC(10, 6) CHECK (allele_frequency >= 0 AND allele_frequency <= 1),
    prevalence_per_100k NUMERIC(12, 4) CHECK (prevalence_per_100k >= 0),
    uncertainty_note TEXT,
    study_methodology TEXT NOT NULL,
    study_period VARCHAR(64),
    review_status VARCHAR(32) NOT NULL DEFAULT 'draft',
    is_published BOOLEAN NOT NULL DEFAULT FALSE,
    is_quarantined BOOLEAN NOT NULL DEFAULT FALSE,
    quarantine_reason TEXT,
    version_lock INT NOT NULL DEFAULT 1,
    current_draft_revision_id UUID,
    published_revision_id UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_genomics_pop_studies_entity
    ON genomics.population_studies (entity_type, entity_id);

CREATE INDEX IF NOT EXISTS idx_genomics_pop_studies_geo
    ON genomics.population_studies (country, division, district);

-- 5. Allow 'population_study' in immutable genomics.record_revisions
ALTER TABLE genomics.record_revisions
    DROP CONSTRAINT IF EXISTS record_revisions_entity_type_check;

ALTER TABLE genomics.record_revisions
    ADD CONSTRAINT record_revisions_entity_type_check CHECK (
        entity_type IN (
            'disease',
            'gene',
            'variant',
            'phenotype',
            'publication',
            'disease_gene',
            'variant_gene',
            'variant_disease',
            'disease_phenotype',
            'assertion',
            'population_study'
        )
    );
