-- ============================================================================
-- Migration 009: Bulk Imports, Evidence Attachments & External Snapshots
-- Additive, non-destructive DDL for P3 Data Imports & Evidence Storage
-- ============================================================================

-- 1. Extend genomics.import_jobs with file hash, R2 keys, idempotency & granular counts
ALTER TABLE genomics.import_jobs
    ADD COLUMN IF NOT EXISTS file_hash VARCHAR(64),
    ADD COLUMN IF NOT EXISTS r2_key TEXT,
    ADD COLUMN IF NOT EXISTS r2_report_key TEXT,
    ADD COLUMN IF NOT EXISTS entity_type VARCHAR(32),
    ADD COLUMN IF NOT EXISTS records_accepted INT NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS records_rejected INT NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS records_duplicated INT NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS created_by_email VARCHAR(255),
    ADD COLUMN IF NOT EXISTS idempotency_key VARCHAR(128);

CREATE UNIQUE INDEX IF NOT EXISTS idx_genomics_import_jobs_idempotency
    ON genomics.import_jobs (idempotency_key)
    WHERE idempotency_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_genomics_import_jobs_file_hash
    ON genomics.import_jobs (file_hash)
    WHERE file_hash IS NOT NULL;

-- 2. Evidence Attachments Table (Private R2 Metadata & Malware Scan Status)
CREATE TABLE IF NOT EXISTS genomics.evidence_attachments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    entity_type VARCHAR(32) NOT NULL,
    entity_id UUID NOT NULL,
    revision_id UUID REFERENCES genomics.record_revisions(id) ON DELETE SET NULL,
    filename VARCHAR(255) NOT NULL,
    content_type VARCHAR(128) NOT NULL,
    size_bytes INT NOT NULL,
    sha256_hash VARCHAR(64) NOT NULL,
    r2_key TEXT NOT NULL,
    scan_status VARCHAR(32) NOT NULL DEFAULT 'clean' CHECK (scan_status IN ('clean', 'quarantined')),
    description TEXT,
    uploaded_by_id VARCHAR(128) NOT NULL,
    uploaded_by_email VARCHAR(255) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_genomics_evidence_entity
    ON genomics.evidence_attachments (entity_type, entity_id, created_at DESC);

-- 3. External Source Snapshots Table (Provenance Preservation)
CREATE TABLE IF NOT EXISTS genomics.external_snapshots (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    source_id VARCHAR(64) NOT NULL,
    accession VARCHAR(128) NOT NULL,
    version_tag VARCHAR(128),
    retrieval_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    payload_hash VARCHAR(64) NOT NULL,
    r2_key TEXT,
    payload JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_genomics_snapshots_source_acc
    ON genomics.external_snapshots (source_id, accession, retrieval_date DESC);
