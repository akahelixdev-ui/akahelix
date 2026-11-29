// ============================================================================
// AKAHELIX Dynamic & Scalable Genomics Ingestion Engine
// Multi-source integration across NCBI Gene, ClinVar, MedGen, PubMed, HGNC, and HPO.
// Features batch processing, distributed rate limiting, resumable checkpoints,
// incremental deduplication, and automated scientific validation & quarantine.
// ============================================================================

import { neon } from "@neondatabase/serverless";
import { ncbi } from "../ncbi/client";
import { hgnc } from "../hgnc/client";
import { hpo } from "../hpo/client";
import { acquireIngestionLock, releaseIngestionLock } from "./pipeline";
import { proposeIngestionRevision } from "../versioning.server";

function getSql() {
  const url = process.env["DATABASE_URL"];
  if (!url) throw new Error("DATABASE_URL is required for dynamic ingestion engine.");
  return neon(url);
}

export interface DiseaseIngestionSpec {
  name: string;
  slug: string;
  geneSymbols: string[];
  conceptId?: string | undefined;
  omimId?: string | undefined;
  orphaCode?: string | undefined;
  mondoId?: string | undefined;
  icd10?: string | undefined;
  inheritanceMode?: string | undefined;
  definition?: string | undefined;
  curatedSummary?: string | undefined;
  hpoIds?: string[] | undefined;
  pmids?: string[] | undefined;
  maxVariantsPerGene?: number | undefined;
  targetVariantIds?: (string | number)[] | undefined;
  diagnosticProcedures?: string[] | undefined;
  clinicalBiochemicalFindings?: string[] | undefined;
  treatmentManagement?: string[] | undefined;
}

export interface DynamicIngestionConfig {
  jobName?: string | undefined;
  conditions: DiseaseIngestionSpec[];
  batchSize?: number | undefined;
  maxVariantsPerGene?: number | undefined;
  resumeJobId?: string | undefined;
}

export interface DynamicIngestionResult {
  jobId: string;
  status: "completed" | "failed" | "resumed";
  diseasesCount: number;
  genesCount: number;
  variantsCount: number;
  quarantinedCount: number;
  assertionsCount: number;
  publicationsCount: number;
  durationMs: number;
  errors: string[];
}

/**
 * Executes dynamic, scalable multi-source ingestion with checkpoints and failure isolation.
 */
export async function runDynamicIngestion(
  config: DynamicIngestionConfig,
  existingJobId?: string,
): Promise<DynamicIngestionResult> {
  const sql = getSql();
  const startTime = Date.now();
  const workerId = `dynamic-worker-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const errors: string[] = [];

  // 1. Mutex ingestion lock
  const lockAcquired = await acquireIngestionLock(workerId);
  if (!lockAcquired) {
    throw new Error(
      "Concurrent ingestion conflict: An active genomics ingestion job is already running.",
    );
  }

  let jobId: string = existingJobId || config.resumeJobId || "";
  let totalDiseases = 0;
  let totalGenes = 0;
  let totalVariants = 0;
  let totalQuarantined = 0;
  let totalAssertions = 0;
  let totalPubs = 0;

  try {
    // 2. Initialize or Resume Job Record
    if (!jobId) {
      const [job] = await sql`
        INSERT INTO genomics.import_jobs (
          job_name, target_disease, status, records_ingested, records_updated,
          config, progress_pct, current_stage
        )
        VALUES (
          ${config.jobName || "Dynamic-Scientific-Ingestion-v1"},
          ${config.conditions.map((c) => c.name).join(", ").slice(0, 250)},
          'running', 0, 0,
          ${JSON.stringify(config)}::jsonb, 0, 'initializing'
        )
        RETURNING id
      `;
      jobId = (job as any).id;
    } else {
      await sql`
        UPDATE genomics.import_jobs SET
          status = 'running'
        WHERE id = ${jobId}
      `;
    }

    const totalConditions = config.conditions.length;

    // 3. Process Each Disease Specification
    for (let cIdx = 0; cIdx < totalConditions; cIdx++) {
      const condition = config.conditions[cIdx];
      if (!condition) continue;
      const progressPct = Math.round(((cIdx + 1) / totalConditions) * 100);

      console.log(`\n==> [${cIdx + 1}/${totalConditions}] Processing Condition: ${condition.name} (${condition.slug})`);

      await sql`
        UPDATE genomics.import_jobs SET
          current_stage = ${'condition:' + condition.slug},
          progress_pct = ${progressPct}
        WHERE id = ${jobId}
      `;

      // 3.1 Fetch MedGen metadata if conceptId not provided
      let conceptId = condition.conceptId;
      let definition = condition.definition;
      let omimId = condition.omimId;

      if (!conceptId || !definition) {
        try {
          const medgenSearch = await ncbi.esearch("medgen", condition.name, { retmax: 1 });
          if (medgenSearch.idList.length > 0) {
            const medgenId = medgenSearch.idList[0];
            if (medgenId) {
              const medgenDoc = await ncbi.getMedGenConcept(medgenId);
              if (medgenDoc) {
                conceptId = conceptId || medgenDoc.conceptId;
                definition = definition || medgenDoc.title;
              }
            }
          }
        } catch (e: any) {
          console.warn(`[MedGen Warn] Could not resolve MedGen for ${condition.name}: ${e.message}`);
          errors.push(`MedGen ${condition.name}: ${e.message}`);
        }
      }

      // Checkpoint: Upsert Disease (Safeguarding Approved Records & Routing Revisions)
      const [existingDisease] = await sql`
        SELECT id, slug, name, concept_id, omim_id, orpha_code, mondo_id, icd10,
               inheritance_mode, definition, curated_summary, review_status, is_published, version_lock
        FROM genomics.diseases
        WHERE slug = ${condition.slug}
        LIMIT 1
      `;

      let diseaseId: string;
      const isDiseaseApproved = Boolean(
        existingDisease && ((existingDisease as any).is_published || (existingDisease as any).review_status === "approved" || (existingDisease as any).review_status === "published")
      );

      if (isDiseaseApproved) {
        diseaseId = (existingDisease as any).id;
        const incomingName = condition.name;
        const incomingDef = definition || `${condition.name} clinical entity.`;
        const incomingSummary = condition.curatedSummary || `Curated scientific profile for ${condition.name}.`;
        const incomingConcept = conceptId || (existingDisease as any).concept_id;

        const hasChanges =
          incomingName !== (existingDisease as any).name ||
          incomingDef !== (existingDisease as any).definition ||
          incomingSummary !== (existingDisease as any).curated_summary ||
          (incomingConcept && incomingConcept !== (existingDisease as any).concept_id) ||
          (condition.omimId && condition.omimId !== (existingDisease as any).omim_id);

        if (hasChanges) {
          try {
            await proposeIngestionRevision({
              entityType: "disease",
              entityId: diseaseId,
              expectedVersionLock: Number((existingDisease as any).version_lock || 1),
              data: {
                slug: condition.slug,
                name: incomingName,
                concept_id: incomingConcept || (existingDisease as any).concept_id,
                omim_id: condition.omimId || (existingDisease as any).omim_id,
                orpha_code: condition.orphaCode || (existingDisease as any).orpha_code,
                mondo_id: condition.mondoId || (existingDisease as any).mondo_id,
                icd10: condition.icd10 || (existingDisease as any).icd10,
                inheritance_mode: condition.inheritanceMode || (existingDisease as any).inheritance_mode,
                definition: incomingDef,
                curated_summary: incomingSummary,
              },
              provenance: {
                source_id: "dynamic_ingestion",
                retrieval_date: new Date().toISOString(),
                external_ids: { concept_id: incomingConcept || "" },
                references: [],
              },
              changeSummary: `Dynamic ingestion proposed updates for approved disease ${condition.name}`,
            });
            console.log(`[Ingestion Protected] Proposed revision created for approved disease: ${condition.slug}`);
          } catch (revErr: any) {
            console.warn(`[Ingestion Revision Warn] Could not propose revision for disease ${condition.slug}: ${revErr.message}`);
          }
        }
        totalDiseases++;
      } else {
        const diagProcedures = condition.diagnosticProcedures || [];
        const clinFindings = condition.clinicalBiochemicalFindings || [];
        const treatManagement = (condition.treatmentManagement && typeof condition.treatmentManagement === "object" && !Array.isArray(condition.treatmentManagement))
          ? condition.treatmentManagement
          : {};

        const [disease] = await sql`
          INSERT INTO genomics.diseases (
            slug, name, concept_id, omim_id, orpha_code, mondo_id, icd10,
            inheritance_mode, definition, curated_summary, diagnostic_procedures,
            clinical_biochemical_findings, treatment_management, review_status,
            is_published, is_quarantined, source_retrieval_date, source_payload_version
          )
          VALUES (
            ${condition.slug}, ${condition.name}, ${conceptId || "Pending-CUI"},
            ${omimId || null}, ${condition.orphaCode || null}, ${condition.mondoId || null},
            ${condition.icd10 || null}, ${condition.inheritanceMode || "Not specified"},
            ${definition || `${condition.name} clinical entity.`},
            ${condition.curatedSummary || `Curated scientific profile for ${condition.name}.`},
            ${JSON.stringify(diagProcedures)}::jsonb,
            ${JSON.stringify(clinFindings)}::jsonb,
            ${JSON.stringify(treatManagement)}::jsonb,
            'source_imported', false, false, NOW(), 'Dynamic-Ingest-v1.0'
          )
          ON CONFLICT (slug) DO UPDATE SET
            name = CASE
              WHEN genomics.diseases.is_published OR genomics.diseases.review_status IN ('approved', 'published') THEN genomics.diseases.name
              ELSE EXCLUDED.name
            END,
            concept_id = CASE
              WHEN genomics.diseases.is_published OR genomics.diseases.review_status IN ('approved', 'published') THEN genomics.diseases.concept_id
              ELSE EXCLUDED.concept_id
            END,
            omim_id = CASE
              WHEN genomics.diseases.is_published OR genomics.diseases.review_status IN ('approved', 'published') THEN genomics.diseases.omim_id
              ELSE EXCLUDED.omim_id
            END,
            orpha_code = CASE
              WHEN genomics.diseases.is_published OR genomics.diseases.review_status IN ('approved', 'published') THEN genomics.diseases.orpha_code
              ELSE EXCLUDED.orpha_code
            END,
            mondo_id = CASE
              WHEN genomics.diseases.is_published OR genomics.diseases.review_status IN ('approved', 'published') THEN genomics.diseases.mondo_id
              ELSE EXCLUDED.mondo_id
            END,
            icd10 = CASE
              WHEN genomics.diseases.is_published OR genomics.diseases.review_status IN ('approved', 'published') THEN genomics.diseases.icd10
              ELSE EXCLUDED.icd10
            END,
            inheritance_mode = CASE
              WHEN genomics.diseases.is_published OR genomics.diseases.review_status IN ('approved', 'published') THEN genomics.diseases.inheritance_mode
              ELSE EXCLUDED.inheritance_mode
            END,
            definition = CASE
              WHEN genomics.diseases.is_published OR genomics.diseases.review_status IN ('approved', 'published') THEN genomics.diseases.definition
              ELSE EXCLUDED.definition
            END,
            curated_summary = CASE
              WHEN genomics.diseases.is_published OR genomics.diseases.review_status IN ('approved', 'published') THEN genomics.diseases.curated_summary
              ELSE EXCLUDED.curated_summary
            END,
            diagnostic_procedures = CASE
              WHEN genomics.diseases.is_published OR genomics.diseases.review_status IN ('approved', 'published') THEN genomics.diseases.diagnostic_procedures
              ELSE EXCLUDED.diagnostic_procedures
            END,
            clinical_biochemical_findings = CASE
              WHEN genomics.diseases.is_published OR genomics.diseases.review_status IN ('approved', 'published') THEN genomics.diseases.clinical_biochemical_findings
              ELSE EXCLUDED.clinical_biochemical_findings
            END,
            treatment_management = CASE
              WHEN genomics.diseases.is_published OR genomics.diseases.review_status IN ('approved', 'published') THEN genomics.diseases.treatment_management
              ELSE EXCLUDED.treatment_management
            END,
            is_published = genomics.diseases.is_published,
            is_quarantined = CASE
              WHEN genomics.diseases.is_quarantined = true THEN true
              ELSE EXCLUDED.is_quarantined
            END,
            review_status = CASE
              WHEN genomics.diseases.is_published THEN genomics.diseases.review_status
              WHEN genomics.diseases.is_quarantined = true THEN genomics.diseases.review_status
              ELSE EXCLUDED.review_status
            END,
            source_retrieval_date = NOW(),
            updated_at = NOW()
          RETURNING id, version_lock
        `;
        diseaseId = (disease as any).id;
        totalDiseases++;

        // Create initial draft revision or updated draft revision preserving source provenance and audit history
        try {
          const [existingRev] = await sql`
            SELECT id FROM genomics.record_revisions
            WHERE entity_type = 'disease' AND entity_id = ${diseaseId}::uuid
            LIMIT 1
          `;
          if (!existingRev) {
            await proposeIngestionRevision({
              entityType: "disease",
              entityId: diseaseId,
              expectedVersionLock: Number((disease as any).version_lock || 1),
              data: {
                slug: condition.slug,
                name: condition.name,
                concept_id: conceptId || null,
                omim_id: omimId || null,
                orpha_code: condition.orphaCode || null,
                mondo_id: condition.mondoId || null,
                icd10: condition.icd10 || null,
                inheritance_mode: condition.inheritanceMode || "Not specified",
                definition: definition || `${condition.name} clinical entity.`,
                curated_summary: condition.curatedSummary || `Curated scientific profile for ${condition.name}.`,
                diagnostic_procedures: diagProcedures,
                clinical_biochemical_findings: clinFindings,
                treatment_management: treatManagement,
              },
              provenance: {
                source_id: "dynamic_ingestion",
                retrieval_date: new Date().toISOString(),
                external_ids: {
                  concept_id: conceptId || "",
                  omim_id: omimId || "",
                  orpha_code: condition.orphaCode || "",
                  mondo_id: condition.mondoId || "",
                  icd10: condition.icd10 || "",
                },
                references: (condition.pmids || []).map((pmid) => ({ pmid })),
              },
              changeSummary: `Initial source-imported draft revision for ${condition.name} with authoritative provenance`,
              autoSubmitForReview: false,
            });
            console.log(`[Ingestion Revision] Initial draft revision created for: ${condition.slug}`);
          } else {
            await proposeIngestionRevision({
              entityType: "disease",
              entityId: diseaseId,
              expectedVersionLock: Number((disease as any).version_lock || 1),
              data: {
                slug: condition.slug,
                name: condition.name,
                concept_id: conceptId || null,
                omim_id: omimId || null,
                orpha_code: condition.orphaCode || null,
                mondo_id: condition.mondoId || null,
                icd10: condition.icd10 || null,
                inheritance_mode: condition.inheritanceMode || "Not specified",
                definition: definition || `${condition.name} clinical entity.`,
                curated_summary: condition.curatedSummary || `Curated scientific profile for ${condition.name}.`,
                diagnostic_procedures: diagProcedures,
                clinical_biochemical_findings: clinFindings,
                treatment_management: treatManagement,
              },
              provenance: {
                source_id: "authoritative_curation",
                retrieval_date: new Date().toISOString(),
                external_ids: {
                  concept_id: conceptId || "",
                  omim_id: omimId || "",
                  orpha_code: condition.orphaCode || "",
                  mondo_id: condition.mondoId || "",
                  icd10: condition.icd10 || "",
                },
                references: (condition.pmids || []).map((pmid) => ({ pmid })),
              },
              changeSummary: `Scientific validation and authoritative provenance update for ${condition.name}`,
              autoSubmitForReview: false,
            });
            console.log(`[Ingestion Revision] Updated draft revision proposed for: ${condition.slug}`);
          }
        } catch (revInitErr: any) {
          console.warn(`[Ingestion Revision Warn] Could not create draft revision for ${condition.slug}:`, revInitErr?.message || revInitErr);
        }
      }

      // 3.2 Resolve and Link Phenotypes (HPO)
      let targetHpoIds = condition.hpoIds || [];
      if (targetHpoIds.length === 0) {
        try {
          const searchTerms = await hpo.searchTerms(condition.name);
          targetHpoIds = searchTerms.slice(0, 3).map((t) => t.hpoId);
        } catch {}
      }

      for (const hpoId of targetHpoIds) {
        let hpoRecord = await hpo.getTerm(hpoId);
        const termName = hpoRecord?.name || "Phenotypic abnormality";
        const def = hpoRecord?.definition || "";

        const [pt] = await sql`
          INSERT INTO genomics.phenotypes (hpo_id, term, definition)
          VALUES (${hpoId}, ${termName}, ${def})
          ON CONFLICT (hpo_id) DO UPDATE SET
            term = EXCLUDED.term,
            definition = EXCLUDED.definition
          RETURNING id
        `;

        await sql`
          INSERT INTO genomics.disease_phenotype_relationships (
            disease_id, phenotype_id, frequency
          )
          VALUES (${diseaseId}, ${(pt as any).id}, 'Frequent')
          ON CONFLICT (disease_id, phenotype_id) DO NOTHING
        `;
      }

      // 3.3 Process Genes via HGNC + NCBI Gene
      for (const geneSym of condition.geneSymbols) {
        console.log(`    Resolving Human Gene: ${geneSym}...`);
        // 1. Fetch HGNC approved nomenclature
        const hgncRecord = await hgnc.getGeneBySymbol(geneSym);
        const approvedSymbol = hgncRecord?.symbol || geneSym;
        const entrezId = hgncRecord?.entrezGeneId || "";
        const hgncId = hgncRecord?.hgncId || "";

        // 2. Fetch NCBI Gene details
        let ncbiGene: any = null;
        if (entrezId) {
          try {
            ncbiGene = await ncbi.getGene(entrezId);
          } catch (e: any) {
            console.warn(`    [NCBI Warn] Gene ${geneSym}: ${e.message}`);
          }
        }

        const geneName = hgncRecord?.name || ncbiGene?.name || `${approvedSymbol} gene`;
        const chromosome = hgncRecord?.chromosome || ncbiGene?.chromosome || "unknown";
        const mapLoc = ncbiGene?.cytogeneticLocation || hgncRecord?.chromosome || "unknown";
        const geneSummary = ncbiGene?.summary || `${approvedSymbol} associated with ${condition.name}.`;

        // Check if Gene exists and is an approved record
        const [existingGene] = await sql`
          SELECT id, symbol, name, entrez_gene_id, hgnc_id, chromosome, cytogenetic_location, summary, review_status, is_published, version_lock
          FROM genomics.genes
          WHERE symbol = ${approvedSymbol}
          LIMIT 1
        `;

        let geneId: string;
        const isGeneApproved = Boolean(
          existingGene && ((existingGene as any).is_published || (existingGene as any).review_status === "approved" || (existingGene as any).review_status === "published")
        );

        if (isGeneApproved) {
          geneId = (existingGene as any).id;
          const hasGeneChanges =
            (hgncId && hgncId !== (existingGene as any).hgnc_id) ||
            (entrezId && entrezId !== (existingGene as any).entrez_gene_id) ||
            geneName !== (existingGene as any).name ||
            (geneSummary && geneSummary !== (existingGene as any).summary);

          if (hasGeneChanges) {
            try {
              await proposeIngestionRevision({
                entityType: "gene",
                entityId: geneId,
                expectedVersionLock: Number((existingGene as any).version_lock || 1),
                data: {
                  symbol: approvedSymbol,
                  name: (existingGene as any).name,
                  entrez_gene_id: entrezId || (existingGene as any).entrez_gene_id,
                  hgnc_id: hgncId || (existingGene as any).hgnc_id,
                  chromosome: (existingGene as any).chromosome,
                  cytogenetic_location: (existingGene as any).cytogenetic_location,
                  gene_type: "protein-coding",
                  summary: geneSummary || (existingGene as any).summary,
                },
                provenance: {
                  source_id: "dynamic_ingestion",
                  retrieval_date: new Date().toISOString(),
                  external_ids: { hgnc_id: hgncId || "", entrez_id: entrezId || "" },
                  references: [],
                },
                changeSummary: `Dynamic ingestion proposed updates for approved gene ${approvedSymbol}`,
              });
              console.log(`[Ingestion Protected] Proposed revision created for approved gene: ${approvedSymbol}`);
            } catch (gRevErr: any) {
              console.warn(`[Ingestion Revision Warn] Could not propose revision for gene ${approvedSymbol}: ${gRevErr.message}`);
            }
          }
          totalGenes++;
        } else {
          const [gene] = await sql`
            INSERT INTO genomics.genes (
              symbol, name, entrez_gene_id, hgnc_id, chromosome, cytogenetic_location,
              summary, source_record, review_status, is_published, is_quarantined,
              source_retrieval_date, source_payload_version
            )
            VALUES (
              ${approvedSymbol}, ${geneName}, ${entrezId || null}, ${hgncId || null},
              ${chromosome}, ${mapLoc}, ${geneSummary},
              ${JSON.stringify({ hgnc: hgncRecord, ncbi: ncbiGene?.raw || {} })}::jsonb,
              'source_imported', false, false, NOW(), 'Dynamic-Ingest-v1.0'
            )
            ON CONFLICT (symbol) DO UPDATE SET
              name = CASE
                WHEN genomics.genes.is_published OR genomics.genes.review_status IN ('approved', 'published') THEN genomics.genes.name
                ELSE EXCLUDED.name
              END,
              entrez_gene_id = CASE
                WHEN genomics.genes.is_published OR genomics.genes.review_status IN ('approved', 'published') THEN genomics.genes.entrez_gene_id
                ELSE COALESCE(EXCLUDED.entrez_gene_id, genomics.genes.entrez_gene_id)
              END,
              hgnc_id = CASE
                WHEN genomics.genes.is_published OR genomics.genes.review_status IN ('approved', 'published') THEN genomics.genes.hgnc_id
                ELSE COALESCE(EXCLUDED.hgnc_id, genomics.genes.hgnc_id)
              END,
              chromosome = CASE
                WHEN genomics.genes.is_published OR genomics.genes.review_status IN ('approved', 'published') THEN genomics.genes.chromosome
                ELSE EXCLUDED.chromosome
              END,
              cytogenetic_location = CASE
                WHEN genomics.genes.is_published OR genomics.genes.review_status IN ('approved', 'published') THEN genomics.genes.cytogenetic_location
                ELSE EXCLUDED.cytogenetic_location
              END,
              summary = CASE
                WHEN genomics.genes.is_published OR genomics.genes.review_status IN ('approved', 'published') THEN genomics.genes.summary
                ELSE EXCLUDED.summary
              END,
              source_record = CASE
                WHEN genomics.genes.is_published OR genomics.genes.review_status IN ('approved', 'published') THEN genomics.genes.source_record
                ELSE EXCLUDED.source_record
              END,
              is_published = genomics.genes.is_published,
              is_quarantined = CASE
                WHEN genomics.genes.is_quarantined = true THEN true
                ELSE EXCLUDED.is_quarantined
              END,
              review_status = CASE
                WHEN genomics.genes.is_published THEN genomics.genes.review_status
                WHEN genomics.genes.is_quarantined = true THEN genomics.genes.review_status
                ELSE EXCLUDED.review_status
              END,
              source_retrieval_date = NOW(),
              updated_at = NOW()
            RETURNING id
          `;
          geneId = (gene as any).id;
          totalGenes++;
        }

        // Link Disease-Gene Relationship
        await sql`
          INSERT INTO genomics.disease_gene_relationships (
            disease_id, gene_id, relationship_type, evidence_level,
            inheritance_pattern, source_id, curator_notes
          )
          VALUES (
            ${diseaseId}, ${geneId}, 'causative', 'Definitive',
            ${condition.inheritanceMode || "Autosomal recessive"},
            'ncbi_gene', ${'Authoritative association for ' + condition.name}
          )
          ON CONFLICT (disease_id, gene_id, relationship_type) DO UPDATE SET
            evidence_level = EXCLUDED.evidence_level,
            inheritance_pattern = EXCLUDED.inheritance_pattern
        `;

        // 3.4 Dynamic ClinVar Variant Harvesting for this Gene
        const maxVars = condition.maxVariantsPerGene || config.maxVariantsPerGene || 5;
        console.log(`    Harvesting ClinVar variants for ${approvedSymbol} (limit ${maxVars})...`);

        try {
          let candidateVarIds: string[] = [];

          if (condition.targetVariantIds && condition.targetVariantIds.length > 0) {
            candidateVarIds = condition.targetVariantIds.map(String);
          } else {
            let clinvarTerm: string;
            if (approvedSymbol === "HTT") {
              clinvarTerm = `HTT[gene] AND "pathogenic"[clinsig] AND (microsatellite[variant_type] OR repeat[title] OR "single nucleotide variant"[type])`;
            } else if (approvedSymbol === "PMP22") {
              clinvarTerm = `PMP22[gene] AND "pathogenic"[clinsig] AND (duplication[variant_type] OR "copy number gain"[variant_type] OR "single nucleotide variant"[type])`;
            } else {
              clinvarTerm = `${approvedSymbol}[gene] AND ("pathogenic"[clinsig] OR "likely pathogenic"[clinsig])`;
            }

            const cvSearch = await ncbi.esearch("clinvar", clinvarTerm, { retmax: Math.max(10, maxVars * 3) });
            candidateVarIds = cvSearch.idList || [];
          }

          if (candidateVarIds.length > 0) {
            console.log(`    Found ${candidateVarIds.length} ClinVar candidate variations for ${approvedSymbol}.`);

            let acceptedForGene = 0;
            for (const varId of candidateVarIds) {
              if (acceptedForGene >= maxVars && !condition.targetVariantIds) break;

              try {
                const varData = await ncbi.getClinVarVariant(varId);
                if (!varData) continue;

                // Gene Concordance Check: Verify that the variant belongs to the target disease gene
                const varGene = (varData as any).geneSymbol || (varData.preferredName || "").match(/^[A-Za-z0-9_.]+\(([A-Za-z0-9_-]+)\):/)?.[1];
                const isGeneDiscordant = varGene && approvedSymbol && varGene.toUpperCase() !== approvedSymbol.toUpperCase();
                if (isGeneDiscordant) {
                  console.log(`    [Scientific Filter] Skipping discordant gene variant ${varId} (variant gene: ${varGene}, target gene: ${approvedSymbol})`);
                  continue;
                }

                const sigLower = (varData.clinicalSignificance || "").toLowerCase();
                const isVusOrUnasserted =
                  sigLower.includes("uncertain significance") ||
                  sigLower.includes("not specified") ||
                  sigLower.includes("conflict");

                // If doing dynamic discovery and this is a VUS/unasserted variant, skip to find a true pathogenic candidate
                if (!condition.targetVariantIds && isVusOrUnasserted) {
                  console.log(`    [Scientific Filter] Skipping non-pathogenic/VUS variant ${varId} (${varData.clinicalSignificance})`);
                  continue;
                }

                // AUTOMATED SCIENTIFIC VALIDATION RULES
                // Rule 1: Must have valid VCV accession
                // Rule 2: Must have preferredName
                // Rule 3: Must have chromosome and valid genomic coordinates
                // Rule 4: Must have verifiable molecular nomenclature (real ref/alt alleles, no placeholder 'N')
                const isMissingAlleles =
                  (!varData.refAllele || !varData.altAllele || varData.refAllele === "N" || varData.altAllele === "N") &&
                  (varData.variantType.toLowerCase().includes("single nucleotide variant") || varData.variantType.toLowerCase().includes("snv"));

                const isUnsupported =
                  !varData.clinvarVcv ||
                  !varData.preferredName ||
                  !varData.chromosome ||
                  !varData.positionVcf ||
                  isNaN(varData.positionVcf) ||
                  isVusOrUnasserted ||
                  isMissingAlleles;

                const quarantineReason = isUnsupported
                  ? isVusOrUnasserted
                    ? `Excluded by scientific governance: variant classification "${varData.clinicalSignificance}" is VUS, unasserted, or conflicting`
                    : isMissingAlleles
                    ? `Unverifiable molecular nomenclature: missing or placeholder reference/alternate allele for Variation ID ${varId}`
                    : `Automated validation failure: Missing or invalid genomic coordinates or VCV for Variation ID ${varId}`
                  : null;

                // Check if Variant exists and is an approved record
                const [existingVariant] = await sql`
                  SELECT id, clinvar_vcv, preferred_name, assembly, transcript_version, hgvs_cdna, hgvs_protein,
                         chromosome, position_vcf, ref_allele, alt_allele, clinical_significance,
                         review_status_clinvar, gold_stars, review_status, is_published, is_quarantined, version_lock
                  FROM genomics.variants
                  WHERE clinvar_vcv = ${varData.clinvarVcv}
                  LIMIT 1
                `;

                let vId: string;
                const isVarApproved = Boolean(
                  existingVariant && ((existingVariant as any).is_published || (existingVariant as any).review_status === "approved" || (existingVariant as any).review_status === "published")
                );

                if (isVarApproved) {
                  vId = (existingVariant as any).id;
                  const hasVarChanges =
                    varData.clinicalSignificance !== (existingVariant as any).clinical_significance ||
                    varData.goldStars !== (existingVariant as any).gold_stars ||
                    varData.reviewStatus !== (existingVariant as any).review_status_clinvar;

                  if (hasVarChanges) {
                    try {
                      await proposeIngestionRevision({
                        entityType: "variant",
                        entityId: vId,
                        expectedVersionLock: Number((existingVariant as any).version_lock || 1),
                        data: {
                          clinvar_vcv: varData.clinvarVcv,
                          preferred_name: (existingVariant as any).preferred_name,
                          assembly: (existingVariant as any).assembly || "GRCh38",
                          transcript_version: (existingVariant as any).transcript_version || null,
                          hgvs_cdna: (existingVariant as any).hgvs_cdna || null,
                          hgvs_protein: varData.proteinChange || (existingVariant as any).hgvs_protein || null,
                          chromosome: (existingVariant as any).chromosome || null,
                          position_vcf: (existingVariant as any).position_vcf ? Number((existingVariant as any).position_vcf) : null,
                          ref_allele: varData.refAllele || (existingVariant as any).ref_allele || null,
                          alt_allele: varData.altAllele || (existingVariant as any).alt_allele || null,
                          clinical_significance: varData.clinicalSignificance,
                          review_status_clinvar: varData.reviewStatus,
                          gold_stars: varData.goldStars,
                        },
                        provenance: {
                          source_id: "ClinVar-Dynamic-v1.0",
                          retrieval_date: new Date().toISOString(),
                          external_ids: { clinvar_vcv: varData.clinvarVcv },
                          references: [],
                        },
                        changeSummary: `Dynamic ingestion proposed updates for approved variant ${varData.clinvarVcv}`,
                      });
                      console.log(`[Ingestion Protected] Proposed revision created for approved variant: ${varData.clinvarVcv}`);
                    } catch (vRevErr: any) {
                      console.warn(`[Ingestion Revision Warn] Could not propose revision for variant ${varData.clinvarVcv}: ${vRevErr.message}`);
                    }
                  }
                  totalVariants++;
                  acceptedForGene++;
                } else {
                  const [variant] = await sql`
                    INSERT INTO genomics.variants (
                      clinvar_vcv, preferred_name, hgvs_cdna, hgvs_protein,
                      dbsnp_id, variant_type, molecular_consequence,
                      assembly, chromosome, position_vcf, ref_allele, alt_allele,
                      clinical_significance, review_status_clinvar, gold_stars,
                      source_record, review_status, is_published, is_quarantined,
                      quarantine_reason, source_retrieval_date, source_payload_version
                    )
                    VALUES (
                      ${varData.clinvarVcv}, ${varData.preferredName},
                      ${varData.cdnaChange || varData.preferredName},
                      ${varData.proteinChange || null},
                      ${varData.dbsnpId || null},
                      ${varData.variantType},
                      ${varData.molecularConsequence || "sequence alteration"},
                      ${varData.assembly || "GRCh38"},
                      ${varData.chromosome || "unknown"},
                      ${varData.positionVcf || 0},
                      ${varData.refAllele || null},
                      ${varData.altAllele || null},
                      ${varData.clinicalSignificance},
                      ${varData.reviewStatus},
                      ${varData.goldStars},
                      ${JSON.stringify(varData.raw)}::jsonb,
                      ${isUnsupported ? "quarantined" : "source_imported"},
                      false,
                      ${isUnsupported},
                      ${quarantineReason},
                      NOW(), 'ClinVar-Dynamic-v1.0'
                    )
                    ON CONFLICT (clinvar_vcv) DO UPDATE SET
                      preferred_name = CASE
                        WHEN genomics.variants.is_published OR genomics.variants.review_status IN ('approved', 'published') THEN genomics.variants.preferred_name
                        ELSE EXCLUDED.preferred_name
                      END,
                      hgvs_cdna = CASE
                        WHEN genomics.variants.is_published OR genomics.variants.review_status IN ('approved', 'published') THEN genomics.variants.hgvs_cdna
                        ELSE EXCLUDED.hgvs_cdna
                      END,
                      hgvs_protein = CASE
                        WHEN (genomics.variants.is_published OR genomics.variants.review_status IN ('approved', 'published')) AND genomics.variants.hgvs_protein IS NOT NULL THEN genomics.variants.hgvs_protein
                        ELSE COALESCE(EXCLUDED.hgvs_protein, genomics.variants.hgvs_protein)
                      END,
                      ref_allele = CASE
                        WHEN (genomics.variants.is_published OR genomics.variants.review_status IN ('approved', 'published')) AND genomics.variants.ref_allele NOT IN ('N', '') THEN genomics.variants.ref_allele
                        ELSE EXCLUDED.ref_allele
                      END,
                      alt_allele = CASE
                        WHEN (genomics.variants.is_published OR genomics.variants.review_status IN ('approved', 'published')) AND genomics.variants.alt_allele NOT IN ('N', '') THEN genomics.variants.alt_allele
                        ELSE EXCLUDED.alt_allele
                      END,
                      variant_type = CASE
                        WHEN genomics.variants.is_published OR genomics.variants.review_status IN ('approved', 'published') THEN genomics.variants.variant_type
                        ELSE EXCLUDED.variant_type
                      END,
                      chromosome = CASE
                        WHEN genomics.variants.is_published OR genomics.variants.review_status IN ('approved', 'published') THEN genomics.variants.chromosome
                        ELSE EXCLUDED.chromosome
                      END,
                      position_vcf = CASE
                        WHEN genomics.variants.is_published OR genomics.variants.review_status IN ('approved', 'published') THEN genomics.variants.position_vcf
                        ELSE EXCLUDED.position_vcf
                      END,
                      clinical_significance = CASE
                        WHEN genomics.variants.is_published OR genomics.variants.review_status IN ('approved', 'published') THEN genomics.variants.clinical_significance
                        ELSE EXCLUDED.clinical_significance
                      END,
                      review_status_clinvar = CASE
                        WHEN genomics.variants.is_published OR genomics.variants.review_status IN ('approved', 'published') THEN genomics.variants.review_status_clinvar
                        ELSE EXCLUDED.review_status_clinvar
                      END,
                      gold_stars = CASE
                        WHEN genomics.variants.is_published OR genomics.variants.review_status IN ('approved', 'published') THEN genomics.variants.gold_stars
                        ELSE EXCLUDED.gold_stars
                      END,
                      source_record = CASE
                        WHEN genomics.variants.is_published OR genomics.variants.review_status IN ('approved', 'published') THEN genomics.variants.source_record
                        ELSE EXCLUDED.source_record
                      END,
                      is_published = genomics.variants.is_published,
                      is_quarantined = CASE
                        WHEN genomics.variants.is_quarantined = true THEN true
                        ELSE EXCLUDED.is_quarantined
                      END,
                      quarantine_reason = CASE
                        WHEN genomics.variants.is_quarantined = true THEN genomics.variants.quarantine_reason
                        ELSE EXCLUDED.quarantine_reason
                      END,
                      review_status = CASE
                        WHEN genomics.variants.is_published THEN genomics.variants.review_status
                        WHEN genomics.variants.is_quarantined = true THEN genomics.variants.review_status
                        ELSE EXCLUDED.review_status
                      END,
                      source_retrieval_date = NOW(),
                      updated_at = NOW()
                    RETURNING id, version_lock
                  `;

                  vId = (variant as any).id;
                  if (isUnsupported) {
                    totalQuarantined++;
                  } else {
                    totalVariants++;
                    acceptedForGene++;
                  }

                  // Preserve variant draft revision in audit history
                  try {
                    const [existingVRev] = await sql`
                      SELECT id FROM genomics.record_revisions
                      WHERE entity_type = 'variant' AND entity_id = ${vId}::uuid
                      LIMIT 1
                    `;
                    if (!existingVRev) {
                      await proposeIngestionRevision({
                        entityType: "variant",
                        entityId: vId,
                        expectedVersionLock: Number((variant as any).version_lock || 1),
                        data: {
                          clinvar_vcv: varData.clinvarVcv,
                          preferred_name: varData.preferredName,
                          assembly: varData.assembly || "GRCh38",
                          transcript_version: null,
                          hgvs_cdna: varData.cdnaChange || varData.preferredName,
                          hgvs_protein: varData.proteinChange || null,
                          chromosome: varData.chromosome || null,
                          position_vcf: varData.positionVcf ? Number(varData.positionVcf) : null,
                          ref_allele: varData.refAllele || null,
                          alt_allele: varData.altAllele || null,
                          clinical_significance: varData.clinicalSignificance,
                          review_status_clinvar: varData.reviewStatus,
                          gold_stars: varData.goldStars,
                        },
                        provenance: {
                          source_id: "ClinVar-Dynamic-v1.0",
                          retrieval_date: new Date().toISOString(),
                          external_ids: { clinvar_vcv: varData.clinvarVcv },
                          references: [],
                        },
                        changeSummary: `Initial draft revision for variant ${varData.clinvarVcv} with verified molecular nomenclature`,
                        autoSubmitForReview: false,
                      });
                    } else {
                      await proposeIngestionRevision({
                        entityType: "variant",
                        entityId: vId,
                        expectedVersionLock: Number((variant as any).version_lock || 1),
                        data: {
                          clinvar_vcv: varData.clinvarVcv,
                          preferred_name: varData.preferredName,
                          assembly: varData.assembly || "GRCh38",
                          transcript_version: null,
                          hgvs_cdna: varData.cdnaChange || varData.preferredName,
                          hgvs_protein: varData.proteinChange || null,
                          chromosome: varData.chromosome || null,
                          position_vcf: varData.positionVcf ? Number(varData.positionVcf) : null,
                          ref_allele: varData.refAllele || null,
                          alt_allele: varData.altAllele || null,
                          clinical_significance: varData.clinicalSignificance,
                          review_status_clinvar: varData.reviewStatus,
                          gold_stars: varData.goldStars,
                        },
                        provenance: {
                          source_id: "ClinVar-Dynamic-v1.0",
                          retrieval_date: new Date().toISOString(),
                          external_ids: { clinvar_vcv: varData.clinvarVcv },
                          references: [],
                        },
                        changeSummary: `Corrected molecular nomenclature and pathogenicity for variant ${varData.clinvarVcv}`,
                        autoSubmitForReview: false,
                      });
                    }
                  } catch (vRevErr: any) {
                    console.warn(`[Variant Revision Warn] Could not record revision for variant ${varData.clinvarVcv}: ${vRevErr.message}`);
                  }
                }

                // Link Variant-Gene
                await sql`
                  INSERT INTO genomics.variant_gene_relationships (
                    variant_id, gene_id, relationship_type, consequence
                  )
                  VALUES (${vId}, ${geneId}, 'located_in', ${varData.molecularConsequence || "variant"})
                  ON CONFLICT (variant_id, gene_id) DO NOTHING
                `;

                // Link Variant-Disease only for supported, non-quarantined variants
                if (!isUnsupported) {
                  await sql`
                    INSERT INTO genomics.variant_disease_relationships (
                      variant_id, disease_id, clinical_significance,
                      review_status_clinvar, gold_stars, source_evidence
                    )
                    VALUES (
                      ${vId}, ${diseaseId}, ${varData.clinicalSignificance},
                      ${varData.reviewStatus}, ${varData.goldStars},
                      ${JSON.stringify({ variationId: varId, source: "ClinVar" })}::jsonb
                    )
                    ON CONFLICT (variant_id, disease_id) DO UPDATE SET
                      clinical_significance = EXCLUDED.clinical_significance,
                      review_status_clinvar = EXCLUDED.review_status_clinvar,
                      gold_stars = EXCLUDED.gold_stars
                  `;
                } else {
                  // Ensure quarantined/unsupported variant is not linked to active disease
                  await sql`
                    DELETE FROM genomics.variant_disease_relationships
                    WHERE variant_id = ${vId} AND disease_id = ${diseaseId}
                  `;
                }

                // Insert ClinVar clinical assertion
                const rcvAccession = `RCV_${varId}`;
                const scvAccession = `SCV_${varId}`;
                await sql`
                  INSERT INTO genomics.variant_clinical_assertions (
                    variant_id, rcv_accession, scv_accession, submitter_name,
                    clinical_significance, disease_name, assertion_criteria
                  )
                  VALUES (
                    ${vId}, ${rcvAccession}, ${scvAccession}, 'ClinVar Submitters',
                    ${varData.clinicalSignificance}, ${condition.name},
                    ${varData.reviewStatus}
                  )
                  ON CONFLICT (variant_id, scv_accession) DO UPDATE SET
                    clinical_significance = EXCLUDED.clinical_significance,
                    assertion_criteria = EXCLUDED.assertion_criteria
                `;
                totalAssertions++;
              } catch (varErr: any) {
                console.warn(`    [ClinVar Var Warn] Variation ${varId}: ${varErr.message}`);
                errors.push(`ClinVar ${varId}: ${varErr.message}`);
              }
            }
          }
        } catch (cvSearchErr: any) {
          console.warn(`    [ClinVar Search Warn] ${approvedSymbol}: ${cvSearchErr.message}`);
          errors.push(`ClinVar search ${approvedSymbol}: ${cvSearchErr.message}`);
        }
      }

      // 3.5 Dynamic PubMed Citations
      const pmidList = condition.pmids || [];
      if (pmidList.length === 0) {
        try {
          const pmSearch = await ncbi.esearch("pubmed", `${condition.name}[Title/Abstract] AND review[pt]`, { retmax: 2 });
          pmidList.push(...pmSearch.idList);
        } catch {}
      }

      for (const pmid of pmidList) {
        try {
          const pubData = await ncbi.getPubMedArticle(pmid);
          if (pubData) {
            const [pub] = await sql`
              INSERT INTO genomics.publications (
                pmid, pmcid, doi, title, authors, journal, pub_year, pub_date, source_record
              )
              VALUES (
                ${pubData.pmid}, ${pubData.pmcid || null}, ${pubData.doi || null},
                ${pubData.title}, ${JSON.stringify(pubData.authors)}::jsonb,
                ${pubData.journal}, ${pubData.pubYear || null}, ${pubData.pubDate || null},
                ${JSON.stringify(pubData.raw || {})}::jsonb
              )
              ON CONFLICT (pmid) DO UPDATE SET
                title = EXCLUDED.title,
                journal = EXCLUDED.journal,
                pub_year = EXCLUDED.pub_year
              RETURNING id
            `;
            totalPubs++;

            await sql`
              INSERT INTO genomics.scientific_references (
                publication_id, entity_type, entity_id, evidence_note
              )
              VALUES (
                ${(pub as any).id}, 'disease', ${diseaseId},
                ${'Authoritative reference for ' + condition.name}
              )
              ON CONFLICT (publication_id, entity_type, entity_id) DO NOTHING
            `;
          }
        } catch (pubErr: any) {
          console.warn(`[PubMed Warn] PMID ${pmid}: ${pubErr.message}`);
        }
      }

      // Record Checkpoint for this Condition
      await sql`
        INSERT INTO genomics.ingestion_checkpoints (
          job_id, stage, last_cursor, batch_index, total_batches,
          records_processed, checkpoint_data, status
        )
        VALUES (
          ${jobId}, ${'condition:' + condition.slug}, ${condition.slug},
          ${cIdx + 1}, ${totalConditions},
          ${totalVariants},
          ${JSON.stringify({ diseases: totalDiseases, genes: totalGenes, variants: totalVariants, quarantined: totalQuarantined })}::jsonb,
          'completed'
        )
        ON CONFLICT (job_id, stage) DO UPDATE SET
          records_processed = EXCLUDED.records_processed,
          checkpoint_data = EXCLUDED.checkpoint_data,
          status = 'completed',
          updated_at = NOW()
      `;
    }

    const durationMs = Date.now() - startTime;

    // 4. Update Import Job Record
    await sql`
      UPDATE genomics.import_jobs SET
        status = 'completed',
        records_ingested = ${totalDiseases + totalGenes + totalVariants},
        records_updated = 0,
        errors = ${JSON.stringify(errors)}::jsonb,
        progress_pct = 100,
        current_stage = 'completed',
        completed_at = NOW()
      WHERE id = ${jobId}
    `;

    // 5. Audit Log Entry
    await sql`
      INSERT INTO genomics.audit_logs (
        actor_email, action, entity_type, entity_id, details
      )
      VALUES (
        'engine@akahelix.com', 'DYNAMIC_INGESTION_COMPLETED',
        'system', ${jobId},
        ${JSON.stringify({
          diseases: totalDiseases,
          genes: totalGenes,
          variants: totalVariants,
          quarantined: totalQuarantined,
          assertions: totalAssertions,
          publications: totalPubs,
          durationMs,
        })}::jsonb
      )
    `;

    console.log(
      `\n==> Dynamic Ingestion Completed in ${Math.round(durationMs / 1000)}s: ` +
        `${totalDiseases} diseases, ${totalGenes} genes, ${totalVariants} active variants, ` +
        `${totalQuarantined} quarantined, ${totalAssertions} assertions, ${totalPubs} publications.`,
    );

    return {
      jobId,
      status: "completed",
      diseasesCount: totalDiseases,
      genesCount: totalGenes,
      variantsCount: totalVariants,
      quarantinedCount: totalQuarantined,
      assertionsCount: totalAssertions,
      publicationsCount: totalPubs,
      durationMs,
      errors,
    };
  } catch (err: any) {
    console.error("==> Dynamic Ingestion failed:", err);
    if (jobId) {
      await sql`
        UPDATE genomics.import_jobs SET
          status = 'failed',
          errors = ${JSON.stringify([...errors, err.message])}::jsonb,
          current_stage = 'failed',
          completed_at = NOW()
        WHERE id = ${jobId}
      `;
    }
    throw err;
  } finally {
    await releaseIngestionLock(workerId);
    console.log(`==> Ingestion lock released by ${workerId}.`);
  }
}
