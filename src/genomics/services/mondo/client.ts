// ============================================================================
// AKAHELIX Monarch Disease Ontology (MONDO) REST Client
// Provides authoritative disease ontology terms, definitions, cross-references
// (OMIM, Orphanet, MedGen CUI, ICD-10), and clinical inheritance modes.
// ============================================================================

export interface MondoDiseaseRecord {
  mondoId: string;
  name: string;
  slug: string;
  definition?: string | undefined;
  omimId?: string | undefined;
  orphaCode?: string | undefined;
  conceptId?: string | undefined;
  icd10?: string | undefined;
  inheritanceMode?: string | undefined;
  synonyms: string[];
  raw: any;
}

export class MondoClient {
  private baseUrl = "https://api.monarchinitiative.org/v3/api";
  private cache = new Map<string, { data: MondoDiseaseRecord | null; expiresAt: number }>();
  private cacheTtlMs = 60 * 60 * 1000; // 1 hour

  /**
   * Format name to standard slug.
   */
  public generateSlug(name: string): string {
    return name
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
  }

  /**
   * Fetch full disease record from Monarch by MONDO ID.
   */
  public async getDisease(mondoId: string): Promise<MondoDiseaseRecord | null> {
    const cleanId = mondoId.trim().toUpperCase();
    if (!cleanId.startsWith("MONDO:")) {
      console.warn(`[MONDO Warn] Invalid MONDO ID format: ${mondoId}`);
      return null;
    }

    const cacheKey = `entity:${cleanId}`;
    const cached = this.cache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.data;
    }

    try {
      const url = `${this.baseUrl}/entity/${encodeURIComponent(cleanId)}`;
      const res = await fetch(url, {
        headers: { Accept: "application/json" },
      });

      if (!res.ok) {
        if (res.status === 404) {
          this.cache.set(cacheKey, { data: null, expiresAt: Date.now() + this.cacheTtlMs });
          return null;
        }
        throw new Error(`MONDO API error ${res.status}: ${res.statusText}`);
      }

      const json = await res.json();
      if (!json || !json.id) return null;

      const record = this.formatEntity(json);
      this.cache.set(cacheKey, { data: record, expiresAt: Date.now() + this.cacheTtlMs });
      return record;
    } catch (err: any) {
      console.warn(`[MONDO Warn] Failed to fetch ${cleanId}:`, err.message);
      return null;
    }
  }

  /**
   * Search / list diseases from Monarch with pagination.
   */
  public async searchDiseases(params: {
    query?: string;
    limit?: number;
    offset?: number;
  }): Promise<{ total: number; items: { id: string; name: string; description?: string }[] }> {
    const limit = Math.min(100, Math.max(1, params.limit || 20));
    const offset = Math.max(0, params.offset || 0);
    const qParam = params.query ? `&q=${encodeURIComponent(params.query)}` : "";
    const url = `${this.baseUrl}/search?category=biolink:Disease${qParam}&limit=${limit}&offset=${offset}`;

    try {
      const res = await fetch(url, {
        headers: { Accept: "application/json" },
      });
      if (!res.ok) {
        throw new Error(`MONDO search error ${res.status}: ${res.statusText}`);
      }
      const json = await res.json();
      const rawItems = Array.isArray(json?.items) ? json.items : [];
      const items = rawItems
        .filter((it: any) => it.id && it.id.startsWith("MONDO:"))
        .map((it: any) => ({
          id: it.id,
          name: it.name || "Unknown Disease",
          description: it.description || undefined,
        }));
      return {
        total: Number(json?.total || 0),
        items,
      };
    } catch (err: any) {
      console.warn(`[MONDO Warn] Search failed:`, err.message);
      return { total: 0, items: [] };
    }
  }

  /**
   * Map raw xrefs array into structured disease identifiers.
   */
  public formatEntity(data: any): MondoDiseaseRecord {
    const rawXrefs: string[] = Array.isArray(data.xref) ? data.xref : [];

    let omimId: string | undefined;
    let orphaCode: string | undefined;
    let conceptId: string | undefined;
    let icd10: string | undefined;

    for (const ref of rawXrefs) {
      if (ref.startsWith("OMIM:") && !omimId) {
        omimId = ref.replace(/^OMIM:/, "").trim();
      } else if (ref.startsWith("Orphanet:") && !orphaCode) {
        orphaCode = ref.replace(/^Orphanet:/, "").trim();
      } else if (ref.startsWith("UMLS:") && !conceptId) {
        conceptId = ref.replace(/^UMLS:/, "").trim();
      } else if (ref.startsWith("MEDGEN:") && !conceptId) {
        // Fallback to MedGen if UMLS not encountered
        conceptId = `C${ref.replace(/^MEDGEN:/, "").padStart(7, "0")}`;
      } else if (ref.startsWith("ICD10CM:") && !icd10) {
        icd10 = ref.replace(/^ICD10CM:/, "").trim();
      } else if (ref.startsWith("ICD10WHO:") && !icd10) {
        icd10 = ref.replace(/^ICD10WHO:/, "").trim();
      }
    }

    let inheritanceMode: string | undefined;
    if (data.inheritance && typeof data.inheritance === "object") {
      const iname = String(data.inheritance.name || "");
      if (iname.toLowerCase().includes("autosomal dominant")) inheritanceMode = "Autosomal dominant";
      else if (iname.toLowerCase().includes("autosomal recessive")) inheritanceMode = "Autosomal recessive";
      else if (iname.toLowerCase().includes("x-linked dominant")) inheritanceMode = "X-linked dominant";
      else if (iname.toLowerCase().includes("x-linked recessive")) inheritanceMode = "X-linked recessive";
      else if (iname.toLowerCase().includes("x-linked")) inheritanceMode = "X-linked";
      else if (iname.toLowerCase().includes("mitochondrial")) inheritanceMode = "Mitochondrial";
      else if (iname) inheritanceMode = iname;
    }

    const name = data.name || "Unknown Disease";
    const slug = this.generateSlug(name);

    return {
      mondoId: data.id,
      name,
      slug,
      definition: data.description || undefined,
      omimId,
      orphaCode,
      conceptId,
      icd10,
      inheritanceMode,
      synonyms: Array.isArray(data.synonyms) ? data.synonyms : [],
      raw: data,
    };
  }
}

export const mondo = new MondoClient();
