import crypto from "node:crypto";
import { neon } from "@neondatabase/serverless";
import * as XLSX from "xlsx";
import type { AuthenticatedUser } from "../auth.server";
import { hgnc } from "../hgnc/client";
import { hpo } from "../hpo/client";
import { ncbi } from "../ncbi/client";
import {
  createSignedR2DownloadUrl,
  getR2KeyPrefix,
  isR2Configured,
  putR2Object,
  scanAndValidateUpload,
  UploadSecurityError,
} from "../storage/r2.server";
import {
  createDraftRecord,
  validateEntityPayload,
  VersioningError,
  type VersionedEntityType,
} from "../versioning.server";

export type ImportFormat = "csv" | "tsv" | "xlsx" | "json";
export type ExternalSource = "hgnc" | "clinvar" | "pubmed" | "hpo";

export class ImportError extends Error {
  status: number;
  code: string;
  details?: unknown;
  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = "ImportError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

function getSql(overrideUrl?: string) {
  const url = overrideUrl || process.env["DATABASE_URL"];
  if (!url) throw new Error("DATABASE_URL is required");
  return neon(url);
}

const TEMPLATE_COLUMNS: Record<string, { headers: string[]; sample: Record<string, unknown> }> = {
  disease: {
    headers: ["slug", "name", "concept_id", "omim_id", "mondo_id", "inheritance_mode", "definition"],
    sample: {
      slug: "example-inherited-disorder",
      name: "Example Inherited Disorder",
      concept_id: "C0000001",
      omim_id: "600001",
      mondo_id: "MONDO:0000001",
      inheritance_mode: "Autosomal recessive",
      definition: "Curated clinical definition for example disorder.",
    },
  },
  gene: {
    headers: ["symbol", "name", "hgnc_id", "entrez_gene_id", "chromosome", "cytogenetic_location", "gene_type", "summary"],
    sample: {
      symbol: "EXAMPLE1",
      name: "Example Gene 1",
      hgnc_id: "HGNC:99999",
      entrez_gene_id: "99999",
      chromosome: "11",
      cytogenetic_location: "11p15.4",
      gene_type: "protein-coding",
      summary: "Curated gene summary.",
    },
  },
  variant: {
    headers: [
      "clinvar_vcv",
      "preferred_name",
      "assembly",
      "transcript_version",
      "hgvs_cdna",
      "hgvs_protein",
      "chromosome",
      "position_vcf",
      "ref_allele",
      "alt_allele",
      "clinical_significance",
      "gold_stars",
    ],
    sample: {
      clinvar_vcv: "VCV000999999",
      preferred_name: "NM_000518.5(HBB):c.100G>A",
      assembly: "GRCh38",
      transcript_version: "NM_000518.5",
      hgvs_cdna: "NM_000518.5:c.100G>A",
      hgvs_protein: "NP_000509.1:p.Val34Ile",
      chromosome: "11",
      position_vcf: 5226900,
      ref_allele: "G",
      alt_allele: "A",
      clinical_significance: "Uncertain significance",
      gold_stars: 1,
    },
  },
  phenotype: {
    headers: ["hpo_id", "term", "definition"],
    sample: {
      hpo_id: "HP:0001903",
      term: "Anemia",
      definition: "A reduction in erythrocytes volume or hemoglobin concentration.",
    },
  },
  publication: {
    headers: ["pmid", "doi", "title", "journal", "pub_year", "authors"],
    sample: {
      pmid: "38000001",
      doi: "10.1000/example.2026",
      title: "Example Genomics Study",
      journal: "Nature Genetics",
      pub_year: 2026,
      authors: "Smith J, Doe A",
    },
  },
};

export function generateImportTemplate(entityType: string, format: ImportFormat): {
  body: string | Uint8Array;
  contentType: string;
  filename: string;
} {
  const tpl = TEMPLATE_COLUMNS[entityType];
  if (!tpl) {
    throw new ImportError(400, "INVALID_ENTITY_TYPE", `No import template defined for '${entityType}'.`);
  }
  const filename = `akahelix_${entityType}_template.${format}`;
  if (format === "json") {
    return {
      body: JSON.stringify([tpl.sample], null, 2),
      contentType: "application/json",
      filename,
    };
  }
  if (format === "xlsx") {
    const ws = XLSX.utils.json_to_sheet([tpl.sample], { header: tpl.headers });
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, entityType);
    const buf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
    return {
      body: new Uint8Array(buf),
      contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      filename,
    };
  }
  const sep = format === "tsv" ? "\t" : ",";
  const escape = (v: unknown) => {
    const s = String(v ?? "");
    return s.includes(sep) || s.includes('"') || s.includes("\n") ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const headerLine = tpl.headers.join(sep);
  const rowLine = tpl.headers.map((h) => escape(tpl.sample[h])).join(sep);
  return {
    body: `${headerLine}\n${rowLine}\n`,
    contentType: format === "tsv" ? "text/tab-separated-values" : "text/csv",
    filename,
  };
}

function parseDelimitedText(text: string, delimiter: string): Record<string, string>[] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = "";
  let inQuotes = false;

  const clean = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    const next = clean[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentField += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentField += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      currentRow.push(currentField.trim());
      currentField = "";
    } else if (ch === "\n") {
      currentRow.push(currentField.trim());
      if (currentRow.some((c) => c.length > 0)) rows.push(currentRow);
      currentRow = [];
      currentField = "";
    } else {
      currentField += ch;
    }
  }
  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField.trim());
    if (currentRow.some((c) => c.length > 0)) rows.push(currentRow);
  }
  if (rows.length < 2) return [];
  const headers = rows[0]!.map((h) => h.trim());
  return rows.slice(1).map((vals) => {
    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      if (h) obj[h] = vals[idx] ?? "";
    });
    return obj;
  });
}

function coerceRowTypes(entityType: VersionedEntityType, raw: Record<string, any>): Record<string, any> {
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(raw)) {
    out[k] = v === "" ? undefined : v;
  }
  if (entityType === "variant") {
    if (out["position_vcf"] !== undefined) out["position_vcf"] = Number(out["position_vcf"]);
    if (out["gold_stars"] !== undefined) out["gold_stars"] = Number(out["gold_stars"]);
  }
  if (entityType === "publication") {
    if (out["pub_year"] !== undefined) out["pub_year"] = Number(out["pub_year"]);
    if (typeof out["authors"] === "string") {
      out["authors"] = out["authors"].split(/[;,]/).map((s: string) => s.trim()).filter(Boolean);
    }
  }
  return out;
}

function getNaturalKey(entityType: VersionedEntityType, payload: Record<string, any>): string {
  switch (entityType) {
    case "disease":
      return `slug:${payload["slug"]}`;
    case "gene":
      return `symbol:${payload["symbol"]}`;
    case "variant":
      return payload["clinvar_vcv"]
        ? `vcv:${payload["clinvar_vcv"]}`
        : `coord:${payload["assembly"]}:${payload["chromosome"]}:${payload["position_vcf"]}:${payload["ref_allele"]}:${payload["alt_allele"]}`;
    case "phenotype":
      return `hpo:${payload["hpo_id"]}`;
    case "publication":
      return `pmid:${payload["pmid"]}`;
    default:
      return JSON.stringify(payload);
  }
}

export async function parseAndValidateBulkImport(params: {
  entityType: VersionedEntityType;
  filename: string;
  bytes: Uint8Array;
  format?: ImportFormat | undefined;
  columnMapping?: Record<string, string> | undefined;
  databaseUrl?: string | undefined;
}) {
  let scan: { sha256: string; ext: string };
  try {
    scan = await scanAndValidateUpload({
      filename: params.filename,
      bytes: params.bytes,
      allowedExtensions: ["csv", "tsv", "xlsx", "json"],
      maxBytes: 5 * 1024 * 1024,
    });
  } catch (err) {
    if (err instanceof UploadSecurityError) {
      throw new ImportError(422, err.code, err.message, { quarantineKey: err.quarantineKey });
    }
    throw err;
  }

  const format = (params.format || scan.ext) as ImportFormat;
  let rawRows: Record<string, any>[] = [];

  try {
    if (format === "json") {
      const parsed = JSON.parse(Buffer.from(params.bytes).toString("utf8"));
      if (!Array.isArray(parsed)) {
        throw new ImportError(400, "INVALID_JSON", "JSON import must be an array of record objects.");
      }
      rawRows = parsed;
    } else if (format === "xlsx") {
      const wb = XLSX.read(Buffer.from(params.bytes), { type: "buffer" });
      const firstSheet = wb.SheetNames[0];
      if (!firstSheet || !wb.Sheets[firstSheet]) {
        throw new ImportError(400, "EMPTY_WORKBOOK", "XLSX workbook contains no sheets.");
      }
      rawRows = XLSX.utils.sheet_to_json(wb.Sheets[firstSheet], { defval: "" });
    } else {
      const text = Buffer.from(params.bytes).toString("utf8");
      rawRows = parseDelimitedText(text, format === "tsv" ? "\t" : ",");
    }
  } catch (err) {
    if (err instanceof ImportError) throw err;
    throw new ImportError(400, "PARSE_ERROR", `Failed to parse ${format.toUpperCase()} file.`);
  }

  const headers = rawRows.length > 0 ? Object.keys(rawRows[0]!) : [];
  const mapping = params.columnMapping || {};

  const sql = getSql(params.databaseUrl);
  const seenKeys = new Set<string>();
  const acceptedRows: { rowNumber: number; payload: Record<string, any> }[] = [];
  const duplicateRows: { rowNumber: number; key: string; reason: string }[] = [];
  const rejectedRows: { rowNumber: number; error: string }[] = [];

  for (let i = 0; i < rawRows.length; i++) {
    const rowNumber = i + 1;
    const mapped: Record<string, any> = {};
    for (const [k, v] of Object.entries(rawRows[i]!)) {
      const targetKey = mapping[k] || k;
      mapped[targetKey] = v;
    }

    let validated: Record<string, any>;
    try {
      validated = validateEntityPayload(params.entityType, coerceRowTypes(params.entityType, mapped));
    } catch (err: any) {
      rejectedRows.push({
        rowNumber,
        error: err instanceof VersioningError ? JSON.stringify(err.details || err.message) : String(err?.message || err),
      });
      continue;
    }

    const natKey = getNaturalKey(params.entityType, validated);
    if (seenKeys.has(natKey)) {
      duplicateRows.push({ rowNumber, key: natKey, reason: "Duplicate row within uploaded file" });
      continue;
    }
    seenKeys.add(natKey);

    // Check DB duplicates
    let existsInDb = false;
    if (params.entityType === "disease") {
      const r = await sql`SELECT id FROM genomics.diseases WHERE slug = ${validated["slug"]} LIMIT 1`;
      existsInDb = r.length > 0;
    } else if (params.entityType === "gene") {
      const r = await sql`SELECT id FROM genomics.genes WHERE symbol = ${validated["symbol"]} LIMIT 1`;
      existsInDb = r.length > 0;
    } else if (params.entityType === "variant" && validated["clinvar_vcv"]) {
      const r = await sql`SELECT id FROM genomics.variants WHERE clinvar_vcv = ${validated["clinvar_vcv"]} LIMIT 1`;
      existsInDb = r.length > 0;
    } else if (params.entityType === "phenotype") {
      const r = await sql`SELECT id FROM genomics.phenotypes WHERE hpo_id = ${validated["hpo_id"]} LIMIT 1`;
      existsInDb = r.length > 0;
    } else if (params.entityType === "publication") {
      const r = await sql`SELECT id FROM genomics.publications WHERE pmid = ${validated["pmid"]} LIMIT 1`;
      existsInDb = r.length > 0;
    }

    if (existsInDb) {
      duplicateRows.push({ rowNumber, key: natKey, reason: "Record already exists in database" });
      continue;
    }

    acceptedRows.push({ rowNumber, payload: validated });
  }

  return {
    fileHash: scan.sha256,
    format,
    headers,
    totalRows: rawRows.length,
    previewRows: rawRows.slice(0, 10),
    acceptedRows,
    duplicateRows,
    rejectedRows,
  };
}

export async function executeBulkImport(params: {
  entityType: VersionedEntityType;
  filename: string;
  bytes: Uint8Array;
  format?: ImportFormat | undefined;
  columnMapping?: Record<string, string> | undefined;
  provenance?: Record<string, unknown> | undefined;
  actor: AuthenticatedUser;
  idempotencyKey?: string | undefined;
  allowDuplicateFile?: boolean | undefined;
  existingJobId?: string | undefined;
  databaseUrl?: string | undefined;
}) {
  const sql = getSql(params.databaseUrl);

  if (params.idempotencyKey) {
    const existing = await sql`
      SELECT * FROM genomics.import_jobs WHERE idempotency_key = ${params.idempotencyKey} LIMIT 1
    `;
    if (existing.length > 0) {
      return { deduplicated: true, job: existing[0] };
    }
  }

  const parsed = await parseAndValidateBulkImport({
    entityType: params.entityType,
    filename: params.filename,
    bytes: params.bytes,
    format: params.format,
    columnMapping: params.columnMapping,
    databaseUrl: params.databaseUrl,
  });

  if (!params.allowDuplicateFile) {
    const dupFile = await sql`
      SELECT id, job_name, status, created_at FROM genomics.import_jobs
      WHERE file_hash = ${parsed.fileHash} AND status != 'failed'
      LIMIT 1
    `;
    if (dupFile.length > 0) {
      throw new ImportError(
        409,
        "DUPLICATE_FILE",
        `An import job already processed this exact file (hash ${parsed.fileHash.slice(0, 12)}).`,
        dupFile[0]
      );
    }
  }

  // Archive original file to private R2
  const safeName = params.filename.replace(/[^a-zA-Z0-9._-]/g, "_");
  const dateFolder = new Date().toISOString().split("T")[0];
  let r2Key: string | null = null;
  if (isR2Configured()) {
    r2Key = `${getR2KeyPrefix()}imports/${dateFolder}/${Date.now()}-${safeName}`;
    await putR2Object(r2Key, params.bytes, "application/octet-stream");
  }

  let jobId = params.existingJobId;
  if (!jobId) {
    const [job] = await sql`
      INSERT INTO genomics.import_jobs (
        job_name, target_disease, status, job_type, entity_type, file_hash, r2_key,
        progress_pct, current_stage, created_by_email, idempotency_key, started_at, created_at
      )
      VALUES (
        ${`Bulk-${params.entityType}-${safeName}`.slice(0, 128)},
        ${params.entityType},
        'running',
        'bulk_file_import',
        ${params.entityType},
        ${parsed.fileHash},
        ${r2Key},
        10,
        'validated_creating_drafts',
        ${params.actor.email},
        ${params.idempotencyKey || null},
        NOW(),
        NOW()
      )
      RETURNING id
    `;
    jobId = (job as any).id;
  }

  let acceptedCount = 0;
  const runtimeErrors: any[] = [
    ...parsed.rejectedRows.map((r) => ({ type: "validation_error", ...r })),
    ...parsed.duplicateRows.map((d) => ({ type: "duplicate", ...d })),
  ];

  for (let idx = 0; idx < parsed.acceptedRows.length; idx++) {
    const [statusRow] = await sql`SELECT status FROM genomics.import_jobs WHERE id = ${jobId}::uuid`;
    if ((statusRow as any)?.status === "cancelled") {
      break;
    }

    const row = parsed.acceptedRows[idx]!;
    try {
      await createDraftRecord({
        entityType: params.entityType,
        data: row.payload,
        provenance: {
          source_id: "bulk_file_import",
          version_tag: safeName,
          external_ids: { import_job_id: String(jobId), file_hash: parsed.fileHash },
          ...(params.provenance || {}),
        },
        changeSummary: `Bulk import draft from ${safeName} (row ${row.rowNumber})`,
        actor: params.actor,
        databaseUrl: params.databaseUrl,
      });
      acceptedCount++;
    } catch (err: any) {
      runtimeErrors.push({
        type: err instanceof VersioningError ? err.code : "insert_error",
        rowNumber: row.rowNumber,
        error: err?.message || "Failed to create draft revision",
      });
    }
  }

  let r2ReportKey: string | null = null;
  const reportPayload = {
    jobId,
    filename: safeName,
    entityType: params.entityType,
    fileHash: parsed.fileHash,
    totalRows: parsed.totalRows,
    accepted: acceptedCount,
    rejected: parsed.rejectedRows.length,
    duplicates: parsed.duplicateRows.length,
    errors: runtimeErrors,
    generatedAt: new Date().toISOString(),
  };

  if (isR2Configured()) {
    r2ReportKey = `${getR2KeyPrefix()}reports/${dateFolder}/${jobId}-report.json`;
    await putR2Object(r2ReportKey, JSON.stringify(reportPayload, null, 2), "application/json");
  }

  const [finalJob] = await sql`
    UPDATE genomics.import_jobs
    SET status = CASE WHEN status = 'cancelled' THEN 'cancelled' ELSE 'completed' END,
        current_stage = CASE WHEN status = 'cancelled' THEN 'cancelled' ELSE 'completed' END,
        progress_pct = 100,
        records_ingested = ${acceptedCount},
        records_accepted = ${acceptedCount},
        records_rejected = ${parsed.rejectedRows.length},
        records_duplicated = ${parsed.duplicateRows.length},
        r2_report_key = ${r2ReportKey},
        errors = ${JSON.stringify(runtimeErrors)}::jsonb,
        completed_at = NOW()
    WHERE id = ${jobId}::uuid
    RETURNING *
  `;

  await sql`
    INSERT INTO genomics.audit_logs (actor_email, action, entity_type, entity_id, details)
    VALUES (
      ${params.actor.email},
      'BULK_FILE_IMPORT_DRAFTS',
      ${params.entityType},
      ${String(jobId)},
      ${JSON.stringify({
        filename: safeName,
        fileHash: parsed.fileHash,
        accepted: acceptedCount,
        rejected: parsed.rejectedRows.length,
        duplicates: parsed.duplicateRows.length,
        r2Key,
        r2ReportKey,
      })}::jsonb
    )
  `;

  return { deduplicated: false, job: finalJob, report: reportPayload };
}

export async function importExternalScientificRecord(params: {
  source: ExternalSource;
  identifier: string;
  actor: AuthenticatedUser;
  databaseUrl?: string | undefined;
}) {
  const id = params.identifier.trim();
  if (!id) throw new ImportError(400, "VALIDATION_ERROR", "Identifier is required.");

  let entityType: VersionedEntityType;
  let payload: Record<string, any>;
  let rawSnapshot: unknown;
  let versionTag = `${params.source}-${new Date().toISOString().split("T")[0]}`;

  if (params.source === "hgnc") {
    const gene = await hgnc.getGeneBySymbol(id.toUpperCase());
    if (!gene) throw new ImportError(404, "NOT_FOUND", `HGNC gene '${id}' not found.`);
    entityType = "gene";
    rawSnapshot = gene;
    payload = {
      symbol: gene.symbol,
      name: gene.name,
      hgnc_id: gene.hgncId,
      entrez_gene_id: gene.entrezGeneId || null,
      ensembl_gene_id: gene.ensemblGeneId || null,
      omim_id: gene.omimId || null,
      chromosome: gene.chromosome || null,
      gene_type: gene.locusGroup || "protein-coding",
    };
  } else if (params.source === "pubmed") {
    const art = await ncbi.getPubMedArticle(id);
    if (!art) throw new ImportError(404, "NOT_FOUND", `PubMed article '${id}' not found.`);
    entityType = "publication";
    rawSnapshot = art;
    payload = {
      pmid: art.pmid,
      pmcid: art.pmcid || null,
      doi: art.doi || null,
      title: art.title,
      authors: art.authors || [],
      journal: art.journal || null,
      pub_year: art.pubYear || null,
      pub_date: art.pubDate || null,
      abstract: art.raw?.abstract || null,
    };
  } else if (params.source === "hpo") {
    const term = await hpo.getTerm(id.toUpperCase());
    if (!term) throw new ImportError(404, "NOT_FOUND", `HPO term '${id}' not found.`);
    entityType = "phenotype";
    rawSnapshot = term;
    payload = {
      hpo_id: term.hpoId,
      term: term.name,
      definition: term.definition || null,
    };
  } else {
    // clinvar VCV or variation ID
    const cv = await ncbi.getVariation(id);
    if (!cv) throw new ImportError(404, "NOT_FOUND", `ClinVar accession '${id}' not found.`);
    entityType = "variant";
    rawSnapshot = cv;
    payload = {
      clinvar_vcv: cv.clinvarVcv,
      preferred_name: cv.preferredName,
      hgvs_cdna: cv.cdnaChange || null,
      hgvs_protein: cv.proteinChange || null,
      dbsnp_id: cv.dbsnpId || null,
      assembly: cv.assembly || "GRCh38",
      chromosome: cv.chromosome || null,
      position_vcf: cv.positionVcf || null,
      variant_type: cv.variantType || "single nucleotide variant",
      molecular_consequence: cv.molecularConsequence || null,
      clinical_significance: cv.clinicalSignificance || null,
      review_status_clinvar: cv.reviewStatus || null,
      gold_stars: cv.goldStars ?? 0,
    };
  }

  const sql = getSql(params.databaseUrl);
  const payloadHash = crypto.createHash("sha256").update(JSON.stringify(rawSnapshot)).digest("hex");
  let r2SnapshotKey: string | null = null;
  if (isR2Configured()) {
    const dateFolder = new Date().toISOString().split("T")[0];
    r2SnapshotKey = `${getR2KeyPrefix()}snapshots/${dateFolder}/${params.source}-${id.replace(/[^a-zA-Z0-9._-]/g, "_")}-${Date.now()}.json`;
    await putR2Object(r2SnapshotKey, JSON.stringify(rawSnapshot, null, 2), "application/json");
  }

  const [snapshot] = await sql`
    INSERT INTO genomics.external_snapshots (source_id, accession, version_tag, payload_hash, r2_key, payload)
    VALUES (${params.source}, ${id}, ${versionTag}, ${payloadHash}, ${r2SnapshotKey}, ${JSON.stringify(rawSnapshot)}::jsonb)
    RETURNING id, source_id, accession, version_tag, retrieval_date, payload_hash, r2_key
  `;

  const created = await createDraftRecord({
    entityType,
    data: payload,
    provenance: {
      source_id: params.source,
      version_tag: versionTag,
      retrieval_date: new Date((snapshot as any).retrieval_date).toISOString(),
      external_ids: {
        accession: id,
        snapshot_id: (snapshot as any).id,
        payload_hash: payloadHash,
      },
    },
    changeSummary: `External import draft from ${params.source.toUpperCase()} (${id})`,
    actor: params.actor,
    databaseUrl: params.databaseUrl,
  });

  return { snapshot, ...created };
}

export async function uploadEvidenceAttachment(params: {
  entityType: VersionedEntityType;
  entityId: string;
  revisionId?: string | undefined;
  filename: string;
  bytes: Uint8Array;
  contentType: string;
  description?: string | undefined;
  actor: AuthenticatedUser;
  databaseUrl?: string | undefined;
}) {
  let scan: { sha256: string; ext: string };
  try {
    scan = await scanAndValidateUpload({
      filename: params.filename,
      bytes: params.bytes,
      allowedExtensions: ["pdf", "png", "jpg", "jpeg", "csv", "tsv", "json", "txt", "vcf", "bed"],
      maxBytes: 10 * 1024 * 1024,
    });
  } catch (err) {
    if (err instanceof UploadSecurityError) {
      throw new ImportError(422, err.code, err.message, { quarantineKey: err.quarantineKey });
    }
    throw err;
  }

  const safeName = params.filename.replace(/[^a-zA-Z0-9._-]/g, "_");
  const dateFolder = new Date().toISOString().split("T")[0];
  const r2Key = `${getR2KeyPrefix()}evidence/${params.entityType}/${params.entityId}/${dateFolder}/${Date.now()}-${safeName}`;
  await putR2Object(r2Key, params.bytes, params.contentType || "application/octet-stream");

  const sql = getSql(params.databaseUrl);
  const [attachment] = await sql`
    INSERT INTO genomics.evidence_attachments (
      entity_type, entity_id, revision_id, filename, content_type, size_bytes,
      sha256_hash, r2_key, scan_status, description, uploaded_by_id, uploaded_by_email
    )
    VALUES (
      ${params.entityType}, ${params.entityId}::uuid, ${params.revisionId || null}::uuid,
      ${safeName}, ${params.contentType || "application/octet-stream"}, ${params.bytes.byteLength},
      ${scan.sha256}, ${r2Key}, 'clean', ${params.description || null},
      ${params.actor.id}, ${params.actor.email}
    )
    RETURNING *
  `;

  await sql`
    INSERT INTO genomics.audit_logs (actor_email, action, entity_type, entity_id, details)
    VALUES (
      ${params.actor.email},
      'UPLOAD_EVIDENCE_ATTACHMENT',
      ${params.entityType},
      ${params.entityId},
      ${JSON.stringify({ attachmentId: (attachment as any).id, filename: safeName, sha256: scan.sha256, r2Key })}::jsonb
    )
  `;

  return attachment;
}

export async function listEvidenceAttachments(params: {
  entityType: VersionedEntityType;
  entityId: string;
  databaseUrl?: string | undefined;
}) {
  const sql = getSql(params.databaseUrl);
  return await sql`
    SELECT * FROM genomics.evidence_attachments
    WHERE entity_type = ${params.entityType} AND entity_id = ${params.entityId}::uuid
    ORDER BY created_at DESC
  `;
}

export async function getEvidenceSignedDownload(params: {
  attachmentId: string;
  expiresSeconds?: number | undefined;
  databaseUrl?: string | undefined;
}) {
  const sql = getSql(params.databaseUrl);
  const [att] = await sql`
    SELECT * FROM genomics.evidence_attachments WHERE id = ${params.attachmentId}::uuid LIMIT 1
  `;
  if (!att) {
    throw new ImportError(404, "NOT_FOUND", "Evidence attachment not found.");
  }
  if ((att as any).scan_status !== "clean") {
    throw new ImportError(403, "QUARANTINED_FILE", "Quarantined evidence attachment cannot be downloaded.");
  }
  const ttl = Math.min(300, Math.max(15, params.expiresSeconds || 120));
  const signedUrl = createSignedR2DownloadUrl((att as any).r2_key, ttl);
  return { attachment: att, signedUrl, expiresSeconds: ttl };
}
