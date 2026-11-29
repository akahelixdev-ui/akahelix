import { describe, it, expect, beforeAll } from "vitest";
import fs from "fs";
import path from "path";
import { neon } from "@neondatabase/serverless";
import {
  listRevisionsByState,
  getWorkspaceStats,
} from "../services/versioning.server";

// Self-loading .env fallback for test runner
if (!process.env["DATABASE_URL"]) {
  try {
    const envPath = path.resolve(process.cwd(), ".env");
    if (fs.existsSync(envPath)) {
      const envContent = fs.readFileSync(envPath, "utf-8");
      for (const line of envContent.split("\n")) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith("#")) continue;
        const eqIdx = trimmed.indexOf("=");
        if (eqIdx > 0) {
          const key = trimmed.slice(0, eqIdx).trim();
          let val = trimmed.slice(eqIdx + 1).trim();
          if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
            val = val.slice(1, -1);
          }
          if (!process.env[key]) {
            process.env[key] = val;
          }
        }
      }
    }
  } catch (err) {
    console.warn("Failed to load .env file for test suite:", err);
  }
}

describe("Review Queue Orphan Exclusion & Baseline Comparison (Staging)", () => {
  const dbUrl = process.env.DATABASE_URL;
  if (!dbUrl) {
    throw new Error("DATABASE_URL is required for staging tests");
  }
  const sql = neon(dbUrl);

  it("strictly excludes orphaned revisions whose parent scientific entity was deleted", async () => {
    // 1. Get total raw revisions count in immutable record_revisions
    const [rawTotal] = await sql`SELECT count(*)::int AS count FROM genomics.record_revisions`;
    expect(rawTotal.count).toBeGreaterThan(0);

    // 2. Query listRevisionsByState('all')
    const queueAll = await listRevisionsByState({ state: "all", limit: 500 });

    // 3. Confirm that all returned items have living parent records in their respective entity tables
    await Promise.all(
      queueAll.map(async (rev) => {
        if (rev.entity_type === "disease") {
          const [d] = await sql`SELECT id FROM genomics.diseases WHERE id = ${rev.entity_id}::uuid`;
          expect(d).toBeDefined();
          expect(d.id).toBe(rev.entity_id);
        } else if (rev.entity_type === "gene") {
          const [g] = await sql`SELECT id FROM genomics.genes WHERE id = ${rev.entity_id}::uuid`;
          expect(g).toBeDefined();
          expect(g.id).toBe(rev.entity_id);
        } else if (rev.entity_type === "variant") {
          const [v] = await sql`SELECT id FROM genomics.variants WHERE id = ${rev.entity_id}::uuid`;
          expect(v).toBeDefined();
          expect(v.id).toBe(rev.entity_id);
        }
      })
    );

    // 4. In a single batch query, identify how many revisions are orphaned
    const [orphanCheck] = await sql`
      SELECT count(*)::int AS orphan_count
      FROM genomics.record_revisions r
      WHERE NOT (
        (r.entity_type = 'disease' AND EXISTS (SELECT 1 FROM genomics.diseases d WHERE d.id = r.entity_id))
        OR (r.entity_type = 'gene' AND EXISTS (SELECT 1 FROM genomics.genes g WHERE g.id = r.entity_id))
        OR (r.entity_type = 'variant' AND EXISTS (SELECT 1 FROM genomics.variants v WHERE v.id = r.entity_id))
        OR (r.entity_type = 'phenotype' AND EXISTS (SELECT 1 FROM genomics.phenotypes p WHERE p.id = r.entity_id))
        OR (r.entity_type = 'publication' AND EXISTS (SELECT 1 FROM genomics.publications pub WHERE pub.id = r.entity_id))
        OR (r.entity_type = 'population_study' AND EXISTS (SELECT 1 FROM genomics.population_studies ps WHERE ps.id = r.entity_id))
        OR (r.entity_type = 'disease_gene' AND EXISTS (SELECT 1 FROM genomics.disease_gene_relationships dgr WHERE dgr.id = r.entity_id))
        OR (r.entity_type = 'variant_gene' AND EXISTS (SELECT 1 FROM genomics.variant_gene_relationships vgr WHERE vgr.id = r.entity_id))
        OR (r.entity_type = 'variant_disease' AND EXISTS (SELECT 1 FROM genomics.variant_disease_relationships vdr WHERE vdr.id = r.entity_id))
        OR (r.entity_type = 'disease_phenotype' AND EXISTS (SELECT 1 FROM genomics.disease_phenotype_relationships dpr WHERE dpr.id = r.entity_id))
      )
    `;

    expect(orphanCheck.orphan_count).toBeGreaterThan(0);
    expect(queueAll.length).toBe(rawTotal.count - orphanCheck.orphan_count);
  }, 45000);

  it("ensures workspace stats only count non-orphaned revisions", async () => {
    const stats = await getWorkspaceStats();
    const inReview = await listRevisionsByState({ state: "in_review", limit: 500 });
    const drafts = await listRevisionsByState({ state: "draft", limit: 500 });
    const approved = await listRevisionsByState({ state: "approved", limit: 500 });

    expect(stats.pending_reviews).toBe(inReview.length);
    expect(stats.draft_revisions).toBe(drafts.length);
    expect(stats.approved_revisions).toBe(approved.length);
  }, 30000);

  it("preserves immutable revision history and never deletes orphaned revision rows", async () => {
    const [beforeCount] = await sql`SELECT count(*)::int AS count FROM genomics.record_revisions`;
    
    // Calling listRevisionsByState should never mutate or delete anything
    await listRevisionsByState({ state: "all" });
    await listRevisionsByState({ state: "in_review" });

    const [afterCount] = await sql`SELECT count(*)::int AS count FROM genomics.record_revisions`;
    expect(afterCount.count).toBe(beforeCount.count);
  });
});
