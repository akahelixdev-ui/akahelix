import crypto from 'node:crypto';
import fs from 'node:fs';
import { neon } from '@neondatabase/serverless';

const sql = neon(process.env.DATABASE_URL!);

const FOUNDATION_DATA_PATH = '/Users/tashin/Downloads/nasdaq-motion-house-main 2/src/genomics/db/validated_bangladesh_data_foundation.json';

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

async function main() {
  console.log('================================================================');
  console.log('AKAHELIX: Ingestion of Bangladesh Genomic & Rare Disease Foundation');
  console.log('Evidence Sources: BGDD, BSMMU Cohorts & Peer-Reviewed Studies');
  console.log('================================================================\n');

  const startTime = Date.now();
  const rawData = JSON.parse(fs.readFileSync(FOUNDATION_DATA_PATH, 'utf8'));
  const nowIso = new Date().toISOString();

  // 1. Pre-import counts
  console.log('[1/6] Gathering baseline database counts...');
  const [prePubs] = await queryWithRetry(() => sql`SELECT count(*)::int as count FROM genomics.publications`);
  const [prePop] = await queryWithRetry(() => sql`SELECT count(*)::int as count FROM genomics.population_studies`);
  const [preSciRefs] = await queryWithRetry(() => sql`SELECT count(*)::int as count FROM genomics.scientific_references`);
  const [preDg] = await queryWithRetry(() => sql`SELECT count(*)::int as count FROM genomics.disease_gene_relationships`);

  console.log(`Pre-import Publications: ${prePubs.count}`);
  console.log(`Pre-import Population Studies: ${prePop.count}`);
  console.log(`Pre-import Scientific References: ${preSciRefs.count}`);
  console.log(`Pre-import Disease-Gene Relationships: ${preDg.count}\n`);

  // 2. Ingest Publications
  console.log('[2/6] Ingesting peer-reviewed Bangladesh publications...');
  const pubMap = new Map<string, string>(); // citation_key -> publication_id

  for (const p of rawData.publications) {
    const existing = await queryWithRetry(() => sql`
      SELECT id FROM genomics.publications
      WHERE (citation_key IS NOT NULL AND citation_key = ${p.citation_key})
         OR (pmid IS NOT NULL AND pmid = ${p.pmid || null})
         OR (doi IS NOT NULL AND doi = ${p.doi || null});
    `);

    let pubId: string;
    if (existing.length > 0) {
      pubId = existing[0].id;
      await queryWithRetry(() => sql`
        UPDATE genomics.publications
        SET
          citation_key = COALESCE(citation_key, ${p.citation_key}),
          journal_url = COALESCE(journal_url, ${p.journal_url}),
          abstract = COALESCE(abstract, ${p.abstract}),
          updated_at = NOW()
        WHERE id = ${pubId};
      `);
      console.log(`  Updated existing publication: ${p.citation_key} (${pubId})`);
    } else {
      pubId = crypto.randomUUID();
      const revId = crypto.randomUUID();
      const payload = {
        pmid: p.pmid || null,
        doi: p.doi || null,
        citation_key: p.citation_key,
        journal_url: p.journal_url,
        title: p.title,
        authors: p.authors,
        journal: p.journal,
        pub_year: p.pub_year,
        pub_date: p.pub_date,
        abstract: p.abstract
      };
      const hash = crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex');

      await queryWithRetry(() => sql`
        INSERT INTO genomics.publications (
          id, pmid, doi, citation_key, journal_url, title, authors,
          journal, pub_year, pub_date, abstract, source_record,
          created_at, review_status, is_published, is_quarantined,
          version_lock, current_draft_revision_id, published_revision_id, updated_at
        ) VALUES (
          ${pubId}, ${p.pmid || null}, ${p.doi || null}, ${p.citation_key}, ${p.journal_url}, ${p.title},
          ${JSON.stringify(p.authors)}::jsonb, ${p.journal}, ${p.pub_year}, ${p.pub_date}, ${p.abstract},
          ${JSON.stringify({ dataset: 'BGDD_literature', provenance: 'peer_reviewed' })}::jsonb,
          ${nowIso}::timestamptz, 'source_imported', false, false, 1, ${revId}, null, ${nowIso}::timestamptz
        );
      `);

      await queryWithRetry(() => sql`
        INSERT INTO genomics.record_revisions (
          id, entity_type, entity_id, revision_number, state,
          payload, provenance, change_summary,
          author_id, author_email, author_role,
          content_hash, created_at
        ) VALUES (
          ${revId}, 'publication', ${pubId}, 1, 'draft',
          ${JSON.stringify(payload)}::jsonb,
          ${JSON.stringify({ source_id: 'bgdd_literature', citation_key: p.citation_key, imported_at: nowIso })}::jsonb,
          ${'Ingested peer-reviewed Bangladeshi publication: ' + p.citation_key},
          '00000000-0000-0000-0000-000000000001', 'ingestion@akahelix.com', 'curator',
          ${hash}, ${nowIso}::timestamptz
        );
      `);
      console.log(`  Ingested new publication: ${p.citation_key} (${pubId})`);
    }
    pubMap.set(p.citation_key, pubId);
  }

  // 3. Ingest / Update Documented Diseases
  console.log('\n[3/6] Mapping and enriching documented Bangladesh rare diseases...');
  const diseaseMap = new Map<string, string>(); // slug -> disease_id

  for (const d of rawData.diseases) {
    const existing = await queryWithRetry(() => sql`
      SELECT id, slug, is_published, curated_summary FROM genomics.diseases
      WHERE slug = ${d.slug}
         OR (omim_id IS NOT NULL AND omim_id = ${d.omim_id || null})
         OR (mondo_id IS NOT NULL AND mondo_id = ${d.mondo_id || null});
    `);

    let diseaseId: string;
    if (existing.length > 0) {
      diseaseId = existing[0].id;
      // Enrich diagnostic procedures, findings, treatment management, and category
      await queryWithRetry(() => sql`
        UPDATE genomics.diseases
        SET
          disease_category = COALESCE(disease_category, ${d.disease_category}),
          curated_summary = COALESCE(curated_summary, ${d.curated_summary}),
          diagnostic_procedures = CASE WHEN diagnostic_procedures = '[]'::jsonb OR diagnostic_procedures IS NULL
                                       THEN ${JSON.stringify(d.diagnostic_procedures)}::jsonb
                                       ELSE diagnostic_procedures END,
          clinical_biochemical_findings = CASE WHEN clinical_biochemical_findings = '[]'::jsonb OR clinical_biochemical_findings IS NULL
                                               THEN ${JSON.stringify(d.clinical_biochemical_findings)}::jsonb
                                               ELSE clinical_biochemical_findings END,
          treatment_management = CASE WHEN treatment_management = '{}'::jsonb OR treatment_management IS NULL
                                      THEN ${JSON.stringify(d.treatment_management)}::jsonb
                                      ELSE treatment_management END,
          updated_at = NOW()
        WHERE id = ${diseaseId};
      `);
      console.log(`  Enriched existing disease: ${d.name} (${existing[0].slug}) -> ${diseaseId}`);
    } else {
      diseaseId = crypto.randomUUID();
      const revId = crypto.randomUUID();
      const payload = {
        slug: d.slug,
        name: d.name,
        concept_id: d.concept_id || null,
        omim_id: d.omim_id || null,
        mondo_id: d.mondo_id || null,
        icd10: d.icd10 || null,
        inheritance_mode: d.inheritance_mode || null,
        disease_category: d.disease_category || null,
        definition: d.definition || null,
        curated_summary: d.curated_summary || null,
        diagnostic_procedures: d.diagnostic_procedures || [],
        clinical_biochemical_findings: d.clinical_biochemical_findings || [],
        treatment_management: d.treatment_management || {}
      };
      const hash = crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex');

      await queryWithRetry(() => sql`
        INSERT INTO genomics.diseases (
          id, slug, name, concept_id, omim_id, mondo_id, icd10,
          inheritance_mode, disease_category, definition, curated_summary,
          diagnostic_procedures, clinical_biochemical_findings, treatment_management,
          source_record, created_at, review_status, is_published, is_quarantined,
          version_lock, current_draft_revision_id, published_revision_id, updated_at
        ) VALUES (
          ${diseaseId}, ${d.slug}, ${d.name}, ${d.concept_id || null}, ${d.omim_id || null},
          ${d.mondo_id || null}, ${d.icd10 || null}, ${d.inheritance_mode || null},
          ${d.disease_category || null}, ${d.definition || null}, ${d.curated_summary || null},
          ${JSON.stringify(d.diagnostic_procedures)}::jsonb,
          ${JSON.stringify(d.clinical_biochemical_findings)}::jsonb,
          ${JSON.stringify(d.treatment_management)}::jsonb,
          ${JSON.stringify({ dataset: 'BGDD_literature', curated: true })}::jsonb,
          ${nowIso}::timestamptz, 'source_imported', false, false, 1, ${revId}, null, ${nowIso}::timestamptz
        );
      `);

      await queryWithRetry(() => sql`
        INSERT INTO genomics.record_revisions (
          id, entity_type, entity_id, revision_number, state,
          payload, provenance, change_summary,
          author_id, author_email, author_role,
          content_hash, created_at
        ) VALUES (
          ${revId}, 'disease', ${diseaseId}, 1, 'draft',
          ${JSON.stringify(payload)}::jsonb,
          ${JSON.stringify({ source_id: 'bgdd_literature', dataset: 'BGDD', imported_at: nowIso })}::jsonb,
          ${'Ingested documented Bangladeshi rare disease: ' + d.name},
          '00000000-0000-0000-0000-000000000001', 'ingestion@akahelix.com', 'curator',
          ${hash}, ${nowIso}::timestamptz
        );
      `);
      console.log(`  Ingested new disease: ${d.name} (${diseaseId})`);
    }
    diseaseMap.set(d.slug, diseaseId);
  }

  // Also map existing published diseases
  for (const slug of ['beta-thalassemia', 'wilson-disease', 'cystic-fibrosis']) {
    if (!diseaseMap.has(slug)) {
      const [row] = await queryWithRetry(() => sql`SELECT id FROM genomics.diseases WHERE slug = ${slug}`);
      if (row) diseaseMap.set(slug, row.id);
    }
  }

  // 4. Ingest / Update Genes
  console.log('\n[4/6] Mapping and enriching documented Bangladesh genes...');
  const geneMap = new Map<string, string>(); // symbol -> gene_id

  for (const g of rawData.genes) {
    const existing = await queryWithRetry(() => sql`
      SELECT id, symbol, nucleotide_accession, protein_accession FROM genomics.genes
      WHERE symbol = ${g.symbol}
         OR (hgnc_id IS NOT NULL AND hgnc_id = ${g.hgnc_id})
         OR (entrez_gene_id IS NOT NULL AND entrez_gene_id = ${g.entrez_gene_id});
    `);

    let geneId: string;
    if (existing.length > 0) {
      geneId = existing[0].id;
      await queryWithRetry(() => sql`
        UPDATE genomics.genes
        SET
          nucleotide_accession = COALESCE(nucleotide_accession, ${g.nucleotide_accession}),
          protein_accession = COALESCE(protein_accession, ${g.protein_accession}),
          updated_at = NOW()
        WHERE id = ${geneId};
      `);
      console.log(`  Enriched existing gene: ${g.symbol} (${geneId})`);
    } else {
      geneId = crypto.randomUUID();
      const revId = crypto.randomUUID();
      const payload = {
        symbol: g.symbol,
        name: g.name,
        entrez_gene_id: g.entrez_gene_id,
        hgnc_id: g.hgnc_id,
        ensembl_gene_id: g.ensembl_gene_id,
        omim_id: g.omim_id,
        chromosome: g.chromosome,
        cytogenetic_location: g.cytogenetic_location,
        nucleotide_accession: g.nucleotide_accession,
        protein_accession: g.protein_accession,
        gene_type: g.gene_type,
        summary: g.summary
      };
      const hash = crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex');

      await queryWithRetry(() => sql`
        INSERT INTO genomics.genes (
          id, symbol, name, entrez_gene_id, hgnc_id, ensembl_gene_id,
          omim_id, chromosome, cytogenetic_location, nucleotide_accession,
          protein_accession, gene_type, summary, source_record,
          created_at, review_status, is_published, is_quarantined,
          version_lock, current_draft_revision_id, published_revision_id, updated_at
        ) VALUES (
          ${geneId}, ${g.symbol}, ${g.name}, ${g.entrez_gene_id}, ${g.hgnc_id},
          ${g.ensembl_gene_id}, ${g.omim_id}, ${g.chromosome}, ${g.cytogenetic_location},
          ${g.nucleotide_accession}, ${g.protein_accession}, ${g.gene_type}, ${g.summary},
          ${JSON.stringify({ dataset: 'HGNC_BGDD', curated: true })}::jsonb,
          ${nowIso}::timestamptz, 'source_imported', false, false, 1, ${revId}, null, ${nowIso}::timestamptz
        );
      `);

      await queryWithRetry(() => sql`
        INSERT INTO genomics.record_revisions (
          id, entity_type, entity_id, revision_number, state,
          payload, provenance, change_summary,
          author_id, author_email, author_role,
          content_hash, created_at
        ) VALUES (
          ${revId}, 'gene', ${geneId}, 1, 'draft',
          ${JSON.stringify(payload)}::jsonb,
          ${JSON.stringify({ source_id: 'bgdd_genes', symbol: g.symbol, imported_at: nowIso })}::jsonb,
          ${'Ingested documented gene: ' + g.symbol},
          '00000000-0000-0000-0000-000000000001', 'ingestion@akahelix.com', 'curator',
          ${hash}, ${nowIso}::timestamptz
        );
      `);
      console.log(`  Ingested new gene: ${g.symbol} (${geneId})`);
    }
    geneMap.set(g.symbol, geneId);
  }

  // Ensure HBB, ATP7B, CFTR are in geneMap
  for (const sym of ['HBB', 'ATP7B', 'CFTR']) {
    if (!geneMap.has(sym)) {
      const [row] = await queryWithRetry(() => sql`SELECT id FROM genomics.genes WHERE symbol = ${sym}`);
      if (row) geneMap.set(sym, row.id);
    }
  }

  // 5. Ingest / Update Documented Variants
  console.log('\n[5/6] Ingesting documented Bangladesh-specific variants and functional evidence...');
  const variantMap = new Map<string, string>(); // preferred_name -> variant_id

  for (const v of rawData.variants) {
    const existing = await queryWithRetry(() => sql`
      SELECT id, preferred_name, clinvar_vcv, is_published, functional_evidence, is_novel
      FROM genomics.variants
      WHERE preferred_name = ${v.preferred_name}
         OR (clinvar_vcv IS NOT NULL AND clinvar_vcv = ${v.clinvar_vcv || null});
    `);

    let variantId: string;
    if (existing.length > 0) {
      variantId = existing[0].id;
      // Preserve is_published, enrich functional evidence and novelty
      await queryWithRetry(() => sql`
        UPDATE genomics.variants
        SET
          functional_evidence = ${JSON.stringify(v.functional_evidence)}::jsonb,
          is_novel = ${v.is_novel || false},
          novelty_evidence = COALESCE(novelty_evidence, ${v.novelty_evidence || null}),
          nucleotide_accession = COALESCE(nucleotide_accession, ${v.nucleotide_accession || null}),
          protein_accession = COALESCE(protein_accession, ${v.protein_accession || null}),
          updated_at = NOW()
        WHERE id = ${variantId};
      `);
      console.log(`  Enriched documented variant: ${v.preferred_name} (${variantId})`);
    } else {
      variantId = crypto.randomUUID();
      const revId = crypto.randomUUID();
      const payload = {
        preferred_name: v.preferred_name,
        clinvar_vcv: v.clinvar_vcv || null,
        hgvs_cdna: v.hgvs_cdna || null,
        hgvs_protein: v.hgvs_protein || null,
        variant_type: v.variant_type,
        molecular_consequence: v.molecular_consequence || null,
        assembly: v.assembly || 'GRCh38',
        transcript_version: v.transcript_version || null,
        nucleotide_accession: v.nucleotide_accession || null,
        protein_accession: v.protein_accession || null,
        chromosome: v.chromosome || null,
        dbsnp_id: v.dbsnp_id || null,
        clinical_significance: v.clinical_significance,
        review_status_clinvar: v.review_status_clinvar || null,
        gold_stars: v.gold_stars || 0,
        is_novel: v.is_novel || false,
        novelty_evidence: v.novelty_evidence || null,
        functional_evidence: v.functional_evidence || {}
      };
      const hash = crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex');

      await queryWithRetry(() => sql`
        INSERT INTO genomics.variants (
          id, preferred_name, clinvar_vcv, hgvs_cdna, hgvs_protein,
          variant_type, molecular_consequence, assembly, transcript_version,
          nucleotide_accession, protein_accession, chromosome, dbsnp_id,
          clinical_significance, review_status_clinvar, gold_stars,
          is_novel, novelty_evidence, functional_evidence, source_record,
          created_at, review_status, is_published, is_quarantined,
          version_lock, current_draft_revision_id, published_revision_id, updated_at
        ) VALUES (
          ${variantId}, ${v.preferred_name}, ${v.clinvar_vcv || null}, ${v.hgvs_cdna || null},
          ${v.hgvs_protein || null}, ${v.variant_type}, ${v.molecular_consequence || null},
          ${v.assembly || 'GRCh38'}, ${v.transcript_version || null}, ${v.nucleotide_accession || null},
          ${v.protein_accession || null}, ${v.chromosome || null}, ${v.dbsnp_id || null},
          ${v.clinical_significance}, ${v.review_status_clinvar || null}, ${v.gold_stars || 0},
          ${v.is_novel || false}, ${v.novelty_evidence || null},
          ${JSON.stringify(v.functional_evidence)}::jsonb,
          ${JSON.stringify({ dataset: 'BGDD_literature', bangladesh_cohort: true })}::jsonb,
          ${nowIso}::timestamptz, 'source_imported', false, false, 1, ${revId}, null, ${nowIso}::timestamptz
        );
      `);

      await queryWithRetry(() => sql`
        INSERT INTO genomics.record_revisions (
          id, entity_type, entity_id, revision_number, state,
          payload, provenance, change_summary,
          author_id, author_email, author_role,
          content_hash, created_at
        ) VALUES (
          ${revId}, 'variant', ${variantId}, 1, 'draft',
          ${JSON.stringify(payload)}::jsonb,
          ${JSON.stringify({ source_id: 'bgdd_variants', preferred_name: v.preferred_name, imported_at: nowIso })}::jsonb,
          ${'Ingested documented Bangladesh variant: ' + v.preferred_name},
          '00000000-0000-0000-0000-000000000001', 'ingestion@akahelix.com', 'curator',
          ${hash}, ${nowIso}::timestamptz
        );
      `);
      console.log(`  Ingested new variant: ${v.preferred_name} (${variantId})`);
    }
    variantMap.set(v.preferred_name, variantId);
  }

  // 6. Ingest Population Studies
  console.log('\n[6/6] Ingesting documented Bangladesh population studies & division frequencies...');
  let popStudiesCount = 0;

  for (const s of rawData.population_studies) {
    const diseaseId = diseaseMap.get(s.entity_slug);
    if (!diseaseId) {
      console.warn(`  Warning: Could not find disease ID for slug: ${s.entity_slug}`);
      continue;
    }
    const publicationId = pubMap.get(s.publication_citation_key) || null;

    const existing = await queryWithRetry(() => sql`
      SELECT id FROM genomics.population_studies WHERE study_code = ${s.study_code};
    `);

    let studyId: string;
    if (existing.length > 0) {
      studyId = existing[0].id;
      console.log(`  Population study already exists: ${s.study_code} (${studyId})`);
    } else {
      studyId = crypto.randomUUID();
      const revId = crypto.randomUUID();
      const payload = {
        study_code: s.study_code,
        title: s.title,
        entity_type: s.entity_type,
        entity_id: diseaseId,
        publication_id: publicationId,
        country: s.country,
        division: s.division || null,
        district: s.district || null,
        observation_scope: s.observation_scope,
        population_group: s.population_group || null,
        cohort_size: s.cohort_size,
        affected_count: s.affected_count != null ? s.affected_count : null,
        carrier_count: s.carrier_count != null ? s.carrier_count : null,
        carrier_frequency: s.carrier_frequency != null ? s.carrier_frequency : null,
        allele_frequency: s.allele_frequency != null ? s.allele_frequency : null,
        prevalence_per_100k: s.prevalence_per_100k != null ? s.prevalence_per_100k : null,
        uncertainty_note: s.uncertainty_note || null,
        study_methodology: s.study_methodology,
        study_period: s.study_period || null
      };
      const hash = crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex');

      await queryWithRetry(() => sql`
        INSERT INTO genomics.population_studies (
          id, study_code, title, entity_type, entity_id, publication_id,
          country, division, district, observation_scope, population_group,
          cohort_size, affected_count, carrier_count, carrier_frequency,
          allele_frequency, prevalence_per_100k, uncertainty_note,
          study_methodology, study_period, review_status, is_published,
          is_quarantined, version_lock, current_draft_revision_id, published_revision_id,
          created_at, updated_at
        ) VALUES (
          ${studyId}, ${s.study_code}, ${s.title}, ${s.entity_type}, ${diseaseId}, ${publicationId},
          ${s.country}, ${s.division || null}, ${s.district || null}, ${s.observation_scope},
          ${s.population_group || null}, ${s.cohort_size}, ${s.affected_count != null ? s.affected_count : null},
          ${s.carrier_count != null ? s.carrier_count : null}, ${s.carrier_frequency != null ? s.carrier_frequency : null},
          ${s.allele_frequency != null ? s.allele_frequency : null}, ${s.prevalence_per_100k != null ? s.prevalence_per_100k : null},
          ${s.uncertainty_note || null}, ${s.study_methodology}, ${s.study_period || null},
          'draft', false, false, 1, ${revId}, null, ${nowIso}::timestamptz, ${nowIso}::timestamptz
        );
      `);

      await queryWithRetry(() => sql`
        INSERT INTO genomics.record_revisions (
          id, entity_type, entity_id, revision_number, state,
          payload, provenance, change_summary,
          author_id, author_email, author_role,
          content_hash, created_at
        ) VALUES (
          ${revId}, 'population_study', ${studyId}, 1, 'draft',
          ${JSON.stringify(payload)}::jsonb,
          ${JSON.stringify({ source_id: 'bgdd_population', study_code: s.study_code, imported_at: nowIso })}::jsonb,
          ${'Ingested Bangladesh population study: ' + s.title},
          '00000000-0000-0000-0000-000000000001', 'ingestion@akahelix.com', 'curator',
          ${hash}, ${nowIso}::timestamptz
        );
      `);

      popStudiesCount++;
      console.log(`  Ingested population study: ${s.study_code} (N=${s.cohort_size})`);
    }
  }

  // 7. Ingest Relationships: Disease-Gene, Variant-Gene, Variant-Disease
  console.log('\n[7/7] Linking disease-gene, variant-gene, and variant-disease associations...');
  // Disease-Gene
  for (const dg of rawData.explicit_relationships.disease_gene) {
    const diseaseId = diseaseMap.get(dg.disease_slug);
    const geneId = geneMap.get(dg.gene_symbol);
    if (!diseaseId || !geneId) continue;

    await queryWithRetry(() => sql`
      INSERT INTO genomics.disease_gene_relationships (
        id, disease_id, gene_id, relationship_type, evidence_level,
        inheritance_pattern, source_id, source_evidence, curator_notes,
        created_at, review_status, is_published, is_quarantined, version_lock, updated_at
      ) VALUES (
        gen_random_uuid(), ${diseaseId}, ${geneId}, ${dg.relationship_type}, ${dg.evidence_level},
        ${dg.inheritance_pattern || null}, 'ncbi_pubmed', ${JSON.stringify(dg.source_evidence)}::jsonb,
        'Validated Bangladesh rare disease causative gene', ${nowIso}::timestamptz, 'source_imported',
        false, false, 1, ${nowIso}::timestamptz
      )
      ON CONFLICT (disease_id, gene_id, relationship_type) DO NOTHING;
    `);
  }

  // Variant-Gene
  for (const vg of rawData.explicit_relationships.variant_gene) {
    const variantId = variantMap.get(vg.variant_preferred_name);
    const geneId = geneMap.get(vg.gene_symbol);
    if (!variantId || !geneId) continue;

    await queryWithRetry(() => sql`
      INSERT INTO genomics.variant_gene_relationships (
        id, variant_id, gene_id, relationship_type, exon_number, intron_number,
        consequence, created_at, review_status, is_published, is_quarantined, version_lock, updated_at
      ) VALUES (
        gen_random_uuid(), ${variantId}, ${geneId}, 'located_in', ${vg.exon_number || null},
        ${vg.intron_number || null}, ${vg.consequence || null}, ${nowIso}::timestamptz,
        'source_imported', false, false, 1, ${nowIso}::timestamptz
      )
      ON CONFLICT (variant_id, gene_id) DO NOTHING;
    `);
  }

  // Variant-Disease
  for (const vd of rawData.explicit_relationships.variant_disease) {
    const variantId = variantMap.get(vd.variant_preferred_name);
    const diseaseId = diseaseMap.get(vd.disease_slug);
    if (!variantId || !diseaseId) continue;

    await queryWithRetry(() => sql`
      INSERT INTO genomics.variant_disease_relationships (
        id, variant_id, disease_id, clinical_significance, review_status_clinvar,
        gold_stars, source_evidence, created_at, review_status, is_published,
        is_quarantined, version_lock, updated_at
      ) VALUES (
        gen_random_uuid(), ${variantId}, ${diseaseId}, ${vd.clinical_significance},
        'literature_curated_bangladesh', ${vd.gold_stars || 0},
        ${JSON.stringify({ dataset: 'BGDD_literature', curated: true })}::jsonb,
        ${nowIso}::timestamptz, 'source_imported', false, false, 1, ${nowIso}::timestamptz
      )
      ON CONFLICT (variant_id, disease_id) DO NOTHING;
    `);
  }

  // Scientific References
  console.log('\nLinking scientific references to entities...');
  let sciRefCount = 0;
  for (const sr of rawData.explicit_relationships.scientific_references) {
    const pubId = pubMap.get(sr.citation_key);
    if (!pubId) continue;

    for (const ref of sr.references) {
      let targetEntityId: string | undefined;
      if (ref.entity_type === 'disease') {
        targetEntityId = diseaseMap.get(ref.entity_ref);
      } else if (ref.entity_type === 'gene') {
        targetEntityId = geneMap.get(ref.entity_ref);
      } else if (ref.entity_type === 'variant') {
        targetEntityId = variantMap.get(ref.entity_ref);
      } else if (ref.entity_type === 'population_study') {
        const [psRow] = await queryWithRetry(() => sql`SELECT id FROM genomics.population_studies WHERE study_code = ${ref.entity_ref}`);
        if (psRow) targetEntityId = psRow.id;
      }

      if (targetEntityId) {
        await queryWithRetry(() => sql`
          INSERT INTO genomics.scientific_references (
            id, publication_id, entity_type, entity_id, evidence_note, created_at
          ) VALUES (
            gen_random_uuid(), ${pubId}, ${ref.entity_type}, ${targetEntityId},
            ${'Documented in ' + sr.citation_key}, ${nowIso}::timestamptz
          )
          ON CONFLICT (publication_id, entity_type, entity_id) DO NOTHING;
        `);
        sciRefCount++;
      }
    }
  }

  // Post-import counts & verification
  console.log('\n================================================================');
  console.log('Gathering post-import database verification counts...');
  const [postPubs] = await queryWithRetry(() => sql`SELECT count(*)::int as count FROM genomics.publications`);
  const [postPop] = await queryWithRetry(() => sql`SELECT count(*)::int as count FROM genomics.population_studies`);
  const [postSciRefs] = await queryWithRetry(() => sql`SELECT count(*)::int as count FROM genomics.scientific_references`);
  const [postDg] = await queryWithRetry(() => sql`SELECT count(*)::int as count FROM genomics.disease_gene_relationships`);

  const durationSec = ((Date.now() - startTime) / 1000).toFixed(1);

  console.log('\n================================================================');
  console.log('BANGLADESH GENOMIC FOUNDATION INGESTION REPORT');
  console.log('================================================================');
  console.log(`Duration: ${durationSec}s`);
  console.log(`Documented Publications Ingested/Mapped: ${pubMap.size}`);
  console.log(`Documented Rare Diseases Enriched/Staged: ${diseaseMap.size}`);
  console.log(`Documented Genes Mapped/Enriched: ${geneMap.size}`);
  console.log(`Documented Variants Ingested/Enriched: ${variantMap.size}`);
  console.log(`Documented Population Studies Ingested: ${popStudiesCount}`);
  console.log(`Scientific Reference Links Created: ${sciRefCount}`);
  console.log('----------------------------------------------------------------');
  console.log('DATABASE COUNTS (Neon Staging):');
  console.log(`  Publications:`);
  console.log(`    Before: ${prePubs.count} | After: ${postPubs.count} (+${postPubs.count - prePubs.count})`);
  console.log(`  Population Studies:`);
  console.log(`    Before: ${prePop.count} | After: ${postPop.count} (+${postPop.count - prePop.count})`);
  console.log(`  Scientific References:`);
  console.log(`    Before: ${preSciRefs.count} | After: ${postSciRefs.count} (+${postSciRefs.count - preSciRefs.count})`);
  console.log(`  Disease-Gene Relationships:`);
  console.log(`    Before: ${preDg.count} | After: ${postDg.count} (+${postDg.count - preDg.count})`);
  console.log('================================================================\n');
}

main().catch(err => {
  console.error('Bangladesh foundation ingestion failed:', err);
  process.exit(1);
});
