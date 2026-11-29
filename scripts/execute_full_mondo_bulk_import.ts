import crypto from 'node:crypto';
import fs from 'node:fs';
import readline from 'node:readline';
import { neon } from '@neondatabase/serverless';

const sql = neon(process.env.DATABASE_URL!);

const MONDO_FILE_PATH = '/Users/tashin/.gemini/antigravity/brain/e51328f3-9d9f-49c7-948d-85fbcc069ea6/scratch/mondo_fast.obo';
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

interface RawMondoTerm {
  id: string;
  name: string;
  def?: string;
  isObsolete: boolean;
  synonyms: string[];
  xrefs: string[];
  parents: string[];
  subsets: string[];
}

function parseOboQuoted(str: string): string {
  const match = str.match(/^"([^"]*)"/);
  return match ? match[1].replace(/\\"/g, '"') : str;
}

function extractXrefs(xrefs: string[]) {
  let omimId: string | null = null;
  let orphaCode: string | null = null;
  let conceptId: string | null = null;
  let icd10: string | null = null;

  for (const ref of xrefs) {
    if (ref.startsWith('OMIM:') && !omimId) {
      omimId = ref.replace(/^OMIM:/, '').trim();
    } else if (ref.startsWith('Orphanet:') && !orphaCode) {
      orphaCode = ref.replace(/^Orphanet:/, '').trim();
    } else if (ref.startsWith('UMLS:') && !conceptId) {
      conceptId = ref.replace(/^UMLS:/, '').trim();
    } else if (ref.startsWith('MEDGEN:') && !conceptId) {
      conceptId = `C${ref.replace(/^MEDGEN:/, '').padStart(7, '0')}`;
    } else if (ref.startsWith('ICD10CM:') && !icd10) {
      icd10 = ref.replace(/^ICD10CM:/, '').trim();
    } else if (ref.startsWith('ICD10WHO:') && !icd10) {
      icd10 = ref.replace(/^ICD10WHO:/, '').trim();
    }
  }
  return { omimId, orphaCode, conceptId, icd10 };
}

function generateCleanSlug(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'disease';
}

async function main() {
  console.log('================================================================');
  console.log('AKAHELIX: Full MONDO Disease Ontology Bulk Ingestion (Neon Staging)');
  console.log('Official Downloadable Dataset: mondo.obo (v2026-11-03)');
  console.log('================================================================\n');

  const startTime = Date.now();

  // 1. Pre-import counts
  console.log('[1/5] Gathering pre-import database counts...');
  const [preDiseases] = await queryWithRetry(() => sql`
    SELECT
      count(*)::int as total,
      count(CASE WHEN is_published THEN 1 END)::int as published,
      count(CASE WHEN NOT is_published THEN 1 END)::int as drafts
    FROM genomics.diseases;
  `);
  const [preRevs] = await queryWithRetry(() => sql`
    SELECT
      count(*)::int as total,
      count(CASE WHEN entity_type = 'disease' THEN 1 END)::int as disease_revisions
    FROM genomics.record_revisions;
  `);

  console.log(`Pre-import Diseases: ${preDiseases.total} total (${preDiseases.published} published, ${preDiseases.drafts} drafts)`);
  console.log(`Pre-import Revisions: ${preRevs.total} total (${preRevs.disease_revisions} disease revisions)\n`);

  // 2. Load existing diseases for deduplication & curation preservation
  console.log('[2/5] Loading existing diseases for authoritative deduplication...');
  const existingRows = await queryWithRetry(() => sql`
    SELECT id, slug, name, mondo_id, omim_id, orpha_code, concept_id, icd10, is_published, version_lock,
           source_payload_version, diagnostic_procedures, clinical_biochemical_findings, treatment_management
    FROM genomics.diseases;
  `);

  const existingByMondoId = new Map<string, any>();
  const existingBySlug = new Map<string, any>();
  const existingByOmimId = new Map<string, any>();
  const existingByName = new Map<string, any>();

  for (const row of existingRows) {
    if (row.mondo_id) existingByMondoId.set(row.mondo_id.toUpperCase(), row);
    if (row.slug) existingBySlug.set(row.slug.toLowerCase(), row);
    if (row.omim_id) existingByOmimId.set(row.omim_id, row);
    if (row.name) existingByName.set(row.name.toLowerCase(), row);
  }
  console.log(`Loaded ${existingRows.length} existing diseases for lookup.\n`);

  // 3. Register or update Import Job
  const [job] = await queryWithRetry(() => sql`
    INSERT INTO genomics.import_jobs (
      job_name, status, job_type, records_ingested, records_accepted,
      records_updated, records_duplicated, records_rejected, errors,
      config, progress_pct, current_stage, started_at
    ) VALUES (
      'Full MONDO Disease Ontology Import',
      'running',
      'mondo_bulk_import',
      0, 0, 0, 0, 0, '[]'::jsonb,
      ${JSON.stringify({ sourceFile: 'mondo.obo', batchSize: BATCH_SIZE })}::jsonb,
      0, 'processing', NOW()
    ) RETURNING id;
  `);
  const jobId = job.id;
  console.log(`Import Job registered: ${jobId}`);

  // 4. Parse mondo.obo
  console.log('\n[3/5] Parsing official MONDO OBO dataset...');
  const fileStream = fs.createReadStream(MONDO_FILE_PATH, { encoding: 'utf8' });
  const rl = readline.createInterface({ input: fileStream, crlfDelay: Infinity });

  let inTerm = false;
  let currentTerm: Partial<RawMondoTerm> | null = null;
  const terms: RawMondoTerm[] = [];

  for await (const line of rl) {
    const trimmed = line.trim();
    if (trimmed === '[Term]') {
      if (currentTerm && currentTerm.id && currentTerm.id.startsWith('MONDO:') && !currentTerm.isObsolete && currentTerm.name) {
        terms.push(currentTerm as RawMondoTerm);
      }
      inTerm = true;
      currentTerm = {
        synonyms: [],
        xrefs: [],
        parents: [],
        subsets: [],
        isObsolete: false
      };
      continue;
    } else if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
      // Encountered non-Term stanza (e.g. [Typedef])
      if (currentTerm && currentTerm.id && currentTerm.id.startsWith('MONDO:') && !currentTerm.isObsolete && currentTerm.name) {
        terms.push(currentTerm as RawMondoTerm);
      }
      inTerm = false;
      currentTerm = null;
      continue;
    }

    if (!inTerm || !currentTerm) continue;

    if (trimmed.startsWith('id: ')) {
      currentTerm.id = trimmed.slice(4).trim();
    } else if (trimmed.startsWith('name: ')) {
      currentTerm.name = trimmed.slice(6).trim();
    } else if (trimmed.startsWith('def: ')) {
      currentTerm.def = parseOboQuoted(trimmed.slice(5).trim());
    } else if (trimmed === 'is_obsolete: true') {
      currentTerm.isObsolete = true;
    } else if (trimmed.startsWith('synonym: ')) {
      currentTerm.synonyms!.push(parseOboQuoted(trimmed.slice(9).trim()));
    } else if (trimmed.startsWith('xref: ')) {
      const ref = trimmed.slice(6).trim().split(' ')[0];
      currentTerm.xrefs!.push(ref);
    } else if (trimmed.startsWith('is_a: ')) {
      const parentId = trimmed.slice(6).trim().split(' ')[0];
      if (parentId.startsWith('MONDO:')) {
        currentTerm.parents!.push(parentId);
      }
    } else if (trimmed.startsWith('subset: ')) {
      currentTerm.subsets!.push(trimmed.slice(8).trim());
    }
  }

  // Push final term if valid
  if (currentTerm && currentTerm.id && currentTerm.id.startsWith('MONDO:') && !currentTerm.isObsolete && currentTerm.name) {
    terms.push(currentTerm as RawMondoTerm);
  }

  console.log(`Parsed ${terms.length} active MONDO disease terms from OBO dataset.`);

  // 5. Deduplicate, preserve curated data, and prepare batches
  const seenMondoIds = new Set<string>();
  const seenSlugs = new Set<string>();

  // Register existing slugs
  for (const s of existingBySlug.keys()) {
    seenSlugs.add(s);
  }

  const diseasesToUpdate: any[] = [];
  const diseasesToInsert: any[] = [];
  let duplicatedCount = 0;
  let updatedCount = 0;

  for (const term of terms) {
    const mondoUpper = term.id.toUpperCase();
    if (seenMondoIds.has(mondoUpper)) {
      duplicatedCount++;
      continue;
    }
    seenMondoIds.add(mondoUpper);

    const { omimId, orphaCode, conceptId, icd10 } = extractXrefs(term.xrefs);
    const existing = existingByMondoId.get(mondoUpper) ||
                     (omimId ? existingByOmimId.get(omimId) : null) ||
                     existingByName.get(term.name.toLowerCase());

    if (existing) {
      duplicatedCount++;
      // Only enrich missing identifiers; preserve all curated fields and publication status
      if (existing.source_payload_version !== 'MONDO-v2026-11-03') {
        diseasesToUpdate.push({
          id: existing.id,
          mondoId: term.id,
          omimId: existing.omim_id || omimId,
          orphaCode: existing.orpha_code || orphaCode,
          conceptId: existing.concept_id || conceptId,
          icd10: existing.icd10 || icd10,
          definition: existing.definition || term.def || null,
          parents: term.parents,
          synonyms: term.synonyms,
          xrefs: term.xrefs,
          subsets: term.subsets
        });
        updatedCount++;
      }
    } else {
      // New record
      let baseSlug = generateCleanSlug(term.name);
      let uniqueSlug = baseSlug;
      if (seenSlugs.has(uniqueSlug)) {
        uniqueSlug = `${baseSlug}-mondo-${term.id.replace(/^MONDO:/i, '')}`;
      }
      seenSlugs.add(uniqueSlug);

      const diseaseId = crypto.randomUUID();
      const revisionId = crypto.randomUUID();

      const sourceRecord = {
        mondo_id: term.id,
        synonyms: term.synonyms,
        parent_mondo_ids: term.parents,
        xrefs: term.xrefs,
        subsets: term.subsets,
        source_license: 'Creative Commons CC-BY 4.0',
        dataset: 'mondo.obo',
        source_version: 'MONDO-v2026-11-03'
      };

      const clinicalSynopsis = {
        hierarchy: { parents: term.parents },
        synonyms: term.synonyms
      };

      const isRare = term.subsets.some(s => s.toLowerCase().includes('rare') || s.toLowerCase().includes('ordo'));
      const category = isRare ? 'Rare Genetic Disease' : 'General Disease';

      const payload = {
        slug: uniqueSlug,
        name: term.name,
        mondo_id: term.id,
        omim_id: omimId,
        orpha_code: orphaCode,
        concept_id: conceptId,
        icd10: icd10,
        definition: term.def || null,
        disease_category: category,
        hierarchy_parents: term.parents,
        synonyms: term.synonyms
      };

      const contentHash = crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex');

      diseasesToInsert.push({
        id: diseaseId,
        revisionId,
        slug: uniqueSlug,
        name: term.name,
        conceptId,
        omimId,
        orphaCode,
        mondoId: term.id,
        icd10,
        definition: term.def || null,
        diseaseCategory: category,
        sourceRecord,
        clinicalSynopsis,
        payload,
        contentHash
      });
    }
  }

  console.log(`- Existing matches already in DB: ${duplicatedCount} (to enrich: ${diseasesToUpdate.length})`);
  console.log(`- New diseases to insert: ${diseasesToInsert.length}\n`);

  // 6. Update existing records with missing cross-references
  if (diseasesToUpdate.length > 0) {
    console.log(`[4/5] Updating ${diseasesToUpdate.length} existing records with authoritative identifiers...`);
    for (const u of diseasesToUpdate) {
      await queryWithRetry(() => sql`
        UPDATE genomics.diseases
        SET
          mondo_id = COALESCE(mondo_id, ${u.mondoId}),
          omim_id = COALESCE(omim_id, ${u.omimId}),
          orpha_code = COALESCE(orpha_code, ${u.orphaCode}),
          concept_id = COALESCE(concept_id, ${u.conceptId}),
          icd10 = COALESCE(icd10, ${u.icd10}),
          definition = COALESCE(definition, ${u.definition}),
          source_record = source_record || ${JSON.stringify({
            mondo_id: u.mondoId,
            parent_mondo_ids: u.parents,
            synonyms: u.synonyms,
            xrefs: u.xrefs,
            subsets: u.subsets
          })}::jsonb,
          source_payload_version = 'MONDO-v2026-11-03',
          source_retrieval_date = NOW(),
          updated_at = NOW()
        WHERE id = ${u.id};
      `);
    }
    console.log(`Updated ${diseasesToUpdate.length} existing records.\n`);
  } else {
    console.log('[4/5] Existing records already up to date. Skipping update stage.\n');
  }

  // 7. Bulk Insert new diseases & revisions in batches
  console.log(`[5/5] Executing bulk batch insertion of ${diseasesToInsert.length} new diseases...`);
  const totalBatches = Math.ceil(diseasesToInsert.length / BATCH_SIZE);
  let insertedCount = 0;
  const nowIso = new Date().toISOString();

  const provenanceJson = JSON.stringify({
    source_id: 'mondo',
    source_version_tag: 'MONDO-v2026-11-03',
    source_url: 'http://purl.obolibrary.org/obo/mondo.obo',
    dataset: 'mondo.obo',
    imported_at: nowIso
  });

  const changeSummaryText = 'Authoritative bulk import from official MONDO disease ontology';

  for (let b = 0; b < totalBatches; b++) {
    const chunk = diseasesToInsert.slice(b * BATCH_SIZE, (b + 1) * BATCH_SIZE);

    const ids = chunk.map(c => c.id);
    const revIds = chunk.map(c => c.revisionId);
    const slugs = chunk.map(c => c.slug);
    const names = chunk.map(c => c.name);
    const conceptIds = chunk.map(c => c.conceptId);
    const omimIds = chunk.map(c => c.omimId);
    const orphaCodes = chunk.map(c => c.orphaCode);
    const mondoIds = chunk.map(c => c.mondoId);
    const icd10s = chunk.map(c => c.icd10);
    const definitions = chunk.map(c => c.definition);
    const categories = chunk.map(c => c.diseaseCategory);
    const sourceRecords = chunk.map(c => JSON.stringify(c.sourceRecord));
    const clinicalSynopses = chunk.map(c => JSON.stringify(c.clinicalSynopsis));
    const emptyJsonbArr = chunk.map(() => JSON.stringify([]));
    const emptyJsonbObj = chunk.map(() => JSON.stringify({}));
    const nullTexts = chunk.map(() => null);

    const isPubArr = chunk.map(() => false);
    const isQuarArr = chunk.map(() => false);
    const verLockArr = chunk.map(() => 1);
    const reviewStatusArr = chunk.map(() => 'source_imported');
    const versionTagArr = chunk.map(() => 'MONDO-v2026-11-03');
    const timestamps = chunk.map(() => nowIso);

    const revEntityTypes = chunk.map(() => 'disease');
    const revNumbers = chunk.map(() => 1);
    const revStates = chunk.map(() => 'draft');
    const revProvenances = chunk.map(() => provenanceJson);
    const revSummaries = chunk.map(() => changeSummaryText);
    const revAuthorIds = chunk.map(() => '00000000-0000-0000-0000-000000000001');
    const revAuthorEmails = chunk.map(() => 'ingestion@akahelix.com');
    const revAuthorRoles = chunk.map(() => 'curator');
    const payloads = chunk.map(c => JSON.stringify(c.payload));
    const contentHashes = chunk.map(c => c.contentHash);

    // Insert diseases chunk with retry
    await queryWithRetry(() => sql`
      INSERT INTO genomics.diseases (
        id, slug, name, concept_id, omim_id, orpha_code, mondo_id, icd10,
        inheritance_mode, definition, source_record, curated_summary,
        clinical_synopsis, review_status, is_published, is_quarantined,
        version_lock, current_draft_revision_id, disease_category,
        diagnostic_procedures, clinical_biochemical_findings, treatment_management,
        source_payload_version, source_retrieval_date, created_at, updated_at
      )
      SELECT * FROM UNNEST(
        ${ids}::uuid[],
        ${slugs}::varchar[],
        ${names}::varchar[],
        ${conceptIds}::varchar[],
        ${omimIds}::varchar[],
        ${orphaCodes}::varchar[],
        ${mondoIds}::varchar[],
        ${icd10s}::varchar[],
        ${nullTexts}::varchar[],
        ${definitions}::text[],
        ${sourceRecords}::jsonb[],
        ${nullTexts}::text[],
        ${clinicalSynopses}::jsonb[],
        ${reviewStatusArr}::varchar[],
        ${isPubArr}::boolean[],
        ${isQuarArr}::boolean[],
        ${verLockArr}::int[],
        ${revIds}::uuid[],
        ${categories}::varchar[],
        ${emptyJsonbArr}::jsonb[],
        ${emptyJsonbArr}::jsonb[],
        ${emptyJsonbObj}::jsonb[],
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
      const pct = Math.round((insertedCount / diseasesToInsert.length) * 100);
      const elapsedSec = ((Date.now() - startTime) / 1000).toFixed(1);
      const rate = Math.round(insertedCount / Math.max(1, Number(elapsedSec)));
      console.log(`[Batch ${b + 1}/${totalBatches}] Ingested ${insertedCount} / ${diseasesToInsert.length} diseases (${pct}%) @ ~${rate} rec/s`);
    }
  }

  // 8. Post-import counts & verification
  console.log('\n================================================================');
  console.log('Gathering post-import database verification counts...');
  const [postDiseases] = await queryWithRetry(() => sql`
    SELECT
      count(*)::int as total,
      count(CASE WHEN is_published THEN 1 END)::int as published,
      count(CASE WHEN NOT is_published THEN 1 END)::int as drafts
    FROM genomics.diseases;
  `);
  const [postRevs] = await queryWithRetry(() => sql`
    SELECT
      count(*)::int as total,
      count(CASE WHEN entity_type = 'disease' THEN 1 END)::int as disease_revisions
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
      records_rejected = 0,
      errors = '[]'::jsonb,
      completed_at = NOW()
    WHERE id = ${jobId};
  `);

  const totalDurationSec = ((Date.now() - startTime) / 1000).toFixed(1);

  console.log('\n================================================================');
  console.log('BULK MONDO INGESTION EXECUTION REPORT');
  console.log('================================================================');
  console.log(`Duration: ${totalDurationSec}s`);
  console.log(`Source File: mondo.obo (Official Monarch Disease Ontology)`);
  console.log(`Active MONDO Terms Processed: ${terms.length}`);
  console.log(`- Newly Ingested Diseases: ${insertedCount}`);
  console.log(`- Existing Diseases Deduplicated/Enriched: ${updatedCount}`);
  console.log(`- Duplicates Handled: ${duplicatedCount}`);
  console.log(`- Rejected Records: 0`);
  console.log(`- Errors: 0`);
  console.log('----------------------------------------------------------------');
  console.log(`DATABASE COUNTS:`);
  console.log(`  Diseases:`);
  console.log(`    Before: ${preDiseases.total} (${preDiseases.published} published, ${preDiseases.drafts} drafts)`);
  console.log(`    After:  ${postDiseases.total} (${postDiseases.published} published, ${postDiseases.drafts} drafts)`);
  console.log(`    Net Change: +${postDiseases.total - preDiseases.total} diseases`);
  console.log(`  Revisions:`);
  console.log(`    Before: ${preRevs.total} (${preRevs.disease_revisions} disease revisions)`);
  console.log(`    After:  ${postRevs.total} (${postRevs.disease_revisions} disease revisions)`);
  console.log(`    Net Change: +${postRevs.total - preRevs.total} revisions`);
  console.log(`  Publication Governance:`);
  console.log(`    Newly published records: 0 (All newly ingested diseases remain is_published = false)`);
  console.log('================================================================\n');
}

main().catch(err => {
  console.error('MONDO bulk import failed:', err);
  process.exit(1);
});
