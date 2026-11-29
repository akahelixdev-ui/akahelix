import { describe, it, expect, beforeAll, afterAll } from "vitest";
import fs from "fs";
import path from "path";
import { neon } from "@neondatabase/serverless";
import { Route } from "@/routes/api/genomics";

// Self-loading .env fallback for test runner
if (!process.env["DATABASE_URL"]) {
  try {
    const envPath = path.resolve(process.cwd(), ".env");
    if (fs.existsSync(envPath)) {
      const envContent = fs.readFileSync(envPath, "utf-8");
      for (const line of envContent.split("\n")) {
        const match = line.match(/^\s*([\w.-]+)\s*=\s*(.*)?\s*$/);
        if (match && match[1]) {
          const key = match[1];
          let value = (match[2] || "").trim();
          if (value.startsWith('"') && value.endsWith('"')) value = value.slice(1, -1);
          if (value.startsWith("'") && value.endsWith("'")) value = value.slice(1, -1);
          process.env[key] = value;
        }
      }
    }
  } catch {}
}

describe("Population Studies Public Statistics Publication Filter Regression Test", () => {
  const dbUrl = process.env["DATABASE_URL"]!;
  const sql = neon(dbUrl);
  const testRunId = `filter-test-${Date.now().toString().slice(-6)}`;

  // Test study codes
  const codePublished = `BD-TEST-${testRunId}-PUBLISHED`;
  const codeApproved = `BD-TEST-${testRunId}-APPROVED`;
  const codeDraft = `BD-TEST-${testRunId}-DRAFT`;
  const codeInReview = `BD-TEST-${testRunId}-IN-REVIEW`;
  const codeRejected = `BD-TEST-${testRunId}-REJECTED`;
  const codeQuarantined = `BD-TEST-${testRunId}-QUARANTINED`;
  const codeQuarantinedFlag = `BD-TEST-${testRunId}-FLAGGED`;

  let testDiseaseId: string;

  beforeAll(async () => {
    // 1. Get an existing published disease to attach population studies to
    const [existingDisease] = await sql`SELECT id FROM genomics.diseases LIMIT 1`;
    testDiseaseId = existingDisease?.id || "00000000-0000-0000-0000-000000000001";

    // 2. Insert test studies covering all visibility states:
    // (a) Published, non-quarantined -> MUST BE VISIBLE
    await sql`
      INSERT INTO genomics.population_studies (
        study_code, title, entity_type, entity_id, country, division,
        cohort_size, affected_count, carrier_count,
        carrier_frequency, allele_frequency, prevalence_per_100k,
        study_methodology, review_status, is_published, is_quarantined
      ) VALUES (
        ${codePublished}, 'Published Bangladesh Study', 'disease', ${testDiseaseId}::uuid, 'Bangladesh', 'Dhaka',
        500, 25, 100, 0.200000, 0.100000, 50.0000,
        'HPLC and DNA sequencing', 'published', true, false
      )
    `;

    // (b) Approved (prior to final publish status update), non-quarantined -> MUST BE VISIBLE
    await sql`
      INSERT INTO genomics.population_studies (
        study_code, title, entity_type, entity_id, country, division,
        cohort_size, affected_count, carrier_count,
        carrier_frequency, allele_frequency, prevalence_per_100k,
        study_methodology, review_status, is_published, is_quarantined
      ) VALUES (
        ${codeApproved}, 'Approved Bangladesh Study', 'disease', ${testDiseaseId}::uuid, 'Bangladesh', 'Chittagong',
        300, 15, 60, 0.200000, 0.100000, 50.0000,
        'HPLC and DNA sequencing', 'approved', true, false
      )
    `;

    // (c) Draft, unpublished -> MUST BE EXCLUDED
    await sql`
      INSERT INTO genomics.population_studies (
        study_code, title, entity_type, entity_id, country, division,
        cohort_size, affected_count, carrier_count,
        carrier_frequency, allele_frequency, prevalence_per_100k,
        study_methodology, review_status, is_published, is_quarantined
      ) VALUES (
        ${codeDraft}, 'Unpublished Draft Study', 'disease', ${testDiseaseId}::uuid, 'Bangladesh', 'Sylhet',
        200, 10, 40, 0.200000, 0.100000, 50.0000,
        'Draft methodology', 'draft', false, false
      )
    `;

    // (d) In-review, unpublished -> MUST BE EXCLUDED
    await sql`
      INSERT INTO genomics.population_studies (
        study_code, title, entity_type, entity_id, country, division,
        cohort_size, affected_count, carrier_count,
        carrier_frequency, allele_frequency, prevalence_per_100k,
        study_methodology, review_status, is_published, is_quarantined
      ) VALUES (
        ${codeInReview}, 'In-Review Study', 'disease', ${testDiseaseId}::uuid, 'Bangladesh', 'Rajshahi',
        150, 5, 20, 0.133333, 0.066667, 33.3333,
        'Review methodology', 'in_review', false, false
      )
    `;

    // (e) Rejected, unpublished -> MUST BE EXCLUDED
    await sql`
      INSERT INTO genomics.population_studies (
        study_code, title, entity_type, entity_id, country, division,
        cohort_size, affected_count, carrier_count,
        carrier_frequency, allele_frequency, prevalence_per_100k,
        study_methodology, review_status, is_published, is_quarantined
      ) VALUES (
        ${codeRejected}, 'Rejected Study', 'disease', ${testDiseaseId}::uuid, 'Bangladesh', 'Khulna',
        100, 2, 10, 0.100000, 0.050000, 20.0000,
        'Flawed methodology', 'rejected', false, false
      )
    `;

    // (f) Quarantined via review_status -> MUST BE EXCLUDED
    await sql`
      INSERT INTO genomics.population_studies (
        study_code, title, entity_type, entity_id, country, division,
        cohort_size, affected_count, carrier_count,
        carrier_frequency, allele_frequency, prevalence_per_100k,
        study_methodology, review_status, is_published, is_quarantined
      ) VALUES (
        ${codeQuarantined}, 'Quarantined Status Study', 'disease', ${testDiseaseId}::uuid, 'Bangladesh', 'Barisal',
        100, 2, 10, 0.100000, 0.050000, 20.0000,
        'Contaminated cohort', 'quarantined', true, true
      )
    `;

    // (g) Quarantined via is_quarantined flag -> MUST BE EXCLUDED
    await sql`
      INSERT INTO genomics.population_studies (
        study_code, title, entity_type, entity_id, country, division,
        cohort_size, affected_count, carrier_count,
        carrier_frequency, allele_frequency, prevalence_per_100k,
        study_methodology, review_status, is_published, is_quarantined
      ) VALUES (
        ${codeQuarantinedFlag}, 'Quarantined Flagged Study', 'disease', ${testDiseaseId}::uuid, 'Bangladesh', 'Rangpur',
        100, 2, 10, 0.100000, 0.050000, 20.0000,
        'Flagged cohort', 'published', true, true
      )
    `;
  });

  afterAll(async () => {
    // Teardown: purge all test fixtures from staging database
    await sql`
      DELETE FROM genomics.population_studies
      WHERE study_code LIKE ${`BD-TEST-${testRunId}-%`}
    `;
  });

  it("returns published, non-quarantined studies in /api/genomics?action=statistics", async () => {
    const handler = Route.options.server?.handlers?.GET;
    expect(handler).toBeDefined();

    const request = new Request("http://localhost:8082/api/genomics?action=statistics");
    const response = await handler!({ request } as any);
    expect(response.status).toBe(200);

    const data = await response.json();
    expect(Array.isArray(data.studies)).toBe(true);

    const studyCodes: string[] = data.studies.map((s: any) => s.study_code);

    // 1. Published and approved non-quarantined studies MUST be returned
    expect(studyCodes).toContain(codePublished);
    expect(studyCodes).toContain(codeApproved);

    // 2. Unpublished studies MUST be excluded
    expect(studyCodes).not.toContain(codeDraft);
    expect(studyCodes).not.toContain(codeInReview);
    expect(studyCodes).not.toContain(codeRejected);

    // 3. Quarantined studies MUST be excluded
    expect(studyCodes).not.toContain(codeQuarantined);
    expect(studyCodes).not.toContain(codeQuarantinedFlag);
  });

  it("verifies HTTP response directly over live dev server endpoint", async () => {
    const res = await fetch("http://localhost:8082/api/genomics?action=statistics");
    expect(res.status).toBe(200);

    const data = await res.json();
    const studyCodes: string[] = data.studies.map((s: any) => s.study_code);

    // Both published and approved non-quarantined studies must be visible over HTTP
    expect(studyCodes).toContain(codePublished);
    expect(studyCodes).toContain(codeApproved);

    // All unpublished and quarantined studies must be excluded
    expect(studyCodes).not.toContain(codeDraft);
    expect(studyCodes).not.toContain(codeInReview);
    expect(studyCodes).not.toContain(codeRejected);
    expect(studyCodes).not.toContain(codeQuarantined);
    expect(studyCodes).not.toContain(codeQuarantinedFlag);
  });
});
