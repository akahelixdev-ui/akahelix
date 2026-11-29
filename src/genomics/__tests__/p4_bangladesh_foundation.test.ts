import { describe, it, expect } from "vitest";
import {
  validateEntityPayload,
  PublicationPayloadSchema,
  PopulationStudyPayloadSchema,
  DiseasePayloadSchema,
  VariantPayloadSchema,
  GenePayloadSchema,
} from "../services/versioning.server";

describe("P4 — Bangladesh Scientific Foundation", () => {
  describe("Publication — flexible identifiers", () => {
    it("accepts PMID-only publication", () => {
      const result = PublicationPayloadSchema.safeParse({
        pmid: "38492011",
        title: "Beta-thalassemia in Bangladesh: a systematic review",
        pub_year: 2024,
      });
      expect(result.success).toBe(true);
    });

    it("accepts DOI-only publication (no PMID)", () => {
      const result = PublicationPayloadSchema.safeParse({
        doi: "10.1016/j.jgo.2024.101234",
        title: "Carrier frequency of HBB mutations in Bangladesh",
        pub_year: 2023,
      });
      expect(result.success).toBe(true);
    });

    it("accepts citation_key-only publication (local journal)", () => {
      const result = PublicationPayloadSchema.safeParse({
        citation_key: "BD-JGS-2022-001",
        title: "Hemoglobinopathy survey in Sylhet region",
        journal: "Bangladesh Journal of Genetics",
        pub_year: 2022,
      });
      expect(result.success).toBe(true);
    });

    it("rejects publication with no identifier", () => {
      const result = PublicationPayloadSchema.safeParse({
        title: "Some publication with no ID",
      });
      expect(result.success).toBe(false);
    });
  });

  describe("PopulationStudy — validation", () => {
    const validStudy = {
      study_code: "BD-THAL-DHAKA-2019",
      title: "Beta-thalassemia carrier study in Dhaka",
      entity_type: "disease" as const,
      entity_id: "11111111-1111-1111-1111-111111111111",
      country: "Bangladesh",
      division: "Dhaka",
      observation_scope: "study_location" as const,
      cohort_size: 450,
      affected_count: 12,
      carrier_count: 85,
      carrier_frequency: 0.088889,
      study_methodology: "Targeted sequencing of HBB gene in referred patients",
    };

    it("accepts a valid population study", () => {
      const result = PopulationStudyPayloadSchema.safeParse(validStudy);
      expect(result.success).toBe(true);
    });

    it("rejects if affected_count exceeds cohort_size", () => {
      const result = PopulationStudyPayloadSchema.safeParse({
        ...validStudy,
        affected_count: 500, // > cohort_size 450
      });
      expect(result.success).toBe(false);
    });

    it("rejects if carrier_count exceeds cohort_size", () => {
      const result = PopulationStudyPayloadSchema.safeParse({
        ...validStudy,
        carrier_count: 500,
      });
      expect(result.success).toBe(false);
    });

    it("rejects carrier_frequency outside 0–1", () => {
      const result = PopulationStudyPayloadSchema.safeParse({
        ...validStudy,
        carrier_frequency: 1.5,
      });
      expect(result.success).toBe(false);
    });

    it("rejects cohort_size of zero", () => {
      const result = PopulationStudyPayloadSchema.safeParse({
        ...validStudy,
        cohort_size: 0,
      });
      expect(result.success).toBe(false);
    });

    it("accepts study with null frequencies (data not available)", () => {
      const result = PopulationStudyPayloadSchema.safeParse({
        ...validStudy,
        carrier_frequency: null,
        allele_frequency: null,
        prevalence_per_100k: null,
      });
      expect(result.success).toBe(true);
    });
  });

  describe("Disease — classification fields", () => {
    it("accepts disease with disease_category", () => {
      const result = DiseasePayloadSchema.safeParse({
        slug: "beta-thalassemia",
        name: "Beta-thalassemia",
        disease_category: "Hemoglobinopathy",
        inheritance_mode: "Autosomal recessive",
        diagnostic_procedures: ["HPLC", "Hb electrophoresis", "Molecular genetic testing"],
        clinical_biochemical_findings: ["Low MCV", "Low MCH", "Elevated HbA2"],
        treatment_management: {
          pharmacological: "Hydroxyurea for selected patients",
          supportive: "Blood transfusion for transfusion-dependent patients",
          monitoring: "Annual ferritin and cardiac MRI for transfused patients",
        },
      });
      expect(result.success).toBe(true);
    });
  });

  describe("Variant — molecular and novelty fields", () => {
    it("accepts variant with functional evidence and nucleotide accession", () => {
      const result = VariantPayloadSchema.safeParse({
        preferred_name: "NM_000518.5(HBB):c.19G>A (p.Glu7Lys)",
        nucleotide_accession: "NM_000518.5",
        protein_accession: "NP_000509.1",
        assembly: "GRCh38",
        functional_evidence: {
          in_vitro: "Altered protein stability demonstrated in erythrocyte model",
          in_silico: "CADD score 32.5; PolyPhen-2 probably damaging",
        },
        is_novel: false,
      });
      expect(result.success).toBe(true);
    });

    it("requires novelty_evidence when is_novel is true", () => {
      const result = VariantPayloadSchema.safeParse({
        preferred_name: "NM_000518.5(HBB):c.1A>T",
        assembly: "GRCh38",
        is_novel: true,
        novelty_evidence: "", // empty — should fail
      });
      expect(result.success).toBe(false);
    });

    it("accepts novel variant with sufficient novelty_evidence", () => {
      const result = VariantPayloadSchema.safeParse({
        preferred_name: "NM_000518.5(HBB):c.1A>T",
        assembly: "GRCh38",
        is_novel: true,
        novelty_evidence: "Not found in ClinVar, gnomAD, or LOVD; first reported in Bangladeshi cohort.",
      });
      expect(result.success).toBe(true);
    });
  });

  describe("Gene — molecular accessions", () => {
    it("accepts gene with RefSeq accessions", () => {
      const result = GenePayloadSchema.safeParse({
        symbol: "HBB",
        name: "hemoglobin subunit beta",
        nucleotide_accession: "NM_000518.5",
        protein_accession: "NP_000509.1",
      });
      expect(result.success).toBe(true);
    });
  });

  describe("validateEntityPayload integration", () => {
    it("validates population_study through the dispatcher", () => {
      const result = validateEntityPayload("population_study", {
        study_code: "BD-SCD-CTG-2021",
        title: "Sickle cell disease study in Chittagong",
        entity_type: "disease",
        entity_id: "22222222-2222-2222-2222-222222222222",
        cohort_size: 200,
        study_methodology: "Hb electrophoresis and PCR-based genotyping",
      });
      expect(result).toHaveProperty("study_code", "BD-SCD-CTG-2021");
    });
  });
});
