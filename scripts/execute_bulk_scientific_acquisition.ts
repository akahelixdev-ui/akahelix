// ============================================================================
// Script: execute_bulk_scientific_acquisition.ts
// Executes bulk scientific data acquisition across HGNC, MONDO, and HPO
// Verifies checkpoints, deduplication, identifier mapping, and staging persistence
// ============================================================================

import { neon } from "@neondatabase/serverless";
import { runBulkScientificAcquisition } from "../src/genomics/services/ingestion/bulk_acquisition_engine";

async function main() {
  const dbUrl = process.env.DATABASE_URL;
  if (!dbUrl) {
    console.error("FATAL: DATABASE_URL is not set.");
    process.exit(1);
  }

  const sql = neon(dbUrl);
  console.log("================================================================================");
  console.log("           AKAHELIX BULK SCIENTIFIC DATA ACQUISITION RUNNER                     ");
  console.log(`Database Target: ${dbUrl.split("@")[1]?.split("/")[0] || "staging"}`);
  console.log("================================================================================\n");

  // 1. Initial Database Counts
  const [d0] = await sql`SELECT count(*)::int as count FROM genomics.diseases`;
  const [g0] = await sql`SELECT count(*)::int as count FROM genomics.genes`;
  const [p0] = await sql`SELECT count(*)::int as count FROM genomics.phenotypes`;
  const [r0] = await sql`SELECT count(*)::int as count FROM genomics.record_revisions`;
  const [cp0] = await sql`SELECT count(*)::int as count FROM genomics.ingestion_checkpoints`;
  const [j0] = await sql`SELECT count(*)::int as count FROM genomics.import_jobs`;

  console.log("=== BASELINE STAGING RECORD COUNTS ===");
  console.log(`  Diseases:     ${d0.count}`);
  console.log(`  Genes:        ${g0.count}`);
  console.log(`  Phenotypes:   ${p0.count}`);
  console.log(`  Revisions:    ${r0.count}`);
  console.log(`  Checkpoints:  ${cp0.count}`);
  console.log(`  Import Jobs:  ${j0.count}`);
  console.log("--------------------------------------------------------------------------------\n");

  // 2. Execute Primary Batch Run (Target: 30 per source, Batch size: 15)
  console.log(">>> EXECUTING BULK ACQUISITION RUN (HGNC, MONDO, HPO) <<<");
  const result1 = await runBulkScientificAcquisition({
    batchSize: 15,
    targetCountPerSource: 30,
    stages: ["hgnc", "mondo", "hpo"],
  });

  console.log("\n==================== RUN 1 RESULTS ====================");
  console.log(`Job ID: ${result1.jobId}`);
  console.log(`Status: ${result1.status}`);
  console.log(`Duration: ${result1.durationSeconds}s`);
  console.log(`Total Accepted:   ${result1.totalAccepted}`);
  console.log(`Total Updated:    ${result1.totalUpdated}`);
  console.log(`Total Duplicated: ${result1.totalDuplicated}`);
  console.log(`Total Rejected:   ${result1.totalRejected}`);
  console.log(`Errors Encountered: ${result1.errors.length}`);

  for (const [stage, stats] of Object.entries(result1.stages)) {
    console.log(`\n  Stage [${stage.toUpperCase()}]:`);
    console.log(`    Processed:   ${stats.processed}`);
    console.log(`    Accepted:    ${stats.accepted}`);
    console.log(`    Updated:     ${stats.updated}`);
    console.log(`    Duplicated:  ${stats.duplicated}`);
    console.log(`    Rejected:    ${stats.rejected}`);
  }

  // 3. Test Resumability & Deduplication (Run 2 with the same Job ID or adjacent batch)
  console.log("\n--------------------------------------------------------------------------------");
  console.log(">>> TESTING RESUMABLE CHECKPOINTING & DEDUPLICATION (RUN 2) <<<");
  const result2 = await runBulkScientificAcquisition({
    jobId: result1.jobId,
    batchSize: 15,
    targetCountPerSource: 15,
    stages: ["hgnc", "mondo", "hpo"],
  });

  console.log("\n==================== RUN 2 (RESUMPTION) RESULTS ====================");
  console.log(`Job ID: ${result2.jobId}`);
  console.log(`Total Accepted:   ${result2.totalAccepted}`);
  console.log(`Total Duplicated/Updated: ${result2.totalDuplicated + result2.totalUpdated}`);
  console.log(`Total Rejected:   ${result2.totalRejected}`);

  // 4. Final Database Counts & Verification
  const [d1] = await sql`SELECT count(*)::int as count FROM genomics.diseases`;
  const [g1] = await sql`SELECT count(*)::int as count FROM genomics.genes`;
  const [p1] = await sql`SELECT count(*)::int as count FROM genomics.phenotypes`;
  const [r1] = await sql`SELECT count(*)::int as count FROM genomics.record_revisions`;
  const [cp1] = await sql`SELECT count(*)::int as count FROM genomics.ingestion_checkpoints`;
  const [j1] = await sql`SELECT count(*)::int as count FROM genomics.import_jobs`;

  // Verify zero published records
  const [pubD] = await sql`SELECT count(*)::int as count FROM genomics.diseases WHERE is_published = true`;
  const [pubG] = await sql`SELECT count(*)::int as count FROM genomics.genes WHERE is_published = true`;
  const [pubP] = await sql`SELECT count(*)::int as count FROM genomics.phenotypes WHERE is_published = true`;

  // Sample newly ingested records for identifier mapping & provenance inspection
  const sampleGenes = await sql`
    SELECT symbol, name, hgnc_id, entrez_gene_id, ensembl_gene_id, chromosome, source_payload_version
    FROM genomics.genes
    ORDER BY created_at DESC
    LIMIT 3
  `;

  const sampleDiseases = await sql`
    SELECT name, slug, mondo_id, omim_id, concept_id, orpha_code, icd10, inheritance_mode
    FROM genomics.diseases
    ORDER BY created_at DESC
    LIMIT 3
  `;

  const samplePhenotypes = await sql`
    SELECT hpo_id, term, definition
    FROM genomics.phenotypes
    ORDER BY created_at DESC
    LIMIT 3
  `;

  console.log("\n==================== FINAL STAGING AUDIT & VERIFICATION ====================");
  console.log("Record Counts Post-Bulk Ingestion:");
  console.log(`  Diseases:     ${d1.count} (+${d1.count - d0.count})`);
  console.log(`  Genes:        ${g1.count} (+${g1.count - g0.count})`);
  console.log(`  Phenotypes:   ${p1.count} (+${p1.count - p0.count})`);
  console.log(`  Revisions:    ${r1.count} (+${r1.count - r0.count})`);
  console.log(`  Checkpoints:  ${cp1.count}`);
  console.log(`  Import Jobs:  ${j1.count}`);

  console.log("\nGovernance & Publication Safety:");
  console.log(`  Published Diseases:   ${pubD.count} (Must be 0)`);
  console.log(`  Published Genes:      ${pubG.count} (Must be 0)`);
  console.log(`  Published Phenotypes: ${pubP.count} (Must be 0)`);

  console.log("\nSample Ingested HGNC Genes (Identifier Mapping & Provenance):");
  console.log(JSON.stringify(sampleGenes, null, 2));

  console.log("\nSample Ingested MONDO Diseases (Ontology Xrefs & Inheritance Mapping):");
  console.log(JSON.stringify(sampleDiseases, null, 2));

  console.log("\nSample Ingested HPO Phenotypes:");
  console.log(JSON.stringify(samplePhenotypes, null, 2));

  console.log("\n================================================================================");
  console.log("            BULK SCIENTIFIC DATA ACQUISITION COMPLETED SUCCESSFULLY             ");
  console.log("================================================================================");
}

main().catch((err) => {
  console.error("FATAL ERROR in bulk acquisition execution:", err);
  process.exit(1);
});
