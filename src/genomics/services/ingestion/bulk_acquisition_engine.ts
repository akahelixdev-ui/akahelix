// ============================================================================
// AKAHELIX Bulk Scientific Data Acquisition Engine
// Authoritative Multi-Source Ingestion: HGNC (Genes), MONDO (Diseases), HPO (Phenotypes)
// Features: Resumable Checkpoints, Full Provenance, Deduplication, Identifier Mapping
// Governance: Enforces Unapproved Drafts (is_published=false) & Immutable Revisions
// ============================================================================

import crypto from "node:crypto";
import { neon } from "@neondatabase/serverless";
import { hgnc, type HgncGeneRecord } from "../hgnc/client";
import { mondo, type MondoDiseaseRecord } from "../mondo/client";
import { hpo, type HpoTermRecord } from "../hpo/client";
import { acquireIngestionLock, releaseIngestionLock } from "./pipeline";

function getSql(overrideUrl?: string) {
  const url = overrideUrl || process.env["DATABASE_URL"];
  if (!url) throw new Error("DATABASE_URL is required for bulk acquisition engine.");
  return neon(url);
}

export interface BulkAcquisitionConfig {
  jobId?: string;
  batchSize?: number; // Records per batch (default 25)
  targetCountPerSource?: number; // Total records to import per source in this run
  stages?: ("hgnc" | "mondo" | "hpo")[];
  databaseUrl?: string;
  workerId?: string;
}

export interface SourceImportStats {
  source: string;
  processed: number;
  accepted: number;
  updated: number;
  duplicated: number;
  rejected: number;
  errors: string[];
}

export interface BulkAcquisitionResult {
  jobId: string;
  status: "completed" | "failed";
  durationSeconds: number;
  stages: Record<string, SourceImportStats>;
  totalAccepted: number;
  totalUpdated: number;
  totalDuplicated: number;
  totalRejected: number;
  errors: string[];
}

/**
 * Ensure authoritative data sources are registered in genomics.data_sources.
 */
async function ensureDataSources(sql: any) {
  await sql`
    INSERT INTO genomics.data_sources (id, name, base_url, description, license_type, terms_url, is_active, created_at)
    VALUES
      (
        'hgnc',
        'HUGO Gene Nomenclature Committee (HGNC)',
        'https://rest.genenames.org',
        'Authoritative resource for approved human gene nomenclature and symbol cross-references.',
        'Open Access / CC0',
        'https://www.genenames.org/about/license/',
        true,
        NOW()
      ),
      (
        'mondo',
        'Monarch Disease Ontology (MONDO)',
        'https://monarchinitiative.org',
        'Unified disease ontology integrating OMIM, Orphanet, MedGen, and ICD-10 cross-references.',
        'Creative Commons CC-BY 4.0',
        'https://monarchinitiative.org/about',
        true,
        NOW()
      ),
      (
        'hpo',
        'Human Phenotype Ontology (HPO)',
        'https://ontology.jax.org',
        'Standardized vocabulary of phenotypic abnormalities encountered in human disease.',
        'Open Access / CC-BY-4.0',
        'https://hpo.jax.org/app/license',
        true,
        NOW()
      )
    ON CONFLICT (id) DO UPDATE SET
      is_active = true;
  `;
}

/**
 * Main Bulk Scientific Data Acquisition Runner.
 */
export async function runBulkScientificAcquisition(
  config: BulkAcquisitionConfig = {}
): Promise<BulkAcquisitionResult> {
  const startTime = Date.now();
  const sql = getSql(config.databaseUrl);
  const workerId = config.workerId || `bulk-worker-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const batchSize = Math.max(5, Math.min(100, config.batchSize || 25));
  const targetCount = config.targetCountPerSource || 50;
  const stagesToRun = config.stages || ["hgnc", "mondo", "hpo"];

  // 1. Acquire distributed lock
  const lockAcquired = await acquireIngestionLock(workerId, 20);
  if (!lockAcquired) {
    throw new Error("Could not acquire genomics ingestion lock. Another pipeline run is active.");
  }

  try {
    await ensureDataSources(sql);

    // 2. Initialize or recover import job
    let jobId = config.jobId;
    if (jobId) {
      const [existing] = await sql`SELECT id FROM genomics.import_jobs WHERE id = ${jobId}`;
      if (!existing) jobId = undefined;
    }

    if (!jobId) {
      const [newJob] = await sql`
        INSERT INTO genomics.import_jobs (
          job_name, status, job_type, records_ingested, records_accepted,
          records_updated, records_duplicated, records_rejected, errors,
          config, progress_pct, current_stage, started_at
        ) VALUES (
          'Bulk Scientific Acquisition (HGNC, MONDO, HPO)',
          'running',
          'bulk_acquisition',
          0, 0, 0, 0, 0, '[]'::jsonb,
          ${JSON.stringify({ targetCount, batchSize, stages: stagesToRun })}::jsonb,
          0, 'init', NOW()
        ) RETURNING id;
      `;
      jobId = newJob.id;
    } else {
      await sql`
        UPDATE genomics.import_jobs
        SET status = 'running'
        WHERE id = ${jobId}
      `;
    }

    const stageResults: Record<string, SourceImportStats> = {};
    const overallErrors: string[] = [];

    // =========================================================================
    // STAGE 1: HGNC HUMAN GENE BULK ACQUISITION
    // =========================================================================
    if (stagesToRun.includes("hgnc")) {
      console.log(`\n===> Starting HGNC Bulk Gene Acquisition (Target: ${targetCount}, Batch: ${batchSize})`);
      const stats = await ingestHgncStage(sql, jobId!, batchSize, targetCount);
      stageResults["hgnc"] = stats;
      overallErrors.push(...stats.errors);
    }

    // =========================================================================
    // STAGE 2: MONDO DISEASE ONTOLOGY BULK ACQUISITION
    // =========================================================================
    if (stagesToRun.includes("mondo")) {
      console.log(`\n===> Starting MONDO Disease Ontology Acquisition (Target: ${targetCount}, Batch: ${batchSize})`);
      const stats = await ingestMondoStage(sql, jobId!, batchSize, targetCount);
      stageResults["mondo"] = stats;
      overallErrors.push(...stats.errors);
    }

    // =========================================================================
    // STAGE 3: HPO PHENOTYPE ABNORMALITY BULK ACQUISITION
    // =========================================================================
    if (stagesToRun.includes("hpo")) {
      console.log(`\n===> Starting HPO Phenotype Acquisition (Target: ${targetCount}, Batch: ${batchSize})`);
      const stats = await ingestHpoStage(sql, jobId!, batchSize, targetCount);
      stageResults["hpo"] = stats;
      overallErrors.push(...stats.errors);
    }

    // 3. Mark job complete
    let totalAccepted = 0;
    let totalUpdated = 0;
    let totalDuplicated = 0;
    let totalRejected = 0;

    for (const s of Object.values(stageResults)) {
      totalAccepted += s.accepted;
      totalUpdated += s.updated;
      totalDuplicated += s.duplicated;
      totalRejected += s.rejected;
    }

    await sql`
      UPDATE genomics.import_jobs
      SET status = 'completed',
          progress_pct = 100,
          current_stage = 'completed',
          records_ingested = ${totalAccepted + totalUpdated},
          records_accepted = ${totalAccepted},
          records_updated = ${totalUpdated},
          records_duplicated = ${totalDuplicated},
          records_rejected = ${totalRejected},
          errors = ${JSON.stringify(overallErrors)}::jsonb,
          completed_at = NOW()
      WHERE id = ${jobId}
    `;

    const durationSeconds = Number(((Date.now() - startTime) / 1000).toFixed(1));

    return {
      jobId: jobId!,
      status: "completed",
      durationSeconds,
      stages: stageResults,
      totalAccepted,
      totalUpdated,
      totalDuplicated,
      totalRejected,
      errors: overallErrors,
    };
  } finally {
    await releaseIngestionLock(workerId);
  }
}

// =============================================================================
// STAGE IMPLEMENTATIONS
// =============================================================================

/**
 * HGNC Ingestion Stage with Checkpoints, Deduplication & Identifier Mapping.
 */
async function ingestHgncStage(
  sql: any,
  jobId: string,
  batchSize: number,
  targetCount: number
): Promise<SourceImportStats> {
  const stage = "hgnc_genes";
  const stats: SourceImportStats = {
    source: "hgnc",
    processed: 0,
    accepted: 0,
    updated: 0,
    duplicated: 0,
    rejected: 0,
    errors: [],
  };

  // Read checkpoint
  const [cp] = await sql`
    SELECT * FROM genomics.ingestion_checkpoints
    WHERE job_id = ${jobId} AND stage = ${stage}
  `;

  let cursorOffset = cp?.last_cursor ? parseInt(cp.last_cursor, 10) : 0;
  let batchIndex = cp?.batch_index || 0;
  if (cp?.checkpoint_data) {
    stats.accepted = cp.checkpoint_data.accepted || 0;
    stats.updated = cp.checkpoint_data.updated || 0;
    stats.duplicated = cp.checkpoint_data.duplicated || 0;
    stats.rejected = cp.checkpoint_data.rejected || 0;
  }

  // Fetch approved index
  const indexRes = await hgnc.fetchApprovedBatch(cursorOffset, Math.min(batchSize, targetCount - stats.processed));
  const candidateItems = indexRes.items;

  if (candidateItems.length === 0) {
    console.log(`[HGNC] No items returned from cursor ${cursorOffset}.`);
    return stats;
  }

  console.log(`[HGNC] Resuming from cursor ${cursorOffset}. Found ${candidateItems.length} genes to process in batch #${batchIndex + 1}.`);

  for (let i = 0; i < candidateItems.length; i += batchSize) {
    if (stats.processed >= targetCount) break;

    const chunk = candidateItems.slice(i, i + batchSize);
    for (const item of chunk) {
      if (stats.processed >= targetCount) break;
      stats.processed++;

      try {
        // Fetch full official gene record
        const geneRec = await hgnc.getGeneByHgncId(item.hgncId);
        if (!geneRec || !geneRec.symbol || !geneRec.name) {
          stats.rejected++;
          stats.errors.push(`[HGNC Rejected] Missing required gene fields for ${item.hgncId} (${item.symbol})`);
          continue;
        }

        // Deduplication check
        const [existing] = await sql`
          SELECT id, version_lock, name, entrez_gene_id, ensembl_gene_id, omim_id, is_published, review_status
          FROM genomics.genes
          WHERE symbol = ${geneRec.symbol} OR (hgnc_id = ${geneRec.hgncId} AND hgnc_id IS NOT NULL)
        `;

        const sourceProvenance = {
          source_id: "hgnc",
          source_url: `https://www.genenames.org/data/gene-symbol-report/#!/hgnc_id/${geneRec.hgncId}`,
          version_tag: "HGNC-2026-11",
          retrieval_date: new Date().toISOString(),
          curated_by: "bulk_ingestion_pipeline",
        };

        if (existing) {
          // Identifier mapping & backfill
          await sql`
            UPDATE genomics.genes
            SET
              hgnc_id = COALESCE(hgnc_id, ${geneRec.hgncId}),
              entrez_gene_id = COALESCE(entrez_gene_id, ${geneRec.entrezGeneId || null}),
              ensembl_gene_id = COALESCE(ensembl_gene_id, ${geneRec.ensemblGeneId || null}),
              omim_id = COALESCE(omim_id, ${geneRec.omimId || null}),
              chromosome = CASE WHEN chromosome = 'unknown' OR chromosome IS NULL THEN ${geneRec.chromosome} ELSE chromosome END,
              updated_at = NOW()
            WHERE id = ${existing.id}
          `;
          stats.duplicated++;
          stats.updated++;
        } else {
          // New Gene Insert as Unapproved Draft
          const [inserted] = await sql`
            INSERT INTO genomics.genes (
              symbol, name, hgnc_id, entrez_gene_id, ensembl_gene_id, omim_id,
              chromosome, cytogenetic_location, gene_type, summary, source_record,
              review_status, is_published, is_quarantined, version_lock,
              source_payload_version, source_retrieval_date, created_at, updated_at
            ) VALUES (
              ${geneRec.symbol},
              ${geneRec.name},
              ${geneRec.hgncId},
              ${geneRec.entrezGeneId || null},
              ${geneRec.ensemblGeneId || null},
              ${geneRec.omimId || null},
              ${geneRec.chromosome},
              ${geneRec.chromosome},
              ${geneRec.locusGroup || "protein-coding gene"},
              ${`Approved human gene nomenclature for ${geneRec.name} (${geneRec.symbol}).`},
              ${JSON.stringify(geneRec.raw)}::jsonb,
              'source_imported',
              false,
              false,
              1,
              'HGNC-2026-11',
              NOW(),
              NOW(),
              NOW()
            )
            RETURNING id;
          `;

          // Immutable draft revision
          const contentHash = crypto
            .createHash("sha256")
            .update(JSON.stringify({ symbol: geneRec.symbol, hgnc_id: geneRec.hgncId }))
            .digest("hex");

          await sql`
            INSERT INTO genomics.record_revisions (
              entity_type, entity_id, revision_number, state, payload, provenance,
              change_summary, author_id, author_email, author_role, content_hash
            ) VALUES (
              'gene',
              ${inserted.id},
              1,
              'draft',
              ${JSON.stringify({ symbol: geneRec.symbol, name: geneRec.name, hgnc_id: geneRec.hgncId })}::jsonb,
              ${JSON.stringify(sourceProvenance)}::jsonb,
              ${`Initial bulk scientific draft revision from official HGNC: ${geneRec.symbol}`},
              'bulk_ingest_pipeline',
              'ingestion@akahelix.com',
              'curator',
              ${contentHash}
            );
          `;
          stats.accepted++;
        }
      } catch (err: any) {
        stats.rejected++;
        stats.errors.push(`[HGNC Error] Failed gene ${item.symbol}: ${err.message}`);
      }
    }

    // Save batch checkpoint
    batchIndex++;
    cursorOffset += chunk.length;
    await sql`
      INSERT INTO genomics.ingestion_checkpoints (
        job_id, stage, status, batch_index, last_cursor, records_processed, checkpoint_data, updated_at
      ) VALUES (
        ${jobId}, ${stage}, 'running', ${batchIndex}, ${String(cursorOffset)}, ${stats.processed},
        ${JSON.stringify(stats)}::jsonb, NOW()
      )
      ON CONFLICT (job_id, stage) DO UPDATE SET
        batch_index = EXCLUDED.batch_index,
        last_cursor = EXCLUDED.last_cursor,
        records_processed = EXCLUDED.records_processed,
        checkpoint_data = EXCLUDED.checkpoint_data,
        updated_at = NOW();
    `;
  }

  // Mark stage completed in checkpoints
  await sql`
    UPDATE genomics.ingestion_checkpoints
    SET status = 'completed', updated_at = NOW()
    WHERE job_id = ${jobId} AND stage = ${stage};
  `;

  return stats;
}

/**
 * MONDO Ingestion Stage with Checkpoints, Deduplication & Identifier Mapping.
 */
async function ingestMondoStage(
  sql: any,
  jobId: string,
  batchSize: number,
  targetCount: number
): Promise<SourceImportStats> {
  const stage = "mondo_diseases";
  const stats: SourceImportStats = {
    source: "mondo",
    processed: 0,
    accepted: 0,
    updated: 0,
    duplicated: 0,
    rejected: 0,
    errors: [],
  };

  const [cp] = await sql`
    SELECT * FROM genomics.ingestion_checkpoints
    WHERE job_id = ${jobId} AND stage = ${stage}
  `;

  let cursorOffset = cp?.last_cursor ? parseInt(cp.last_cursor, 10) : 0;
  let batchIndex = cp?.batch_index || 0;
  if (cp?.checkpoint_data) {
    stats.accepted = cp.checkpoint_data.accepted || 0;
    stats.updated = cp.checkpoint_data.updated || 0;
    stats.duplicated = cp.checkpoint_data.duplicated || 0;
    stats.rejected = cp.checkpoint_data.rejected || 0;
  }

  const searchRes = await mondo.searchDiseases({
    limit: Math.min(batchSize, targetCount - stats.processed),
    offset: cursorOffset,
  });

  const candidateItems = searchRes.items;
  if (candidateItems.length === 0) {
    console.log(`[MONDO] No disease items returned from offset ${cursorOffset}.`);
    return stats;
  }

  console.log(`[MONDO] Resuming from offset ${cursorOffset}. Found ${candidateItems.length} candidate diseases to process in batch #${batchIndex + 1}.`);

  for (let i = 0; i < candidateItems.length; i += batchSize) {
    if (stats.processed >= targetCount) break;

    const chunk = candidateItems.slice(i, i + batchSize);
    for (const item of chunk) {
      if (stats.processed >= targetCount) break;
      stats.processed++;

      try {
        const diseaseRec = await mondo.getDisease(item.id);
        if (!diseaseRec || !diseaseRec.name || !diseaseRec.slug) {
          stats.rejected++;
          stats.errors.push(`[MONDO Rejected] Missing name or slug for ${item.id}`);
          continue;
        }

        // Deduplication check
        const [existing] = diseaseRec.omimId
          ? await sql`
              SELECT id, version_lock, name, slug, concept_id, omim_id, orpha_code, mondo_id, icd10, is_published
              FROM genomics.diseases
              WHERE mondo_id = ${diseaseRec.mondoId}
                 OR slug = ${diseaseRec.slug}
                 OR omim_id = ${diseaseRec.omimId}
            `
          : await sql`
              SELECT id, version_lock, name, slug, concept_id, omim_id, orpha_code, mondo_id, icd10, is_published
              FROM genomics.diseases
              WHERE mondo_id = ${diseaseRec.mondoId}
                 OR slug = ${diseaseRec.slug}
            `;

        const sourceProvenance = {
          source_id: "mondo",
          source_url: `http://purl.obolibrary.org/obo/${diseaseRec.mondoId.replace(":", "_")}`,
          version_tag: "MONDO-v2026-11-03",
          retrieval_date: new Date().toISOString(),
          curated_by: "bulk_ingestion_pipeline",
        };

        if (existing) {
          // Identifier mapping & backfill
          await sql`
            UPDATE genomics.diseases
            SET
              mondo_id = COALESCE(mondo_id, ${diseaseRec.mondoId}),
              concept_id = COALESCE(concept_id, ${diseaseRec.conceptId || null}),
              omim_id = COALESCE(omim_id, ${diseaseRec.omimId || null}),
              orpha_code = COALESCE(orpha_code, ${diseaseRec.orphaCode || null}),
              icd10 = COALESCE(icd10, ${diseaseRec.icd10 || null}),
              inheritance_mode = COALESCE(inheritance_mode, ${diseaseRec.inheritanceMode || null}),
              updated_at = NOW()
            WHERE id = ${existing.id}
          `;
          stats.duplicated++;
          stats.updated++;
        } else {
          // Ensure deterministic slug does not collide
          let finalSlug = diseaseRec.slug;
          const [slugExists] = await sql`SELECT id FROM genomics.diseases WHERE slug = ${finalSlug}`;
          if (slugExists) {
            finalSlug = `${diseaseRec.slug}-${diseaseRec.mondoId.replace(":", "").toLowerCase()}`;
          }

          const [inserted] = await sql`
            INSERT INTO genomics.diseases (
              slug, name, mondo_id, concept_id, omim_id, orpha_code, icd10,
              inheritance_mode, definition, curated_summary, source_record,
              clinical_synopsis, review_status, is_published, is_quarantined,
              version_lock, source_payload_version, source_retrieval_date,
              diagnostic_procedures, clinical_biochemical_findings, treatment_management,
              created_at, updated_at
            ) VALUES (
              ${finalSlug},
              ${diseaseRec.name},
              ${diseaseRec.mondoId},
              ${diseaseRec.conceptId || null},
              ${diseaseRec.omimId || null},
              ${diseaseRec.orphaCode || null},
              ${diseaseRec.icd10 || null},
              ${diseaseRec.inheritanceMode || "Unknown"},
              ${diseaseRec.definition || `Authoritative ontology disease classification for ${diseaseRec.name}.`},
              ${`Imported from Monarch Disease Ontology (${diseaseRec.mondoId}).`},
              ${JSON.stringify(diseaseRec.raw)}::jsonb,
              '{}'::jsonb,
              'source_imported',
              false,
              false,
              1,
              'MONDO-v2026-11-03',
              NOW(),
              '[]'::jsonb,
              '[]'::jsonb,
              '{}'::jsonb,
              NOW(),
              NOW()
            )
            RETURNING id;
          `;

          // Immutable draft revision
          const contentHash = crypto
            .createHash("sha256")
            .update(JSON.stringify({ slug: finalSlug, mondo_id: diseaseRec.mondoId }))
            .digest("hex");

          await sql`
            INSERT INTO genomics.record_revisions (
              entity_type, entity_id, revision_number, state, payload, provenance,
              change_summary, author_id, author_email, author_role, content_hash
            ) VALUES (
              'disease',
              ${inserted.id},
              1,
              'draft',
              ${JSON.stringify({ slug: finalSlug, name: diseaseRec.name, mondo_id: diseaseRec.mondoId })}::jsonb,
              ${JSON.stringify(sourceProvenance)}::jsonb,
              ${`Initial bulk scientific draft revision from official MONDO: ${diseaseRec.name}`},
              'bulk_ingest_pipeline',
              'ingestion@akahelix.com',
              'curator',
              ${contentHash}
            );
          `;
          stats.accepted++;
        }
      } catch (err: any) {
        stats.rejected++;
        stats.errors.push(`[MONDO Error] Failed disease ${item.id}: ${err.message}`);
      }
    }

    batchIndex++;
    cursorOffset += chunk.length;
    await sql`
      INSERT INTO genomics.ingestion_checkpoints (
        job_id, stage, status, batch_index, last_cursor, records_processed, checkpoint_data, updated_at
      ) VALUES (
        ${jobId}, ${stage}, 'running', ${batchIndex}, ${String(cursorOffset)}, ${stats.processed},
        ${JSON.stringify(stats)}::jsonb, NOW()
      )
      ON CONFLICT (job_id, stage) DO UPDATE SET
        batch_index = EXCLUDED.batch_index,
        last_cursor = EXCLUDED.last_cursor,
        records_processed = EXCLUDED.records_processed,
        checkpoint_data = EXCLUDED.checkpoint_data,
        updated_at = NOW();
    `;
  }

  await sql`
    UPDATE genomics.ingestion_checkpoints
    SET status = 'completed', updated_at = NOW()
    WHERE job_id = ${jobId} AND stage = ${stage};
  `;

  return stats;
}

/**
 * HPO Ingestion Stage with Checkpoints, Deduplication & Identifier Mapping.
 */
async function ingestHpoStage(
  sql: any,
  jobId: string,
  batchSize: number,
  targetCount: number
): Promise<SourceImportStats> {
  const stage = "hpo_phenotypes";
  const stats: SourceImportStats = {
    source: "hpo",
    processed: 0,
    accepted: 0,
    updated: 0,
    duplicated: 0,
    rejected: 0,
    errors: [],
  };

  const [cp] = await sql`
    SELECT * FROM genomics.ingestion_checkpoints
    WHERE job_id = ${jobId} AND stage = ${stage}
  `;

  let batchIndex = cp?.batch_index || 0;
  let cursorOffset = cp?.last_cursor ? parseInt(cp.last_cursor, 10) : 0;
  if (cp?.checkpoint_data) {
    stats.accepted = cp.checkpoint_data.accepted || 0;
    stats.updated = cp.checkpoint_data.updated || 0;
    stats.duplicated = cp.checkpoint_data.duplicated || 0;
    stats.rejected = cp.checkpoint_data.rejected || 0;
  }

  // Clinical domains to harvest comprehensive phenotype abnormalities
  const phenotypeDomains = [
    "cardiac",
    "neurological",
    "metabolic",
    "muscular",
    "skeletal",
    "hematologic",
    "renal",
    "immune",
    "ocular",
    "endocrine",
    "respiratory",
    "gastrointestinal",
  ];

  const domainIndex = cursorOffset % phenotypeDomains.length;
  const currentDomain = phenotypeDomains[domainIndex];

  console.log(`[HPO] Querying phenotypic domain: '${currentDomain}' (batch #${batchIndex + 1})...`);
  const terms = await hpo.searchTerms(currentDomain);

  for (const t of terms) {
    if (stats.processed >= targetCount) break;
    stats.processed++;

    try {
      if (!t.hpoId || !t.name || !t.hpoId.startsWith("HP:")) {
        stats.rejected++;
        stats.errors.push(`[HPO Rejected] Invalid term or HPO ID: ${t.hpoId}`);
        continue;
      }

      // Deduplication check
      const [existing] = await sql`
        SELECT id, version_lock, term, definition, is_published
        FROM genomics.phenotypes
        WHERE hpo_id = ${t.hpoId}
      `;

      const sourceProvenance = {
        source_id: "hpo",
        source_url: `https://hpo.jax.org/app/browse/term/${t.hpoId}`,
        version_tag: "HPO-v2026-09-01",
        retrieval_date: new Date().toISOString(),
        curated_by: "bulk_ingestion_pipeline",
      };

      if (existing) {
        // Backfill definition if missing
        if (!existing.definition && t.definition) {
          await sql`
            UPDATE genomics.phenotypes
            SET definition = ${t.definition}, updated_at = NOW()
            WHERE id = ${existing.id}
          `;
          stats.updated++;
        }
        stats.duplicated++;
      } else {
        const [inserted] = await sql`
          INSERT INTO genomics.phenotypes (
            hpo_id, term, definition, review_status, is_published,
            is_quarantined, version_lock, created_at, updated_at
          ) VALUES (
            ${t.hpoId},
            ${t.name},
            ${t.definition || "Standardized Human Phenotype Ontology clinical term."},
            'source_imported',
            false,
            false,
            1,
            NOW(),
            NOW()
          )
          RETURNING id;
        `;

        const contentHash = crypto
          .createHash("sha256")
          .update(JSON.stringify({ hpo_id: t.hpoId, term: t.name }))
          .digest("hex");

        await sql`
          INSERT INTO genomics.record_revisions (
            entity_type, entity_id, revision_number, state, payload, provenance,
            change_summary, author_id, author_email, author_role, content_hash
          ) VALUES (
            'phenotype',
            ${inserted.id},
            1,
            'draft',
            ${JSON.stringify({ hpo_id: t.hpoId, term: t.name, definition: t.definition })}::jsonb,
            ${JSON.stringify(sourceProvenance)}::jsonb,
            ${`Initial bulk scientific draft revision from official HPO: ${t.name} (${t.hpoId})`},
            'bulk_ingest_pipeline',
            'ingestion@akahelix.com',
            'curator',
            ${contentHash}
          );
        `;
        stats.accepted++;
      }
    } catch (err: any) {
      stats.rejected++;
      stats.errors.push(`[HPO Error] Failed term ${t.hpoId}: ${err.message}`);
    }
  }

  batchIndex++;
  cursorOffset++;
  await sql`
    INSERT INTO genomics.ingestion_checkpoints (
      job_id, stage, status, batch_index, last_cursor, records_processed, checkpoint_data, updated_at
    ) VALUES (
      ${jobId}, ${stage}, 'completed', ${batchIndex}, ${String(cursorOffset)}, ${stats.processed},
      ${JSON.stringify(stats)}::jsonb, NOW()
    )
    ON CONFLICT (job_id, stage) DO UPDATE SET
      batch_index = EXCLUDED.batch_index,
      last_cursor = EXCLUDED.last_cursor,
      records_processed = EXCLUDED.records_processed,
      checkpoint_data = EXCLUDED.checkpoint_data,
      status = 'completed',
      updated_at = NOW();
  `;

  return stats;
}
