// ============================================================================
// AKAHELIX HGNC REST API Client
// Standardized Human Gene Nomenclature Committee Integration
// Provides authoritative gene symbols, HGNC IDs, chromosomal coordinates, and cross-refs.
// ============================================================================

export interface HgncGeneRecord {
  hgncId: string;
  symbol: string;
  name: string;
  status: string;
  locusType: string;
  locusGroup: string;
  chromosome: string;
  entrezGeneId?: string | undefined;
  ensemblGeneId?: string | undefined;
  uniprotId?: string | undefined;
  omimId?: string | undefined;
  raw: any;
}

export class HgncClient {
  private baseUrl = "https://rest.genenames.org";
  private cache = new Map<string, { data: HgncGeneRecord | null; expiresAt: number }>();
  private cacheTtlMs = 60 * 60 * 1000; // 1 hour

  /**
   * Fetch approved HGNC gene record by official or previous symbol.
   */
  public async getGeneBySymbol(symbol: string): Promise<HgncGeneRecord | null> {
    const cleanSym = symbol.trim().toUpperCase();
    const cacheKey = `symbol:${cleanSym}`;
    const cached = this.cache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.data;
    }

    try {
      const url = `${this.baseUrl}/fetch/symbol/${cleanSym}`;
      const res = await fetch(url, {
        headers: { Accept: "application/json" },
      });

      if (!res.ok) {
        if (res.status === 404) {
          this.cache.set(cacheKey, { data: null, expiresAt: Date.now() + this.cacheTtlMs });
          return null;
        }
        throw new Error(`HGNC fetch error (${res.status} ${res.statusText})`);
      }

      const json = await res.json();
      const docs = json?.response?.docs || [];
      if (docs.length === 0) {
        // Fallback: search aliases or prev symbols
        return await this.searchGene(cleanSym);
      }

      const doc = docs[0];
      const record = this.formatDoc(doc);
      this.cache.set(cacheKey, { data: record, expiresAt: Date.now() + this.cacheTtlMs });
      return record;
    } catch (err: any) {
      console.warn(`[HGNC Warn] Failed to fetch symbol ${cleanSym}:`, err.message);
      return null;
    }
  }

  /**
   * Search HGNC by query keyword, alias, or accession.
   */
  public async searchGene(query: string): Promise<HgncGeneRecord | null> {
    const cleanQ = query.trim();
    try {
      const url = `${this.baseUrl}/search/${encodeURIComponent(cleanQ)}`;
      const res = await fetch(url, {
        headers: { Accept: "application/json" },
      });

      if (!res.ok) return null;
      const json = await res.json();
      const docs = json?.response?.docs || [];
      if (docs.length === 0) return null;

      // Prefer exact symbol match or first approved entry
      const match = docs.find((d: any) => d.symbol?.toUpperCase() === cleanQ.toUpperCase()) || docs[0];
      return this.formatDoc(match);
    } catch {
      return null;
    }
  }

  /**
   * Fetch approved HGNC gene record directly by official HGNC ID (e.g. 'HGNC:1884').
   */
  public async getGeneByHgncId(hgncId: string): Promise<HgncGeneRecord | null> {
    const cleanId = hgncId.trim().toUpperCase();
    const cacheKey = `hgnc_id:${cleanId}`;
    const cached = this.cache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.data;
    }

    try {
      const url = `${this.baseUrl}/fetch/hgnc_id/${encodeURIComponent(cleanId)}`;
      const res = await fetch(url, {
        headers: { Accept: "application/json" },
      });
      if (!res.ok) return null;
      const json = await res.json();
      const docs = json?.response?.docs || [];
      if (docs.length === 0) return null;

      const record = this.formatDoc(docs[0]);
      this.cache.set(cacheKey, { data: record, expiresAt: Date.now() + this.cacheTtlMs });
      return record;
    } catch (err: any) {
      console.warn(`[HGNC Warn] Failed to fetch HGNC ID ${cleanId}:`, err.message);
      return null;
    }
  }

  /**
   * Fetch a batch of approved human genes from HGNC REST API with cursor pagination.
   */
  public async fetchApprovedBatch(start: number = 0, rows: number = 50): Promise<{
    total: number;
    start: number;
    items: { hgncId: string; symbol: string }[];
  }> {
    try {
      const url = `${this.baseUrl}/search/status:Approved?start=${start}&rows=${rows}`;
      const res = await fetch(url, {
        headers: { Accept: "application/json" },
      });
      if (!res.ok) {
        throw new Error(`HGNC search error (${res.status} ${res.statusText})`);
      }
      const json = await res.json();
      const numFound = Number(json?.response?.numFound || 0);
      const docs: any[] = json?.response?.docs || [];
      const items = docs
        .filter((d) => d.hgnc_id && d.symbol)
        .map((d) => ({
          hgncId: d.hgnc_id,
          symbol: d.symbol,
        }));
      return { total: numFound, start, items };
    } catch (err: any) {
      console.warn(`[HGNC Warn] fetchApprovedBatch failed (start: ${start}):`, err.message);
      return { total: 0, start, items: [] };
    }
  }

  private formatDoc(doc: any): HgncGeneRecord {
    const uniprot = Array.isArray(doc.uniprot_ids) ? doc.uniprot_ids[0] : doc.uniprot_ids;
    const omim = Array.isArray(doc.omim_id) ? doc.omim_id[0] : doc.omim_id;

    return {
      hgncId: doc.hgnc_id,
      symbol: doc.symbol,
      name: doc.name,
      status: doc.status || "Approved",
      locusType: doc.locus_type || "gene with protein product",
      locusGroup: doc.locus_group || "protein-coding gene",
      chromosome: doc.location || doc.chromosome || "unknown",
      entrezGeneId: doc.entrez_id ? String(doc.entrez_id) : undefined,
      ensemblGeneId: doc.ensembl_gene_id || undefined,
      uniprotId: uniprot ? String(uniprot) : undefined,
      omimId: omim ? String(omim) : undefined,
      raw: doc,
    };
  }
}

export const hgnc = new HgncClient();
