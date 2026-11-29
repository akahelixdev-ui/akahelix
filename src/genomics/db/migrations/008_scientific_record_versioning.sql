-- ============================================================================
-- Migration 008: Scientific Record Versioning, Immutability & Concurrency
-- Additive, non-destructive DDL for P1 Data Management Foundation
-- ============================================================================

-- 1. Immutable Scientific Record Revisions Table
CREATE TABLE IF NOT EXISTS genomics.record_revisions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    entity_type VARCHAR(32) NOT NULL CHECK (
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
            'assertion'
        )
    ),
    entity_id UUID NOT NULL,
    revision_number INT NOT NULL CHECK (revision_number >= 1),
    state VARCHAR(32) NOT NULL DEFAULT 'draft' CHECK (
        state IN ('draft', 'in_review', 'approved', 'published', 'rejected', 'archived')
    ),
    payload JSONB NOT NULL,
    provenance JSONB NOT NULL DEFAULT '{}'::jsonb,
    change_summary TEXT,
    author_id VARCHAR(128) NOT NULL,
    author_email VARCHAR(255) NOT NULL,
    author_role VARCHAR(32) NOT NULL,
    reviewer_id VARCHAR(128),
    reviewer_email VARCHAR(255),
    review_notes TEXT,
    reviewed_at TIMESTAMPTZ,
    published_by_id VARCHAR(128),
    published_by_email VARCHAR(255),
    published_at TIMESTAMPTZ,
    restored_from_revision_id UUID REFERENCES genomics.record_revisions(id) ON DELETE RESTRICT,
    content_hash VARCHAR(64) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (entity_type, entity_id, revision_number)
);

CREATE INDEX IF NOT EXISTS idx_genomics_revisions_entity
    ON genomics.record_revisions (entity_type, entity_id, revision_number DESC);
CREATE INDEX IF NOT EXISTS idx_genomics_revisions_state
    ON genomics.record_revisions (state, created_at DESC);

-- 2. Immutability & Append-Only Triggers
CREATE OR REPLACE FUNCTION genomics.enforce_record_revision_immutability()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'genomics.record_revisions is immutable and rows cannot be deleted';
    END IF;

    -- Immutable content & identity columns can never be altered after insert
    IF NEW.id IS DISTINCT FROM OLD.id
       OR NEW.entity_type IS DISTINCT FROM OLD.entity_type
       OR NEW.entity_id IS DISTINCT FROM OLD.entity_id
       OR NEW.revision_number IS DISTINCT FROM OLD.revision_number
       OR NEW.payload IS DISTINCT FROM OLD.payload
       OR NEW.provenance IS DISTINCT FROM OLD.provenance
       OR NEW.change_summary IS DISTINCT FROM OLD.change_summary
       OR NEW.author_id IS DISTINCT FROM OLD.author_id
       OR NEW.author_email IS DISTINCT FROM OLD.author_email
       OR NEW.author_role IS DISTINCT FROM OLD.author_role
       OR NEW.restored_from_revision_id IS DISTINCT FROM OLD.restored_from_revision_id
       OR NEW.content_hash IS DISTINCT FROM OLD.content_hash
       OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
        RAISE EXCEPTION 'Immutable revision payload, provenance, author, or hash cannot be modified';
    END IF;

    -- Terminal states (rejected, archived) cannot transition further; published can only transition to archived
    IF OLD.state IN ('rejected', 'archived') AND NEW.state IS DISTINCT FROM OLD.state THEN
        RAISE EXCEPTION 'Terminal revision state % cannot be changed', OLD.state;
    END IF;
    IF OLD.state = 'published' AND NEW.state NOT IN ('published', 'archived') THEN
        RAISE EXCEPTION 'Published revision can only transition to archived';
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_genomics_record_revisions_immutable ON genomics.record_revisions;
CREATE TRIGGER trg_genomics_record_revisions_immutable
    BEFORE UPDATE OR DELETE ON genomics.record_revisions
    FOR EACH ROW EXECUTE FUNCTION genomics.enforce_record_revision_immutability();

CREATE OR REPLACE FUNCTION genomics.enforce_audit_logs_append_only()
RETURNS TRIGGER AS $$
BEGIN
    RAISE EXCEPTION 'genomics.audit_logs is append-only; % is not permitted', TG_OP;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_genomics_audit_logs_append_only ON genomics.audit_logs;
CREATE TRIGGER trg_genomics_audit_logs_append_only
    BEFORE UPDATE OR DELETE ON genomics.audit_logs
    FOR EACH ROW EXECUTE FUNCTION genomics.enforce_audit_logs_append_only();

-- 3. Additive Versioning, Concurrency & Draft/Published Separation Columns
ALTER TABLE genomics.diseases
    ADD COLUMN IF NOT EXISTS version_lock INT NOT NULL DEFAULT 1,
    ADD COLUMN IF NOT EXISTS current_draft_revision_id UUID,
    ADD COLUMN IF NOT EXISTS published_revision_id UUID;

ALTER TABLE genomics.genes
    ADD COLUMN IF NOT EXISTS version_lock INT NOT NULL DEFAULT 1,
    ADD COLUMN IF NOT EXISTS current_draft_revision_id UUID,
    ADD COLUMN IF NOT EXISTS published_revision_id UUID;

ALTER TABLE genomics.variants
    ADD COLUMN IF NOT EXISTS transcript_version VARCHAR(64),
    ADD COLUMN IF NOT EXISTS version_lock INT NOT NULL DEFAULT 1,
    ADD COLUMN IF NOT EXISTS current_draft_revision_id UUID,
    ADD COLUMN IF NOT EXISTS published_revision_id UUID;

ALTER TABLE genomics.phenotypes
    ADD COLUMN IF NOT EXISTS review_status VARCHAR(32) NOT NULL DEFAULT 'published',
    ADD COLUMN IF NOT EXISTS is_published BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS is_quarantined BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS quarantine_reason TEXT,
    ADD COLUMN IF NOT EXISTS version_lock INT NOT NULL DEFAULT 1,
    ADD COLUMN IF NOT EXISTS current_draft_revision_id UUID,
    ADD COLUMN IF NOT EXISTS published_revision_id UUID,
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

ALTER TABLE genomics.publications
    ADD COLUMN IF NOT EXISTS review_status VARCHAR(32) NOT NULL DEFAULT 'published',
    ADD COLUMN IF NOT EXISTS is_published BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS is_quarantined BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS quarantine_reason TEXT,
    ADD COLUMN IF NOT EXISTS version_lock INT NOT NULL DEFAULT 1,
    ADD COLUMN IF NOT EXISTS current_draft_revision_id UUID,
    ADD COLUMN IF NOT EXISTS published_revision_id UUID,
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

ALTER TABLE genomics.disease_gene_relationships
    ADD COLUMN IF NOT EXISTS review_status VARCHAR(32) NOT NULL DEFAULT 'published',
    ADD COLUMN IF NOT EXISTS is_published BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS is_quarantined BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS version_lock INT NOT NULL DEFAULT 1,
    ADD COLUMN IF NOT EXISTS current_draft_revision_id UUID,
    ADD COLUMN IF NOT EXISTS published_revision_id UUID,
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

ALTER TABLE genomics.variant_gene_relationships
    ADD COLUMN IF NOT EXISTS review_status VARCHAR(32) NOT NULL DEFAULT 'published',
    ADD COLUMN IF NOT EXISTS is_published BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS is_quarantined BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS version_lock INT NOT NULL DEFAULT 1,
    ADD COLUMN IF NOT EXISTS current_draft_revision_id UUID,
    ADD COLUMN IF NOT EXISTS published_revision_id UUID,
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

ALTER TABLE genomics.variant_disease_relationships
    ADD COLUMN IF NOT EXISTS review_status VARCHAR(32) NOT NULL DEFAULT 'published',
    ADD COLUMN IF NOT EXISTS is_published BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS is_quarantined BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS version_lock INT NOT NULL DEFAULT 1,
    ADD COLUMN IF NOT EXISTS current_draft_revision_id UUID,
    ADD COLUMN IF NOT EXISTS published_revision_id UUID,
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

ALTER TABLE genomics.disease_phenotype_relationships
    ADD COLUMN IF NOT EXISTS review_status VARCHAR(32) NOT NULL DEFAULT 'published',
    ADD COLUMN IF NOT EXISTS is_published BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS is_quarantined BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS version_lock INT NOT NULL DEFAULT 1,
    ADD COLUMN IF NOT EXISTS current_draft_revision_id UUID,
    ADD COLUMN IF NOT EXISTS published_revision_id UUID,
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
