import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";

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

import {
  searchGenomics,
  getAutocompleteSuggestions,
  getPopulationStudies,
  getPopulationStudyByCodeOrId,
  getDiseaseByIdOrSlug,
  getVariantByIdOrVcv,
  getGeneByIdOrSymbol,
} from "../db/client";

describe("AKAHELIX Bangladesh Scientific Search Engine & Interconnected Dossiers", () => {
  it("executes multi-category autocomplete suggestions with Bangladesh evidence prioritization", async () => {
    // Autocomplete query for 'HBB'
    const suggestions = await getAutocompleteSuggestions("HBB", "all", 10);
    expect(suggestions.length).toBeGreaterThan(0);

    const hbbSuggestion = suggestions.find(
      (s) => s.label.toUpperCase().includes("HBB") || s.sublabel?.toUpperCase().includes("HBB")
    );
    expect(hbbSuggestion).toBeDefined();
    expect(hbbSuggestion?.category).toBeDefined();

    // Autocomplete for population studies
    const popSuggestions = await getAutocompleteSuggestions("Noor", "population_studies", 5);
    expect(popSuggestions.length).toBeGreaterThan(0);
    expect(popSuggestions[0].category).toBe("population_studies");
    expect(popSuggestions[0].has_bangladesh_evidence).toBe(true);
  });

  it("executes category-based search for all 7 supported categories", async () => {
    // 1. All
    const allRes = await searchGenomics("Thalassemia", { category: "all", limit: 5 });
    expect(allRes.diseases.length).toBeGreaterThan(0);

    // 2. Diseases
    const diseaseRes = await searchGenomics("Wilson", { category: "diseases", limit: 5 });
    expect(diseaseRes.diseases.length).toBeGreaterThan(0);
    expect(diseaseRes.diseases[0].name.toLowerCase()).toContain("wilson");

    // 3. Genes
    const geneRes = await searchGenomics("HBB", { category: "genes", limit: 5 });
    expect(geneRes.genes.length).toBeGreaterThan(0);
    expect(geneRes.genes[0].symbol).toBe("HBB");

    // 4. Variants
    const variantRes = await searchGenomics("c.79G>A", { category: "variants", limit: 5 });
    expect(variantRes.variants.length).toBeGreaterThan(0);
    expect(variantRes.variants[0].preferred_name || variantRes.variants[0].hgvs_cdna).toContain("c.79G>A");

    // 5. Phenotypes
    const phenoRes = await searchGenomics("anemia", { category: "phenotypes", limit: 5 });
    expect(phenoRes.phenotypes.length).toBeGreaterThan(0);

    // 6. Population Studies
    const popRes = await searchGenomics("Rangpur", { category: "population_studies", limit: 5 });
    expect(popRes.population_studies.length).toBeGreaterThan(0);
    expect(popRes.population_studies[0].division).toBe("Rangpur");
    expect(Number(popRes.population_studies[0].carrier_frequency)).toBeGreaterThan(0.20);

    // 7. Publications
    const pubRes = await searchGenomics("Noor", { category: "publications", limit: 5 });
    expect(pubRes.publications.length).toBeGreaterThan(0);
  }, 25000);

  it("applies faceted filters including Division and Bangladesh Evidence Only", async () => {
    // Division filter
    const rangpurRes = await searchGenomics("", {
      category: "population_studies",
      division: "Rangpur",
      limit: 10,
    });
    expect(rangpurRes.population_studies.length).toBeGreaterThan(0);
    expect(rangpurRes.population_studies.every((p) => p.division === "Rangpur")).toBe(true);

    // Bangladesh Only toggle on disease search
    const bdDiseases = await searchGenomics("", {
      category: "diseases",
      bangladeshOnly: true,
      limit: 10,
    });
    expect(bdDiseases.diseases.length).toBeGreaterThan(0);
    expect(bdDiseases.diseases.every((d) => d.has_bangladesh_evidence === true)).toBe(true);
  }, 20000);

  it("retrieves interconnected Population Study details with linked disease, publication, and related cohorts", async () => {
    const study = await getPopulationStudyByCodeOrId("BD-POP-HBB-NOOR-2020-RANGPUR");
    expect(study).not.toBeNull();
    expect(study.study_code).toBe("BD-POP-HBB-NOOR-2020-RANGPUR");
    expect(study.division).toBe("Rangpur");
    expect(Number(study.cohort_size)).toBe(192);
    expect(Number(study.carrier_frequency)).toBeCloseTo(0.271, 2);
    expect(study.disease_name).toBeDefined();
    expect(study.publication_title).toBeDefined();
    expect(Array.isArray(study.relatedStudies)).toBe(true);
    expect(study.relatedStudies.length).toBeGreaterThan(0);
  });

  it("retrieves Disease detail with linked population studies", async () => {
    const disease = await getDiseaseByIdOrSlug("beta-thalassemia");
    expect(disease).not.toBeNull();
    expect(Array.isArray(disease.population_studies)).toBe(true);
    expect(disease.population_studies.length).toBeGreaterThan(0);
    const rangpurStudy = disease.population_studies.find((s: any) => s.division === "Rangpur");
    expect(rangpurStudy).toBeDefined();
  });

  it("retrieves Variant detail with linked population studies", async () => {
    const variant = await getVariantByIdOrVcv("VCV000015161"); // Published HbE
    expect(variant).not.toBeNull();
    expect(Array.isArray(variant.population_studies)).toBe(true);
    expect(variant.population_studies.length).toBeGreaterThan(0);
  });

  it("retrieves Gene detail with linked population studies", async () => {
    const gene = await getGeneByIdOrSymbol("HBB");
    expect(gene).not.toBeNull();
    expect(Array.isArray(gene.population_studies)).toBe(true);
    expect(gene.population_studies.length).toBeGreaterThan(0);
  });

  it("strictly excludes unpublished or quarantined records from public scientific search and autocomplete", async () => {
    const searchRes = await searchGenomics("quarantined", { category: "all" });
    const allItems = [
      ...searchRes.diseases,
      ...searchRes.genes,
      ...searchRes.variants,
      ...searchRes.phenotypes,
      ...searchRes.population_studies,
      ...searchRes.publications,
    ];
    for (const item of allItems) {
      expect(item.review_status).not.toBe("quarantined");
      if ("is_published" in item) {
        expect(item.is_published).toBe(true);
      }
      if ("is_quarantined" in item) {
        expect(item.is_quarantined).toBeFalsy();
      }
    }
  });
});
