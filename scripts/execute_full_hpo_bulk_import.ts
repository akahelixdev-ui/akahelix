import crypto from 'node:crypto';
import fs from 'node:fs';
import readline from 'node:readline';
import { neon } from '@neondatabase/serverless';

const sql = neon(process.env.DATABASE_URL!);

const HP_OBO_PATH = '/Users/tashin/.gemini/antigravity/brain/e51328f3-9d9f-49c7-948d-85fbcc069ea6/scratch/hp.obo';
const HPOA_PATH = '/Users/tashin/.gemini/antigravity/brain/e51328f3-9d9f-49c7-948d-85fbcc069ea6/scratch/phenotype.hpoa';

const PHENO_BATCH_SIZE = 500;
const REL_BATCH_SIZE = 1000;

async function queryWithRetry<T>(fn: () => Promise<T>, maxRetries = 6): Promise<T> {
  let attempt = 0;
  while (true) {
    try {
      return await fn();
    } catch (err: any) {
      attempt++;
      if (attempt >= maxRetries) throw err;
      const delay = Math.min(1000 * Math.pow(2, attempt), 10000);
      console.warn(`[Retry ${attempt}/${maxRetries}] DB operation failed (${err?.message || err}). Retrying in ${delay}ms...`);
      await new Promise(r => setTimeout(r, delay));
    }
  }
}

function parseOboQuoted(str: string): string {
  const match = str.match(/^"([^"]*)"/);
  return match ? match[1].replace(/\\"/g, '"') : str;
}

interface RawHpTerm {
  id: string;
  name: string;
  def?: string;
  isObsolete: boolean;
  altIds: string[];
  synonyms: string[];
  parents: string[];
  xrefs: string[];
  subsets: string[];
}

interface AggregatedRel {
  diseaseId: string;
  phenotypeId: string;
  primaryFrequency: string | null;
  databaseId: string;
  diseaseName: string;
  qualifier: string | null;
  aspect: string;
  evidenceCodes: Set<string>;
  references: Set<string>;
  frequencies: Set<string>;
  onsets: Set<string>;
  sex: string | null;
  modifiers: Set<string>;
  biocurations: Set<string>;
}

async function main() {
  console.log('================================================================');
  console.log('AKAHELIX: Full HPO Bulk Dataset Ingestion (Neon Staging)');
  console.log('Official Datasets: hp.obo & phenotype.hpoa (v2026-09-01)');
  console.log('================================================================\n');

  const startTime = Date.now();

  // 1. Pre-import counts
  console.log('[1/6] Gathering pre-import database counts...');
  const [prePheno] = await queryWithRetry(() => sql`
    SELECT
      count(*)::int as total,
      count(CASE WHEN is_published THEN 1 END)::int as published,
      count(CASE WHEN NOT is_published THEN 1 END)::int as drafts
    FROM genomics.phenotypes;
  `);

  const [preRel] = await queryWithRetry(() => sql`
    SELECT
      count(*)::int as total,
      count(CASE WHEN is_published THEN 1 END)::int as published,
      count(CASE WHEN NOT is_published THEN 1 END)::int as drafts
    FROM genomics.disease_phenotype_relationships;
  `);

  const [preRevs] = await queryWithRetry(() => sql`
    SELECT
      count(*)::int as total,
      count(CASE WHEN entity_type = 'phenotype' THEN 1 END)::int as phenotype_revisions
    FROM genomics.record_revisions;
  `);

  console.log(`Pre-import Phenotypes: ${prePheno.total} total (${prePheno.published} published, ${prePheno.drafts} drafts)`);
  console.log(`Pre-import Relationships: ${preRel.total} total (${preRel.published} published, ${preRel.drafts} drafts)`);
  console.log(`Pre-import Revisions: ${preRevs.total} total (${preRevs.phenotype_revisions} phenotype revisions)\n`);

  // 2. Load existing diseases for mapping
  console.log('[2/6] Loading existing diseases for OMIM, Orphanet, and MONDO cross-referencing...');
  const existingDiseases = await queryWithRetry(() => sql`
    SELECT id, omim_id, orpha_code, mondo_id FROM genomics.diseases;
  `);
  console.log(`Loaded ${existingDiseases.length} staging diseases.`);

  const byOmim = new Map<string, string>();
  const byOrpha = new Map<string, string>();
  const byMondo = new Map<string, string>();

  for (const d of existingDiseases) {
    if (d.omim_id) byOmim.set(d.omim_id.trim(), d.id);
    if (d.orpha_code) byOrpha.set(d.orpha_code.trim(), d.id);
    if (d.mondo_id) byMondo.set(d.mondo_id.trim().toUpperCase(), d.id);
  }

  // Load existing phenotypes for deduplication
  const existingPhenotypes = await queryWithRetry(() => sql`
    SELECT id, hpo_id, term, definition, is_published FROM genomics.phenotypes;
  `);
  console.log(`Loaded ${existingPhenotypes.length} existing phenotypes from database.\n`);

  const phenotypeMap = new Map<string, { id: string; isPublished: boolean }>();
  for (const p of existingPhenotypes) {
    phenotypeMap.set(p.hpo_id.trim().toUpperCase(), { id: p.id, isPublished: p.is_published });
  }

  // Register import job
  const [job] = await queryWithRetry(() => sql`
    INSERT INTO genomics.import_jobs (
      job_name, status, job_type, records_ingested, records_accepted,
      records_updated, records_duplicated, records_rejected, errors,
      config, progress_pct, current_stage, started_at
    ) VALUES (
      'Full HPO Ontology and Annotations Import',
      'running',
      'hpo_bulk_import',
      0, 0, 0, 0, 0, '[]'::jsonb,
      ${JSON.stringify({ hpFile: 'hp.obo', hpoaFile: 'phenotype.hpoa' })}::jsonb,
      0, 'phenotypes_ingestion', NOW()
    ) RETURNING id;
  `);
  const jobId = job.id;
  console.log(`Import Job registered: ${jobId}\n`);

  // 3. Parse hp.obo
  console.log('[3/6] Parsing hp.obo for active phenotype terms and hierarchy relationships...');
  const hpStream = fs.createReadStream(HP_OBO_PATH, { encoding: 'utf8' });
  const hpRl = readline.createInterface({ input: hpStream, crlfDelay: Infinity });

  let inTerm = false;
  let currentTerm: Partial<RawHpTerm> | null = null;
  const rawTerms: RawHpTerm[] = [];
  const altToPrimary = new Map<string, string>();

  for await (const line of hpRl) {
    const trimmed = line.trim();
    if (trimmed === '[Term]') {
      if (currentTerm && currentTerm.id?.startsWith('HP:') && !currentTerm.isObsolete && currentTerm.name) {
        rawTerms.push(currentTerm as RawHpTerm);
        for (const alt of currentTerm.altIds || []) {
          altToPrimary.set(alt.toUpperCase(), currentTerm.id);
        }
      }
      inTerm = true;
      currentTerm = {
        altIds: [],
        synonyms: [],
        parents: [],
        xrefs: [],
        subsets: [],
        isObsolete: false
      };
      continue;
    } else if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
      if (currentTerm && currentTerm.id?.startsWith('HP:') && !currentTerm.isObsolete && currentTerm.name) {
        rawTerms.push(currentTerm as RawHpTerm);
        for (const alt of currentTerm.altIds || []) {
          altToPrimary.set(alt.toUpperCase(), currentTerm.id);
        }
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
    } else if (trimmed.startsWith('alt_id: ')) {
      currentTerm.altIds!.push(trimmed.slice(8).trim());
    } else if (trimmed.startsWith('synonym: ')) {
      currentTerm.synonyms!.push(parseOboQuoted(trimmed.slice(9).trim()));
    } else if (trimmed.startsWith('xref: ')) {
      currentTerm.xrefs!.push(trimmed.slice(6).trim().split(' ')[0]);
    } else if (trimmed.startsWith('is_a: ')) {
      const parentId = trimmed.slice(6).trim().split(' ')[0];
      if (parentId.startsWith('HP:')) {
        currentTerm.parents!.push(parentId);
      }
    } else if (trimmed.startsWith('subset: ')) {
      currentTerm.subsets!.push(trimmed.slice(8).trim());
    }
  }

  if (currentTerm && currentTerm.id?.startsWith('HP:') && !currentTerm.isObsolete && currentTerm.name) {
    rawTerms.push(currentTerm as RawHpTerm);
    for (const alt of currentTerm.altIds || []) {
      altToPrimary.set(alt.toUpperCase(), currentTerm.id);
    }
  }

  console.log(`Parsed ${rawTerms.length} active HP terms and ${altToPrimary.size} alternative IDs from hp.obo.`);

  // 4. Ingest new phenotypes and draft revisions
  const phenotypesToInsert: any[] = [];
  let existingPhenoCount = 0;

  for (const term of rawTerms) {
    const hpUpper = term.id.toUpperCase();
    if (phenotypeMap.has(hpUpper)) {
      existingPhenoCount++;
      continue;
    }

    const phenoId = crypto.randomUUID();
    const revId = crypto.randomUUID();

    phenotypeMap.set(hpUpper, { id: phenoId, isPublished: false });

    const payload = {
      hpo_id: term.id,
      term: term.name,
      definition: term.def || null,
      hierarchy_parents: term.parents,
      synonyms: term.synonyms,
      subsets: term.subsets,
      xrefs: term.xrefs
    };

    const contentHash = crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex');

    phenotypesToInsert.push({
      id: phenoId,
      revisionId: revId,
      hpoId: term.id,
      term: term.name.slice(0, 255),
      definition: term.def || null,
      payload,
      contentHash
    });
  }

  console.log(`- Existing phenotypes matched: ${existingPhenoCount}`);
  console.log(`- New phenotypes to insert: ${phenotypesToInsert.length}\n`);

  console.log('[4/6] Inserting new phenotypes and draft revisions in batches...');
  const totalPhenoBatches = Math.ceil(phenotypesToInsert.length / PHENO_BATCH_SIZE);
  const nowIso = new Date().toISOString();

  const phenoProvenance = JSON.stringify({
    source_id: 'hpo',
    dataset: 'hp.obo',
    source_version_tag: 'HPO-v2026-09-01',
    source_url: 'http://purl.obolibrary.org/obo/hp.obo',
    source_license: 'https://hpo.jax.org/app/license',
    imported_at: nowIso
  });

  const phenoChangeSummary = 'Authoritative bulk import from official Human Phenotype Ontology (hp.obo)';

  let insertedPhenoCount = 0;
  for (let b = 0; b < totalPhenoBatches; b++) {
    const chunk = phenotypesToInsert.slice(b * PHENO_BATCH_SIZE, (b + 1) * PHENO_BATCH_SIZE);

    const ids = chunk.map(c => c.id);
    const revIds = chunk.map(c => c.revisionId);
    const hpoIds = chunk.map(c => c.hpoId);
    const terms = chunk.map(c => c.term);
    const defs = chunk.map(c => c.definition);
    const revStatus = chunk.map(() => 'source_imported');
    const isPub = chunk.map(() => false);
    const isQuar = chunk.map(() => false);
    const verLock = chunk.map(() => 1);
    const nullRevIds = chunk.map(() => null);
    const timestamps = chunk.map(() => nowIso);

    const revTypes = chunk.map(() => 'phenotype');
    const revNums = chunk.map(() => 1);
    const revStates = chunk.map(() => 'draft');
    const payloads = chunk.map(c => JSON.stringify(c.payload));
    const provs = chunk.map(() => phenoProvenance);
    const summaries = chunk.map(() => phenoChangeSummary);
    const authorIds = chunk.map(() => '00000000-0000-0000-0000-000000000001');
    const authorEmails = chunk.map(() => 'ingestion@akahelix.com');
    const authorRoles = chunk.map(() => 'curator');
    const hashes = chunk.map(c => c.contentHash);

    await queryWithRetry(() => sql`
      INSERT INTO genomics.phenotypes (
        id, hpo_id, term, definition, created_at, review_status,
        is_published, is_quarantined, version_lock,
        current_draft_revision_id, published_revision_id, updated_at
      )
      SELECT * FROM UNNEST(
        ${ids}::uuid[],
        ${hpoIds}::varchar[],
        ${terms}::varchar[],
        ${defs}::text[],
        ${timestamps}::timestamptz[],
        ${revStatus}::varchar[],
        ${isPub}::boolean[],
        ${isQuar}::boolean[],
        ${verLock}::int[],
        ${revIds}::uuid[],
        ${nullRevIds}::uuid[],
        ${timestamps}::timestamptz[]
      );
    `);

    await queryWithRetry(() => sql`
      INSERT INTO genomics.record_revisions (
        id, entity_type, entity_id, revision_number, state,
        payload, provenance, change_summary,
        author_id, author_email, author_role,
        content_hash, created_at
      )
      SELECT * FROM UNNEST(
        ${revIds}::uuid[],
        ${revTypes}::varchar[],
        ${ids}::uuid[],
        ${revNums}::int[],
        ${revStates}::varchar[],
        ${payloads}::jsonb[],
        ${provs}::jsonb[],
        ${summaries}::text[],
        ${authorIds}::varchar[],
        ${authorEmails}::varchar[],
        ${authorRoles}::varchar[],
        ${hashes}::varchar[],
        ${timestamps}::timestamptz[]
      );
    `);

    insertedPhenoCount += chunk.length;
    if ((b + 1) % 10 === 0 || b + 1 === totalPhenoBatches) {
      console.log(`[Phenotypes Batch ${b + 1}/${totalPhenoBatches}] Ingested ${insertedPhenoCount} / ${phenotypesToInsert.length} phenotypes`);
    }
  }

  // 5. Parse phenotype.hpoa and map disease-phenotype relationships
  console.log('\n[5/6] Parsing phenotype.hpoa and mapping disease-phenotype relationships...');
  const existingRels = await queryWithRetry(() => sql`
    SELECT disease_id, phenotype_id, is_published FROM genomics.disease_phenotype_relationships;
  `);
  console.log(`Loaded ${existingRels.length} existing disease-phenotype relationships.`);

  const existingRelSet = new Set<string>();
  for (const r of existingRels) {
    existingRelSet.add(`${r.disease_id}|${r.phenotype_id}`);
  }

  const hpoaStream = fs.createReadStream(HPOA_PATH, { encoding: 'utf8' });
  const hpoaRl = readline.createInterface({ input: hpoaStream, crlfDelay: Infinity });

  const relAggregation = new Map<string, AggregatedRel>();
  let totalHpoaRows = 0;
  let unmappedDiseases = 0;
  let unmappedHp = 0;

  for await (const line of hpoaRl) {
    if (line.startsWith('#')) continue;
    const parts = line.split('\t');
    if (parts.length < 4) continue;
    totalHpoaRows++;

    const [dbId, diseaseName, qualifier, rawHpoId, ref, evidence, onset, frequency, sex, modifier, aspect, biocuration] = parts;

    const prefix = dbId.split(':')[0];
    const rawDiseaseCode = dbId.slice(prefix.length + 1).trim();

    let diseaseId: string | undefined;
    if (prefix === 'OMIM') diseaseId = byOmim.get(rawDiseaseCode);
    else if (prefix === 'ORPHA' || prefix === 'ORPHANET') diseaseId = byOrpha.get(rawDiseaseCode);
    else if (prefix === 'MONDO') diseaseId = byMondo.get(dbId.toUpperCase());

    if (!diseaseId) {
      unmappedDiseases++;
      continue;
    }

    let hpoUpper = rawHpoId.trim().toUpperCase();
    if (!phenotypeMap.has(hpoUpper)) {
      const primary = altToPrimary.get(hpoUpper);
      if (primary && phenotypeMap.has(primary.toUpperCase())) {
        hpoUpper = primary.toUpperCase();
      } else {
        unmappedHp++;
        continue;
      }
    }

    const phenotypeId = phenotypeMap.get(hpoUpper)!.id;
    const pairKey = `${diseaseId}|${phenotypeId}`;

    let agg = relAggregation.get(pairKey);
    if (!agg) {
      agg = {
        diseaseId,
        phenotypeId,
        primaryFrequency: frequency?.trim() ? frequency.trim().slice(0, 64) : null,
        databaseId: dbId,
        diseaseName: diseaseName || '',
        qualifier: qualifier?.trim() || null,
        aspect: aspect || 'P',
        evidenceCodes: new Set(),
        references: new Set(),
        frequencies: new Set(),
        onsets: new Set(),
        sex: sex?.trim() || null,
        modifiers: new Set(),
        biocurations: new Set()
      };
      relAggregation.set(pairKey, agg);
    }

    if (evidence?.trim()) agg.evidenceCodes.add(evidence.trim());
    if (ref?.trim()) {
      for (const r of ref.split(';')) {
        const cleanRef = r.trim();
        if (cleanRef) agg.references.add(cleanRef);
      }
    }
    if (frequency?.trim()) {
      agg.frequencies.add(frequency.trim());
      if (!agg.primaryFrequency) agg.primaryFrequency = frequency.trim().slice(0, 64);
    }
    if (onset?.trim()) agg.onsets.add(onset.trim());
    if (modifier?.trim()) agg.modifiers.add(modifier.trim());
    if (biocuration?.trim()) {
      for (const b of biocuration.split(';')) {
        const cleanBio = b.trim();
        if (cleanBio) agg.biocurations.add(cleanBio);
      }
    }
  }

  console.log(`Parsed ${totalHpoaRows} total annotation rows from phenotype.hpoa.`);
  console.log(`Aggregated into ${relAggregation.size} unique (disease, phenotype) pairs.`);
  console.log(`- Unmapped disease identifiers: ${unmappedDiseases}`);
  console.log(`- Unmapped HPO IDs: ${unmappedHp}`);

  // Deduplicate against existing DB relationships
  const relsToInsert: any[] = [];
  let existingRelsMatched = 0;

  for (const [pairKey, agg] of relAggregation.entries()) {
    if (existingRelSet.has(pairKey)) {
      existingRelsMatched++;
      continue;
    }

    const relId = crypto.randomUUID();
    const sourceEvidence = {
      source_dataset: 'phenotype.hpoa',
      source_version: '2026-09-02',
      source_url: 'http://purl.obolibrary.org/obo/hp/hpoa/phenotype.hpoa',
      source_license: 'https://hpo.jax.org/app/license',
      database_id: agg.databaseId,
      disease_name: agg.diseaseName,
      qualifier: agg.qualifier,
      aspect: agg.aspect,
      evidence_codes: Array.from(agg.evidenceCodes),
      references: Array.from(agg.references),
      frequencies: Array.from(agg.frequencies),
      onsets: Array.from(agg.onsets),
      sex: agg.sex,
      modifiers: Array.from(agg.modifiers),
      biocurations: Array.from(agg.biocurations),
      imported_at: nowIso
    };

    relsToInsert.push({
      id: relId,
      diseaseId: agg.diseaseId,
      phenotypeId: agg.phenotypeId,
      frequency: agg.primaryFrequency,
      sourceEvidence
    });
  }

  console.log(`- Existing relationships matched: ${existingRelsMatched}`);
  console.log(`- New relationships to insert: ${relsToInsert.length}\n`);

  // 6. Bulk Insert relationships in batches
  console.log(`[6/6] Executing bulk batch insertion of ${relsToInsert.length} disease-phenotype relationships...`);
  const totalRelBatches = Math.ceil(relsToInsert.length / REL_BATCH_SIZE);
  let insertedRelCount = 0;

  for (let b = 0; b < totalRelBatches; b++) {
    const chunk = relsToInsert.slice(b * REL_BATCH_SIZE, (b + 1) * REL_BATCH_SIZE);

    const ids = chunk.map(c => c.id);
    const diseaseIds = chunk.map(c => c.diseaseId);
    const phenotypeIds = chunk.map(c => c.phenotypeId);
    const freqs = chunk.map(c => c.frequency);
    const evidences = chunk.map(c => JSON.stringify(c.sourceEvidence));
    const timestamps = chunk.map(() => nowIso);
    const revStatuses = chunk.map(() => 'source_imported');
    const isPubs = chunk.map(() => false);
    const isQuars = chunk.map(() => false);
    const verLocks = chunk.map(() => 1);
    const nullUuids = chunk.map(() => null);

    await queryWithRetry(() => sql`
      INSERT INTO genomics.disease_phenotype_relationships (
        id, disease_id, phenotype_id, frequency, source_evidence,
        created_at, review_status, is_published, is_quarantined,
        version_lock, current_draft_revision_id, published_revision_id, updated_at
      )
      SELECT * FROM UNNEST(
        ${ids}::uuid[],
        ${diseaseIds}::uuid[],
        ${phenotypeIds}::uuid[],
        ${freqs}::varchar[],
        ${evidences}::jsonb[],
        ${timestamps}::timestamptz[],
        ${revStatuses}::varchar[],
        ${isPubs}::boolean[],
        ${isQuars}::boolean[],
        ${verLocks}::int[],
        ${nullUuids}::uuid[],
        ${nullUuids}::uuid[],
        ${timestamps}::timestamptz[]
      );
    `);

    insertedRelCount += chunk.length;
    if ((b + 1) % 25 === 0 || b + 1 === totalRelBatches) {
      const pct = Math.round((insertedRelCount / relsToInsert.length) * 100);
      const elapsedSec = ((Date.now() - startTime) / 1000).toFixed(1);
      const rate = Math.round(insertedRelCount / Math.max(1, Number(elapsedSec)));
      console.log(`[Relationships Batch ${b + 1}/${totalRelBatches}] Ingested ${insertedRelCount} / ${relsToInsert.length} rels (${pct}%) @ ~${rate} rec/s`);
    }
  }

  // Update import job status
  await queryWithRetry(() => sql`
    UPDATE genomics.import_jobs
    SET
      status = 'completed',
      progress_pct = 100,
      current_stage = 'completed',
      records_ingested = ${insertedPhenoCount + insertedRelCount},
      records_accepted = ${insertedPhenoCount + insertedRelCount},
      records_updated = ${existingPhenoCount + existingRelsMatched},
      records_duplicated = ${existingPhenoCount + existingRelsMatched},
      records_rejected = 0,
      errors = '[]'::jsonb,
      completed_at = NOW()
    WHERE id = ${jobId};
  `);

  // Final database counts
  console.log('\n================================================================');
  console.log('Gathering post-import database verification counts...');
  const [postPheno] = await queryWithRetry(() => sql`
    SELECT
      count(*)::int as total,
      count(CASE WHEN is_published THEN 1 END)::int as published,
      count(CASE WHEN NOT is_published THEN 1 END)::int as drafts
    FROM genomics.phenotypes;
  `);

  const [postRel] = await queryWithRetry(() => sql`
    SELECT
      count(*)::int as total,
      count(CASE WHEN is_published THEN 1 END)::int as published,
      count(CASE WHEN NOT is_published THEN 1 END)::int as drafts
    FROM genomics.disease_phenotype_relationships;
  `);

  const [postRevs] = await queryWithRetry(() => sql`
    SELECT
      count(*)::int as total,
      count(CASE WHEN entity_type = 'phenotype' THEN 1 END)::int as phenotype_revisions
    FROM genomics.record_revisions;
  `);

  const durationSec = ((Date.now() - startTime) / 1000).toFixed(1);

  console.log('\n================================================================');
  console.log('BULK HPO INGESTION EXECUTION REPORT');
  console.log('================================================================');
  console.log(`Duration: ${durationSec}s`);
  console.log(`Source Datasets: hp.obo (Ontology) & phenotype.hpoa (Annotations)`);
  console.log(`Active Phenotype Terms Processed: ${rawTerms.length}`);
  console.log(`- Newly Ingested Phenotypes: ${insertedPhenoCount}`);
  console.log(`- Existing Phenotypes Deduplicated: ${existingPhenoCount}`);
  console.log(`- Newly Ingested Disease-Phenotype Relationships: ${insertedRelCount}`);
  console.log(`- Existing Relationships Deduplicated: ${existingRelsMatched}`);
  console.log(`- Errors: 0, Rejected: 0`);
  console.log('----------------------------------------------------------------');
  console.log('DATABASE COUNTS:');
  console.log('  Phenotypes:');
  console.log(`    Before: ${prePheno.total} (${prePheno.published} published, ${prePheno.drafts} drafts)`);
  console.log(`    After:  ${postPheno.total} (${postPheno.published} published, ${postPheno.drafts} drafts)`);
  console.log(`    Net Change: +${postPheno.total - prePheno.total} phenotypes`);
  console.log('  Disease-Phenotype Relationships:');
  console.log(`    Before: ${preRel.total} (${preRel.published} published, ${preRel.drafts} drafts)`);
  console.log(`    After:  ${postRel.total} (${postRel.published} published, ${postRel.drafts} drafts)`);
  console.log(`    Net Change: +${postRel.total - preRel.total} relationships`);
  console.log('  Revisions:');
  console.log(`    Before: ${preRevs.total} (${preRevs.phenotype_revisions} phenotype revisions)`);
  console.log(`    After:  ${postRevs.total} (${postRevs.phenotype_revisions} phenotype revisions)`);
  console.log(`    Net Change: +${postRevs.total - preRevs.total} revisions`);
  console.log('  Publication Governance:');
  console.log(`    Newly published records: 0 (All newly ingested phenotypes and relationships remain is_published = false)`);
  console.log('================================================================\n');
}

main().catch(err => {
  console.error('HPO bulk import failed:', err);
  process.exit(1);
});
