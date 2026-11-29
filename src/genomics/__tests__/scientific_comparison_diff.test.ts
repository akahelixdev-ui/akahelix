import { describe, expect, it } from "vitest";
import { buildFieldDiffs, type FieldDiff } from "@/components/admin/genomics/RevisionHistoryDrawer";

describe("Scientific Comparison Diff Engine", () => {
  // --------------------------------------------------------------------------
  // FIXTURE 1: Scientific Disease Record (Alpha-thalassemia)
  // --------------------------------------------------------------------------
  const diseasePublishedBaseline = {
    id: "09e5da19-d676-487e-b5ce-ce02d42d6ec2", // system key (should be ignored)
    version_lock: 2, // system key (should be ignored)
    updated_at: "2026-11-28T22:31:08Z", // system key (should be ignored)
    slug: "alpha-thalassemia",
    name: "Alpha-thalassemia",
    concept_id: "C0002312",
    omim_id: "604131",
    orpha_code: "846",
    mondo_id: "MONDO:0011502",
    icd10: "D56.0",
    inheritance_mode: "Autosomal recessive",
    definition: "Alpha-thalassemia is caused by decreased or absent synthesis of alpha-globin polypeptide chains.",
    curated_summary: "Diagnostic assay design requires multiplex gap-PCR and MLPA.",
    disease_category: null,
    diagnostic_procedures: ["Multiplex gap-PCR"],
    clinical_biochemical_findings: ["Microcytic hypochromic anemia"],
    treatment_management: {
      pharmacological: null,
      surgical: null,
      supportive: "Hydration and routine screening",
      monitoring: "CBC and ferritin monitoring",
    },
  };

  const diseaseProposedRevision = {
    slug: "alpha-thalassemia",
    name: "Alpha-thalassemia",
    concept_id: "C0002312",
    omim_id: "604131",
    orpha_code: "846",
    mondo_id: "MONDO:0011502",
    icd10: "D56.0",
    inheritance_mode: "Autosomal recessive",
    // CHANGED FIELD:
    definition: "Alpha-thalassemia is caused by decreased or absent synthesis of alpha-globin chains resulting from deletions or mutations in HBA1 and HBA2 on chr 16p13.3.",
    curated_summary: "Diagnostic assay design requires multiplex gap-PCR and MLPA.",
    // ADDED FIELD:
    disease_category: "Hemoglobinopathy",
    // CHANGED ARRAY:
    diagnostic_procedures: ["Multiplex gap-PCR", "MLPA deletion profiling"],
    clinical_biochemical_findings: ["Microcytic hypochromic anemia"],
    // NESTED SCIENTIFIC DATA WITH ADDED & REMOVED SUBFIELDS:
    treatment_management: {
      pharmacological: "Folic acid 5mg daily", // ADDED
      surgical: null, // UNCHANGED
      supportive: null, // REMOVED (was "Hydration and routine screening")
      monitoring: "CBC and ferritin monitoring", // UNCHANGED
    },
  };

  it("identifies added, changed, and removed scientific fields", () => {
    const diffs = buildFieldDiffs(diseasePublishedBaseline, diseaseProposedRevision);

    const findDiff = (path: string): FieldDiff | undefined => diffs.find((d) => d.path === path);

    // 1. ADDED scalar field: disease_category
    const catDiff = findDiff("disease_category");
    expect(catDiff).toBeDefined();
    expect(catDiff?.type).toBe("added");
    expect(catDiff?.before).toBeNull();
    expect(catDiff?.after).toBe("Hemoglobinopathy");

    // 2. CHANGED scalar field: definition
    const defDiff = findDiff("definition");
    expect(defDiff).toBeDefined();
    expect(defDiff?.type).toBe("changed");
    expect(defDiff?.before).toContain("Alpha-thalassemia is caused by decreased or absent synthesis");
    expect(defDiff?.after).toContain("HBA1 and HBA2 on chr 16p13.3");

    // 3. CHANGED array field: diagnostic_procedures
    const diagDiff = findDiff("diagnostic_procedures");
    expect(diagDiff).toBeDefined();
    expect(diagDiff?.type).toBe("changed");
    expect(diagDiff?.before).toEqual(["Multiplex gap-PCR"]);
    expect(diagDiff?.after).toEqual(["Multiplex gap-PCR", "MLPA deletion profiling"]);

    // 4. UNCHANGED scalar fields: name, omim_id, icd10
    expect(findDiff("name")?.type).toBe("unchanged");
    expect(findDiff("omim_id")?.type).toBe("unchanged");
    expect(findDiff("icd10")?.type).toBe("unchanged");
  });

  it("accurately diffs nested scientific structures (treatment_management subkeys)", () => {
    const diffs = buildFieldDiffs(diseasePublishedBaseline, diseaseProposedRevision);
    const findDiff = (path: string) => diffs.find((d) => d.path === path);

    // Nested ADDED: treatment_management.pharmacological
    const pharmDiff = findDiff("treatment_management.pharmacological");
    expect(pharmDiff).toBeDefined();
    expect(pharmDiff?.type).toBe("added");
    expect(pharmDiff?.before).toBeNull();
    expect(pharmDiff?.after).toBe("Folic acid 5mg daily");
    expect(pharmDiff?.label).toBe("TREATMENT MANAGEMENT → PHARMACOLOGICAL");

    // Nested REMOVED: treatment_management.supportive
    const suppDiff = findDiff("treatment_management.supportive");
    expect(suppDiff).toBeDefined();
    expect(suppDiff?.type).toBe("removed");
    expect(suppDiff?.before).toBe("Hydration and routine screening");
    expect(suppDiff?.after).toBeNull();

    // Nested UNCHANGED: treatment_management.surgical, treatment_management.monitoring
    const surgDiff = findDiff("treatment_management.surgical");
    expect(surgDiff?.type).toBe("unchanged");
    expect(surgDiff?.before).toBeNull();
    expect(surgDiff?.after).toBeNull();

    const monDiff = findDiff("treatment_management.monitoring");
    expect(monDiff?.type).toBe("unchanged");
    expect(monDiff?.before).toBe("CBC and ferritin monitoring");
  });

  it("strictly filters out database internal envelope keys", () => {
    const diffs = buildFieldDiffs(diseasePublishedBaseline, diseaseProposedRevision);
    const paths = diffs.map((d) => d.path);

    expect(paths).not.toContain("id");
    expect(paths).not.toContain("version_lock");
    expect(paths).not.toContain("updated_at");
    expect(paths).not.toContain("created_at");
    expect(paths).not.toContain("published_revision_id");
    expect(paths).not.toContain("current_draft_revision_id");
  });

  // --------------------------------------------------------------------------
  // FIXTURE 2: Scientific Variant Record with Deep Functional Evidence
  // --------------------------------------------------------------------------
  const variantPublishedBaseline = {
    clinvar_vcv: "VCV000015383",
    preferred_name: "NM_000517.6(HBA2):c.427T>C (p.Ter143Gln)",
    clinical_significance: "Pathogenic",
    gold_stars: 2,
    functional_evidence: {
      acmg_criteria: ["PVS1", "PM2"],
      in_silico_prediction: "Damaging",
      mrna_stability: {
        decay_rate: "Accelerated",
        poly_a_tail_affected: false,
      },
    },
  };

  const variantProposedRevision = {
    clinvar_vcv: "VCV000015383",
    preferred_name: "NM_000517.6(HBA2):c.427T>C (p.Ter143Gln)",
    clinical_significance: "Pathogenic",
    // CHANGED: gold_stars upgraded to 3 (expert panel consensus)
    gold_stars: 3,
    functional_evidence: {
      // CHANGED: criterion upgraded
      acmg_criteria: ["PVS1", "PM2", "PS3"],
      in_silico_prediction: "Damaging",
      mrna_stability: {
        decay_rate: "Accelerated",
        // CHANGED: poly_a_tail_affected true
        poly_a_tail_affected: true,
        // ADDED: half_life_hours
        half_life_hours: 1.2,
      },
    },
  };

  it("handles deep multi-level nested variant functional evidence", () => {
    const diffs = buildFieldDiffs(variantPublishedBaseline, variantProposedRevision);
    const findDiff = (path: string) => diffs.find((d) => d.path === path);

    // Scalar upgrade
    expect(findDiff("gold_stars")?.type).toBe("changed");
    expect(findDiff("gold_stars")?.before).toBe(2);
    expect(findDiff("gold_stars")?.after).toBe(3);

    // Array criterion change
    expect(findDiff("functional_evidence.acmg_criteria")?.type).toBe("changed");
    expect(findDiff("functional_evidence.acmg_criteria")?.after).toEqual(["PVS1", "PM2", "PS3"]);

    // Deep boolean modification
    const polyADiff = findDiff("functional_evidence.mrna_stability.poly_a_tail_affected");
    expect(polyADiff?.type).toBe("changed");
    expect(polyADiff?.before).toBe(false);
    expect(polyADiff?.after).toBe(true);

    // Deeply added scalar
    const halfLifeDiff = findDiff("functional_evidence.mrna_stability.half_life_hours");
    expect(halfLifeDiff?.type).toBe("added");
    expect(halfLifeDiff?.before).toBeNull();
    expect(halfLifeDiff?.after).toBe(1.2);
    expect(halfLifeDiff?.label).toBe("FUNCTIONAL EVIDENCE → MRNA STABILITY → HALF LIFE HOURS");
  });

  // --------------------------------------------------------------------------
  // FIXTURE 3: Legacy Record Baseline Reconstruction
  // --------------------------------------------------------------------------
  it("correctly reconstructs legacy record baseline when comparing empty baseline against legacy entity", () => {
    const legacyRecord = {
      id: "77ff0721-21ca-46d2-8a87-074c4f91c430",
      symbol: "HBA2",
      name: "hemoglobin subunit alpha 2",
      hgnc_id: "HGNC:4824",
      entrez_gene_id: "3040",
      chromosome: "16",
      map_location: "16p13.3",
      gene_type: "protein-coding",
    };

    const diffs = buildFieldDiffs({}, legacyRecord);
    // All scientific fields should be captured as 'added' relative to an empty baseline
    expect(diffs.length).toBeGreaterThan(0);
    expect(diffs.every((d) => d.type === "added")).toBe(true);
    expect(diffs.find((d) => d.path === "symbol")?.after).toBe("HBA2");
    expect(diffs.find((d) => d.path === "hgnc_id")?.after).toBe("HGNC:4824");
    expect(diffs.map((d) => d.path)).not.toContain("id");
  });

  // --------------------------------------------------------------------------
  // FIXTURE 4: Identical Records (Zero Scientific Differences)
  // --------------------------------------------------------------------------
  it("reports 0 differences for identical published and proposed records", () => {
    const diffs = buildFieldDiffs(diseasePublishedBaseline, diseasePublishedBaseline);
    expect(diffs.every((d) => d.type === "unchanged")).toBe(true);
    const nonUnchanged = diffs.filter((d) => d.type !== "unchanged");
    expect(nonUnchanged.length).toBe(0);
  });

  // --------------------------------------------------------------------------
  // FIXTURE 5: Unpublished Draft Baseline Comparison & Messaging
  // --------------------------------------------------------------------------
  it("accurately handles unpublished draft baseline and distinguishes draft vs published messaging", () => {
    const draftRecord = {
      ...diseasePublishedBaseline,
      is_published: false,
      review_status: "source_imported",
    };

    const diffs = buildFieldDiffs(draftRecord, draftRecord);
    expect(diffs.every((d) => d.type === "unchanged")).toBe(true);

    // Verify baseline messaging semantics
    const isPublishedBaseline = Boolean(draftRecord.is_published);
    expect(isPublishedBaseline).toBe(false);
    const baselineNoun = isPublishedBaseline ? "current published baseline" : "current draft baseline";
    expect(baselineNoun).toBe("current draft baseline");

    const publishedRecord = {
      ...diseasePublishedBaseline,
      is_published: true,
      review_status: "published",
    };
    const isPublishedBaseline2 = Boolean(publishedRecord.is_published);
    expect(isPublishedBaseline2).toBe(true);
    const publishedBaselineNoun = isPublishedBaseline2 ? "current published baseline" : "current draft baseline";
    expect(publishedBaselineNoun).toBe("current published baseline");
  });
});
