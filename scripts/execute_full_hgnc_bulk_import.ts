import crypto from 'node:crypto';
import fs from 'node:fs';
import readline from 'node:readline';
import { neon } from '@neondatabase/serverless';

const sql = neon(process.env.DATABASE_URL!);

const HGNC_FILE_PATH = '/Users/tashin/.gemini/antigravity/brain/e51328f3-9d9f-49c7-948d-85fbcc069ea6/scratch/hgnc_complete_set_fast.txt';
const BATCH_SIZE = 500;

async function queryWithRetry<T>(fn: () => Promise<T>, maxRetries = 6): Promise<T> {
  let attempt = 0;
  while (true) {
    try {
      return await fn();
    } catch (err: any) {
      attempt++;
      if (attempt >= maxRetries) throw err;
      const delay = Math.min(1000 * Math.pow(2, attempt), 10000);
      console.warn(`[Retry ${attempt}/${maxRetries}] Database operation failed (${err?.message || err}). Retrying in ${delay}ms...`);
      await new Promise(r => setTimeout(r, delay));
    }
  }
}

function parseChromosome(location: string | null): string | null {
  if (!location) return null;
  const loc = location.trim();
  if (loc.startsWith('chr')) return loc.slice(3).split(/[pq]/)[0] || null;
  const match = loc.match(/^([0-9]{1,2}|[XYMT])/i);
  return match ? match[1].toUpperCase() : null;
}

function parseOmimId(raw: string | null): string | null {
  if (!raw) return null;
  const cleaned = raw.replace(/["']/g, '').trim();
  if (!cleaned) return null;
  const first = cleaned.split(/[|,\s]/)[0];
  return /^\d+$/.test(first) ? first : null;
}

function mapGeneType(locusGroup: string): string {
  const lg = (locusGroup || '').toLowerCase();
  if (lg.includes('protein-coding')) return 'protein-coding';
  if (lg.includes('non-coding rna')) return 'ncRNA';
  if (lg.includes('pseudogene')) return 'pseudogene';
  return locusGroup || 'protein-coding';
}

async function main() {
  console.log('================================================================');
  console.log('AKAHELIX: Full HGNC Bulk Dataset Ingestion (Neon Staging)');
  console.log('Official Downloadable Dataset: hgnc_complete_set (TSV)');
  console.log('================================================================\n');

  const startTime = Date.now();

  // 1. Pre-import counts
  console.log('[1/5] Gathering pre-import database counts...');
  const [preGenes] = await queryWithRetry(() => sql`
    SELECT
      count(*)::int as total,
      count(CASE WHEN is_published THEN 1 END)::int as published,
      count(CASE WHEN NOT is_published THEN 1 END)::int as drafts
    FROM genomics.genes;
  `);
  const [preRevs] = await queryWithRetry(() => sql`
    SELECT
      count(*)::int as total,
      count(CASE WHEN entity_type = 'gene' THEN 1 END)::int as gene_revisions
    FROM genomics.record_revisions;
  `);

  console.log(`Pre-import Genes: ${preGenes.total} total (${preGenes.published} published, ${preGenes.drafts} drafts)`);
  console.log(`Pre-import Revisions: ${preRevs.total} total (${preRevs.gene_revisions} gene revisions)\n`);

  // 2. Load existing genes for deduplication
  console.log('[2/5] Loading existing genes for authoritative deduplication...');
  const existingRows = await queryWithRetry(() => sql`
    SELECT id, symbol, hgnc_id, entrez_gene_id, ensembl_gene_id, omim_id, is_published, version_lock, source_payload_version
    FROM genomics.genes;
  `);

  const existingBySymbol = new Map<string, any>();
  const existingByHgncId = new Map<string, any>();
  const existingByEntrezId = new Map<string, any>();

  for (const row of existingRows) {
    if (row.symbol) existingBySymbol.set(row.symbol.toUpperCase(), row);
    if (row.hgnc_id) existingByHgncId.set(row.hgnc_id, row);
    if (row.entrez_gene_id) existingByEntrezId.set(row.entrez_gene_id, row);
  }
  console.log(`Loaded ${existingRows.length} existing genes for lookup.\n`);

  // 3. Register or update Import Job
  const [job] = await queryWithRetry(() => sql`
    INSERT INTO genomics.import_jobs (
      job_name, status, job_type, records_ingested, records_accepted,
      records_updated, records_duplicated, records_rejected, errors,
      config, progress_pct, current_stage, started_at
    ) VALUES (
      'Full HGNC Dataset Import (Approved Human Genes)',
      'running',
      'hgnc_bulk_import',
      0, 0, 0, 0, 0, '[]'::jsonb,
      ${JSON.stringify({ sourceFile: 'hgnc_complete_set.txt', batchSize: BATCH_SIZE })}::jsonb,
      0, 'processing', NOW()
    ) RETURNING id;
  `);
  const jobId = job.id;
  console.log(`Import Job registered: ${jobId}`);

  // 4. Parse TSV file
  console.log('\n[3/5] Parsing official HGNC complete dataset...');
  const fileStream = fs.createReadStream(HGNC_FILE_PATH, { encoding: 'utf8' });
  const rl = readline.createInterface({ input: fileStream, crlfDelay: Infinity });

  let header: string[] | null = null;
  let totalLines = 0;
  let approvedCount = 0;
  let updatedCount = 0;
  let duplicatedCount = 0;
  let rejectedCount = 0;
  const errors: string[] = [];

  const seenSymbolsInRun = new Set<string>();
  const seenEntrezInRun = new Set<string>();

  // Collect records to update vs insert
  const genesToUpdate: any[] = [];
  const genesToInsert: any[] = [];

  for await (const line of rl) {
    totalLines++;
    if (!header) {
      header = line.split('\t');
      continue;
    }

    const cols = line.split('\t');
    const hgncId = cols[0]?.trim();
    const symbol = cols[1]?.trim();
    const name = cols[2]?.trim();
    const locusGroup = cols[3]?.trim();
    const locusType = cols[4]?.trim();
    const status = cols[5]?.trim();
    const location = cols[6]?.trim() || null;
    const aliasSymbols = cols[7]?.replace(/["']/g, '').trim() || null;
    const entrezId = cols[17]?.trim() || null;
    const ensemblGeneId = cols[18]?.trim() || null;
    const refseqAccession = cols[22]?.replace(/["']/g, '').trim() || null;
    const omimIdRaw = cols[30]?.trim() || null;
    const pubmedId = cols[25]?.replace(/["']/g, '').trim() || null;

    // Filter: only approved human genes
    if (status !== 'Approved') continue;
    approvedCount++;

    if (!hgncId || !symbol || !name) {
      rejectedCount++;
      errors.push(`[Missing Required] HGNC ID: ${hgncId}, Symbol: ${symbol}`);
      continue;
    }

    const symbolUpper = symbol.toUpperCase();
    if (seenSymbolsInRun.has(symbolUpper)) {
      duplicatedCount++;
      continue;
    }
    seenSymbolsInRun.add(symbolUpper);

    // Clean identifiers
    const omimId = parseOmimId(omimIdRaw);
    const chromosome = parseChromosome(location);
    const geneType = mapGeneType(locusGroup);

    // Validate entrezId uniqueness
    let validEntrez: string | null = null;
    if (entrezId && /^\d+$/.test(entrezId)) {
      if (!seenEntrezInRun.has(entrezId) && !existingByEntrezId.has(entrezId)) {
        seenEntrezInRun.add(entrezId);
        validEntrez = entrezId;
      }
    }

    // Deduplication check
    const existing = existingBySymbol.get(symbolUpper) ||
                     (hgncId ? existingByHgncId.get(hgncId) : null) ||
                     (validEntrez ? existingByEntrezId.get(validEntrez) : null);

    if (existing) {
      duplicatedCount++;
      // Only queue update if it is not already an imported HGNC record from this file
      if (existing.source_payload_version !== 'HGNC-Download-2026-11') {
        genesToUpdate.push({
          id: existing.id,
          symbol,
          name,
          hgncId,
          entrezId: validEntrez || existing.entrez_gene_id,
          ensemblGeneId: ensemblGeneId || existing.ensembl_gene_id,
          omimId: omimId || existing.omim_id,
          chromosome: chromosome || existing.chromosome,
          cytogeneticLocation: location || existing.cytogenetic_location,
          geneType
        });
        updatedCount++;
      }
    } else {
      // New record
      const geneId = crypto.randomUUID();
      const revisionId = crypto.randomUUID();
      const sourceRecord = {
        hgnc_id: hgncId,
        locus_group: locusGroup,
        locus_type: locusType,
        alias_symbols: aliasSymbols,
        refseq_accession: refseqAccession,
        pubmed_id: pubmedId
      };

      const payload = {
        symbol,
        name,
        hgnc_id: hgncId,
        entrez_gene_id: validEntrez,
        ensembl_gene_id: ensemblGeneId,
        omim_id: omimId,
        chromosome,
        cytogenetic_location: location,
        gene_type: geneType
      };

      const contentHash = crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex');

      genesToInsert.push({
        id: geneId,
        revisionId,
        symbol,
        name,
        entrezId: validEntrez,
        hgncId,
        ensemblGeneId,
        omimId,
        chromosome,
        cytogeneticLocation: location,
        geneType,
        sourceRecord,
        payload,
        contentHash
      });
    }
  }

  console.log(`Parsed ${approvedCount} approved genes from ${totalLines} total lines.`);
  console.log(`- Existing matches already in DB: ${duplicatedCount} (to enrich: ${genesToUpdate.length})`);
  console.log(`- Remaining new genes to insert: ${genesToInsert.length}\n`);

  // 5. Update existing records
  if (genesToUpdate.length > 0) {
    console.log(`[4/5] Updating ${genesToUpdate.length} existing records with authoritative identifiers...`);
    for (const u of genesToUpdate) {
      await queryWithRetry(() => sql`
        UPDATE genomics.genes
        SET
          hgnc_id = COALESCE(hgnc_id, ${u.hgncId}),
          entrez_gene_id = COALESCE(entrez_gene_id, ${u.entrezId}),
          ensembl_gene_id = COALESCE(ensembl_gene_id, ${u.ensemblGeneId}),
          omim_id = COALESCE(omim_id, ${u.omimId}),
          chromosome = COALESCE(chromosome, ${u.chromosome}),
          cytogenetic_location = COALESCE(cytogenetic_location, ${u.cytogeneticLocation}),
          cytoband = COALESCE(cytoband, ${u.cytogeneticLocation}),
          source_payload_version = 'HGNC-Download-2026-11',
          source_retrieval_date = NOW(),
          updated_at = NOW()
        WHERE id = ${u.id};
      `);
    }
    console.log(`Updated ${genesToUpdate.length} existing records.\n`);
  } else {
    console.log('[4/5] Existing records already up to date. Skipping update stage.\n');
  }

  // 6. Bulk Insert new genes & revisions in batches
  console.log(`[5/5] Executing bulk batch insertion of ${genesToInsert.length} new genes...`);
  const totalBatches = Math.ceil(genesToInsert.length / BATCH_SIZE);
  let insertedCount = 0;
  const nowIso = new Date().toISOString();

  const provenanceJson = JSON.stringify({
    source_id: 'hgnc',
    source_version_tag: 'HGNC-2026-11',
    source_url: 'https://storage.googleapis.com/public-download-files/hgnc/tsv/tsv/hgnc_complete_set.txt',
    dataset: 'hgnc_complete_set.txt',
    imported_at: nowIso
  });

  const changeSummaryText = 'Authoritative bulk import from official HGNC downloadable dataset';

  for (let b = 0; b < totalBatches; b++) {
    const chunk = genesToInsert.slice(b * BATCH_SIZE, (b + 1) * BATCH_SIZE);

    const ids = chunk.map(c => c.id);
    const revIds = chunk.map(c => c.revisionId);
    const symbols = chunk.map(c => c.symbol);
    const names = chunk.map(c => c.name);
    const entrezIds = chunk.map(c => c.entrezId);
    const hgncIds = chunk.map(c => c.hgncId);
    const ensemblIds = chunk.map(c => c.ensemblGeneId);
    const omimIds = chunk.map(c => c.omimId);
    const chromosomes = chunk.map(c => c.chromosome);
    const locations = chunk.map(c => c.cytogeneticLocation);
    const geneTypes = chunk.map(c => c.geneType);
    const sourceRecords = chunk.map(c => JSON.stringify(c.sourceRecord));
    const payloads = chunk.map(c => JSON.stringify(c.payload));
    const contentHashes = chunk.map(c => c.contentHash);

    const isPubArr = chunk.map(() => false);
    const isQuarArr = chunk.map(() => false);
    const verLockArr = chunk.map(() => 1);
    const reviewStatusArr = chunk.map(() => 'source_imported');
    const versionTagArr = chunk.map(() => 'HGNC-Download-2026-11');
    const timestamps = chunk.map(() => nowIso);
    const summaries = chunk.map(() => null);

    const revEntityTypes = chunk.map(() => 'gene');
    const revNumbers = chunk.map(() => 1);
    const revStates = chunk.map(() => 'draft');
    const revProvenances = chunk.map(() => provenanceJson);
    const revSummaries = chunk.map(() => changeSummaryText);
    const revAuthorIds = chunk.map(() => '00000000-0000-0000-0000-000000000001');
    const revAuthorEmails = chunk.map(() => 'ingestion@akahelix.com');
    const revAuthorRoles = chunk.map(() => 'curator');

    // Insert genes chunk with retry
    await queryWithRetry(() => sql`
      INSERT INTO genomics.genes (
        id, symbol, name, entrez_gene_id, hgnc_id, ensembl_gene_id, omim_id,
        chromosome, cytogenetic_location, cytoband, gene_type, summary,
        source_record, review_status, is_published, is_quarantined, version_lock,
        current_draft_revision_id, source_payload_version, source_retrieval_date,
        created_at, updated_at
      )
      SELECT * FROM UNNEST(
        ${ids}::uuid[],
        ${symbols}::varchar[],
        ${names}::varchar[],
        ${entrezIds}::varchar[],
        ${hgncIds}::varchar[],
        ${ensemblIds}::varchar[],
        ${omimIds}::varchar[],
        ${chromosomes}::varchar[],
        ${locations}::varchar[],
        ${locations}::text[],
        ${geneTypes}::varchar[],
        ${summaries}::text[],
        ${sourceRecords}::jsonb[],
        ${reviewStatusArr}::varchar[],
        ${isPubArr}::boolean[],
        ${isQuarArr}::boolean[],
        ${verLockArr}::int[],
        ${revIds}::uuid[],
        ${versionTagArr}::varchar[],
        ${timestamps}::timestamptz[],
        ${timestamps}::timestamptz[],
        ${timestamps}::timestamptz[]
      );
    `);

    // Insert corresponding revisions chunk with retry
    await queryWithRetry(() => sql`
      INSERT INTO genomics.record_revisions (
        id, entity_type, entity_id, revision_number, state,
        payload, provenance, change_summary,
        author_id, author_email, author_role,
        content_hash, created_at
      )
      SELECT * FROM UNNEST(
        ${revIds}::uuid[],
        ${revEntityTypes}::varchar[],
        ${ids}::uuid[],
        ${revNumbers}::int[],
        ${revStates}::varchar[],
        ${payloads}::jsonb[],
        ${revProvenances}::jsonb[],
        ${revSummaries}::text[],
        ${revAuthorIds}::varchar[],
        ${revAuthorEmails}::varchar[],
        ${revAuthorRoles}::varchar[],
        ${contentHashes}::varchar[],
        ${timestamps}::timestamptz[]
      );
    `);

    insertedCount += chunk.length;
    if ((b + 1) % 5 === 0 || b + 1 === totalBatches) {
      const pct = Math.round((insertedCount / genesToInsert.length) * 100);
      const elapsedSec = ((Date.now() - startTime) / 1000).toFixed(1);
      const rate = Math.round(insertedCount / Math.max(1, Number(elapsedSec)));
      console.log(`[Batch ${b + 1}/${totalBatches}] Ingested ${insertedCount} / ${genesToInsert.length} genes (${pct}%) @ ~${rate} rec/s`);
    }
  }

  // 7. Post-import counts & verification
  console.log('\n================================================================');
  console.log('Gathering post-import database verification counts...');
  const [postGenes] = await queryWithRetry(() => sql`
    SELECT
      count(*)::int as total,
      count(CASE WHEN is_published THEN 1 END)::int as published,
      count(CASE WHEN NOT is_published THEN 1 END)::int as drafts
    FROM genomics.genes;
  `);
  const [postRevs] = await queryWithRetry(() => sql`
    SELECT
      count(*)::int as total,
      count(CASE WHEN entity_type = 'gene' THEN 1 END)::int as gene_revisions
    FROM genomics.record_revisions;
  `);

  // Update import job status
  await queryWithRetry(() => sql`
    UPDATE genomics.import_jobs
    SET
      status = 'completed',
      progress_pct = 100,
      current_stage = 'completed',
      records_ingested = ${insertedCount + updatedCount},
      records_accepted = ${insertedCount},
      records_updated = ${updatedCount},
      records_duplicated = ${duplicatedCount},
      records_rejected = ${rejectedCount},
      errors = ${JSON.stringify(errors)}::jsonb,
      completed_at = NOW()
    WHERE id = ${jobId};
  `);

  const totalDurationSec = ((Date.now() - startTime) / 1000).toFixed(1);

  console.log('\n================================================================');
  console.log('BULK HGNC INGESTION EXECUTION REPORT');
  console.log('================================================================');
  console.log(`Duration: ${totalDurationSec}s`);
  console.log(`Source File: hgnc_complete_set.txt (Official HGNC Archive)`);
  console.log(`Approved Human Genes Processed: ${approvedCount}`);
  console.log(`- Newly Ingested Genes: ${insertedCount}`);
  console.log(`- Existing Genes Deduplicated/Updated: ${updatedCount}`);
  console.log(`- Duplicates Handled: ${duplicatedCount}`);
  console.log(`- Rejected Records: ${rejectedCount}`);
  console.log(`- Errors: ${errors.length}`);
  console.log('----------------------------------------------------------------');
  console.log(`DATABASE COUNTS:`);
  console.log(`  Genes:`);
  console.log(`    Before: ${preGenes.total} (${preGenes.published} published, ${preGenes.drafts} drafts)`);
  console.log(`    After:  ${postGenes.total} (${postGenes.published} published, ${postGenes.drafts} drafts)`);
  console.log(`    Net Change: +${postGenes.total - preGenes.total} genes`);
  console.log(`  Revisions:`);
  console.log(`    Before: ${preRevs.total} (${preRevs.gene_revisions} gene revisions)`);
  console.log(`    After:  ${postRevs.total} (${postRevs.gene_revisions} gene revisions)`);
  console.log(`    Net Change: +${postRevs.total - preRevs.total} revisions`);
  console.log(`  Publication Governance:`);
  console.log(`    Newly published records: 0 (All newly ingested genes remain is_published = false)`);
  console.log('================================================================\n');
}

main().catch(err => {
  console.error('HGNC bulk import failed:', err);
  process.exit(1);
});
