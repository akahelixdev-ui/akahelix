import crypto from "node:crypto";

// ============================================================================
// Server-Only Cloudflare R2 Storage Client (Zero-Dependency AWS SigV4)
// Used for archiving genomics public exports, provenance snapshots, and backups.
// Never import this module in client-side code.
// ============================================================================

interface R2Config {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucketName: string;
  endpoint: string;
}

function getR2Config(): R2Config {
  const accountId = process.env["R2_ACCOUNT_ID"] || "";
  const accessKeyId = process.env["R2_ACCESS_KEY_ID"] || "";
  const secretAccessKey = process.env["R2_SECRET_ACCESS_KEY"] || "";
  const bucketName = process.env["R2_BUCKET_NAME"] || "akahelix";
  const endpoint =
    process.env["R2_ENDPOINT"] ||
    (accountId ? `https://${accountId}.r2.cloudflarestorage.com` : "");

  if (!accessKeyId || !secretAccessKey || !endpoint || !bucketName) {
    throw new Error(
      "Cloudflare R2 credentials are not configured (R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_ENDPOINT, R2_BUCKET_NAME)."
    );
  }

  return { accountId, accessKeyId, secretAccessKey, bucketName, endpoint };
}

export function isR2Configured(): boolean {
  return Boolean(
    process.env["R2_ACCESS_KEY_ID"] &&
      process.env["R2_SECRET_ACCESS_KEY"] &&
      (process.env["R2_ENDPOINT"] || process.env["R2_ACCOUNT_ID"])
  );
}

function sha256Hex(data: string | Uint8Array): string {
  return crypto.createHash("sha256").update(data).digest("hex");
}

function hmacSha256(key: Buffer | string, data: string): Buffer {
  return crypto.createHmac("sha256", key).update(data, "utf8").digest();
}

function encodeRfc3986(str: string): string {
  return encodeURIComponent(str).replace(
    /[!'()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`
  );
}

function signR2Request(options: {
  method: "GET" | "PUT" | "DELETE" | "HEAD";
  key?: string;
  query?: Record<string, string>;
  body?: string | Uint8Array;
  contentType?: string;
}): { url: string; headers: Record<string, string> } {
  const cfg = getR2Config();
  const base = new URL(cfg.endpoint);
  const host = base.host;

  const cleanKey = (options.key || "").replace(/^\/+/, "");
  const encodedKey = cleanKey
    ? cleanKey.split("/").map(encodeRfc3986).join("/")
    : "";
  const canonicalUri = encodedKey
    ? `/${encodeRfc3986(cfg.bucketName)}/${encodedKey}`
    : `/${encodeRfc3986(cfg.bucketName)}`;

  const queryEntries = Object.entries(options.query || {}).sort(([a], [b]) =>
    a.localeCompare(b)
  );
  const canonicalQuery = queryEntries
    .map(([k, v]) => `${encodeRfc3986(k)}=${encodeRfc3986(v)}`)
    .join("&");

  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);
  const region = "auto";
  const service = "s3";

  const payloadHash = sha256Hex(options.body ?? "");

  const headersToSign: Record<string, string> = {
    host,
    "x-amz-content-sha256": payloadHash,
    "x-amz-date": amzDate,
  };
  if (options.contentType) {
    headersToSign["content-type"] = options.contentType;
  }

  const sortedHeaderKeys = Object.keys(headersToSign).sort();
  const canonicalHeaders = sortedHeaderKeys
    .map((k) => `${k}:${headersToSign[k]}\n`)
    .join("");
  const signedHeaders = sortedHeaderKeys.join(";");

  const canonicalRequest = [
    options.method,
    canonicalUri,
    canonicalQuery,
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join("\n");

  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join("\n");

  const kDate = hmacSha256(`AWS4${cfg.secretAccessKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, region);
  const kService = hmacSha256(kRegion, service);
  const kSigning = hmacSha256(kService, "aws4_request");
  const signature = crypto
    .createHmac("sha256", kSigning)
    .update(stringToSign, "utf8")
    .digest("hex");

  const authorization = `AWS4-HMAC-SHA256 Credential=${cfg.accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const url = `${base.origin}${canonicalUri}${canonicalQuery ? `?${canonicalQuery}` : ""}`;
  return {
    url,
    headers: {
      ...headersToSign,
      Authorization: authorization,
    },
  };
}

export async function putR2Object(
  key: string,
  body: string | Uint8Array,
  contentType: string = "application/octet-stream"
): Promise<{ key: string; etag: string | null; bucket: string }> {
  const cfg = getR2Config();
  const signed = signR2Request({
    method: "PUT",
    key,
    body,
    contentType,
  });

  const res = await fetch(signed.url, {
    method: "PUT",
    headers: signed.headers,
    body: typeof body === "string" ? body : Buffer.from(body),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`R2 PUT failed (${res.status}): ${errText.slice(0, 300)}`);
  }

  return {
    key,
    etag: res.headers.get("etag"),
    bucket: cfg.bucketName,
  };
}

export async function getR2Object(key: string): Promise<{
  key: string;
  body: string;
  contentType: string | null;
}> {
  const signed = signR2Request({ method: "GET", key });
  const res = await fetch(signed.url, { method: "GET", headers: signed.headers });
  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`R2 GET failed (${res.status}): ${errText.slice(0, 300)}`);
  }
  return {
    key,
    body: await res.text(),
    contentType: res.headers.get("content-type"),
  };
}

export async function deleteR2Object(key: string): Promise<void> {
  const signed = signR2Request({ method: "DELETE", key });
  const res = await fetch(signed.url, { method: "DELETE", headers: signed.headers });
  if (!res.ok && res.status !== 404) {
    const errText = await res.text().catch(() => "");
    throw new Error(`R2 DELETE failed (${res.status}): ${errText.slice(0, 300)}`);
  }
}

export async function listR2Objects(
  prefix: string = "genomics/",
  maxKeys: number = 50
): Promise<Array<{ key: string; lastModified: string | null; size: number }>> {
  const signed = signR2Request({
    method: "GET",
    query: {
      "list-type": "2",
      "max-keys": String(maxKeys),
      prefix,
    },
  });

  const res = await fetch(signed.url, { method: "GET", headers: signed.headers });
  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`R2 LIST failed (${res.status}): ${errText.slice(0, 300)}`);
  }

  const xml = await res.text();
  const items: Array<{ key: string; lastModified: string | null; size: number }> = [];
  const contentsMatches = xml.matchAll(/<Contents>([\s\S]*?)<\/Contents>/g);
  for (const m of contentsMatches) {
    const block = m[1] || "";
    const keyMatch = block.match(/<Key>(.*?)<\/Key>/);
    const modMatch = block.match(/<LastModified>(.*?)<\/LastModified>/);
    const sizeMatch = block.match(/<Size>(\d+)<\/Size>/);
    if (keyMatch?.[1]) {
      items.push({
        key: keyMatch[1],
        lastModified: modMatch?.[1] || null,
        size: sizeMatch?.[1] ? parseInt(sizeMatch[1], 10) : 0,
      });
    }
  }
  return items;
}

export async function archiveGenomicsExportToR2(options: {
  format: "csv" | "json";
  body: string;
  contentType: string;
  filename: string;
}) {
  const dateFolder = new Date().toISOString().split("T")[0];
  const key = `${getR2KeyPrefix()}exports/${dateFolder}/${Date.now()}-${options.filename}`;
  return await putR2Object(key, options.body, options.contentType);
}

export function getR2KeyPrefix(): string {
  if (process.env["R2_KEY_PREFIX"]) {
    const p = process.env["R2_KEY_PREFIX"].replace(/^\/+/, "");
    return p.endsWith("/") ? p : `${p}/`;
  }
  if (process.env["P1_DATABASE_URL"] || process.env["NODE_ENV"] === "test") {
    return "dev-p3/";
  }
  return "genomics/";
}

export async function getR2ObjectBuffer(key: string): Promise<{
  key: string;
  buffer: Uint8Array;
  contentType: string | null;
}> {
  const signed = signR2Request({ method: "GET", key });
  const res = await fetch(signed.url, { method: "GET", headers: signed.headers });
  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`R2 GET failed (${res.status}): ${errText.slice(0, 300)}`);
  }
  const ab = await res.arrayBuffer();
  return {
    key,
    buffer: new Uint8Array(ab),
    contentType: res.headers.get("content-type"),
  };
}

/**
 * Generates an AWS SigV4 short-lived presigned GET URL for private R2 objects.
 * Capped at 300 seconds maximum lifetime.
 */
export function createSignedR2DownloadUrl(key: string, expiresSeconds: number = 120): string {
  const cfg = getR2Config();
  const ttl = Math.min(300, Math.max(15, Math.floor(expiresSeconds)));
  const base = new URL(cfg.endpoint);
  const host = base.host;

  const cleanKey = key.replace(/^\/+/, "");
  const encodedKey = cleanKey.split("/").map(encodeRfc3986).join("/");
  const canonicalUri = `/${encodeRfc3986(cfg.bucketName)}/${encodedKey}`;

  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);
  const credentialScope = `${dateStamp}/auto/s3/aws4_request`;

  const queryParams: Record<string, string> = {
    "X-Amz-Algorithm": "AWS4-HMAC-SHA256",
    "X-Amz-Credential": `${cfg.accessKeyId}/${credentialScope}`,
    "X-Amz-Date": amzDate,
    "X-Amz-Expires": String(ttl),
    "X-Amz-SignedHeaders": "host",
  };
  const canonicalQuery = Object.entries(queryParams)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${encodeRfc3986(k)}=${encodeRfc3986(v)}`)
    .join("&");

  const canonicalRequest = [
    "GET",
    canonicalUri,
    canonicalQuery,
    `host:${host}\n`,
    "host",
    "UNSIGNED-PAYLOAD",
  ].join("\n");

  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join("\n");

  const kDate = hmacSha256(`AWS4${cfg.secretAccessKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, "auto");
  const kService = hmacSha256(kRegion, "s3");
  const kSigning = hmacSha256(kService, "aws4_request");
  const signature = crypto
    .createHmac("sha256", kSigning)
    .update(stringToSign, "utf8")
    .digest("hex");

  return `${base.origin}${canonicalUri}?${canonicalQuery}&X-Amz-Signature=${signature}`;
}

export class UploadSecurityError extends Error {
  code: string;
  quarantineKey?: string | undefined;
  constructor(code: string, message: string, quarantineKey?: string) {
    super(message);
    this.name = "UploadSecurityError";
    this.code = code;
    this.quarantineKey = quarantineKey;
  }
}

const EICAR_SIGNATURE = "X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*";

export async function scanAndValidateUpload(options: {
  filename: string;
  bytes: Uint8Array;
  allowedExtensions: string[];
  maxBytes: number;
}): Promise<{ sha256: string; ext: string }> {
  const safeName = options.filename.replace(/[^a-zA-Z0-9._-]/g, "_");
  const ext = (safeName.split(".").pop() || "").toLowerCase();
  if (!options.allowedExtensions.includes(ext)) {
    throw new UploadSecurityError(
      "UNSUPPORTED_FILE_TYPE",
      `File extension '.${ext}' is not allowed. Permitted: ${options.allowedExtensions.join(", ")}.`
    );
  }
  if (options.bytes.byteLength === 0) {
    throw new UploadSecurityError("EMPTY_FILE", "Uploaded file is empty.");
  }
  if (options.bytes.byteLength > options.maxBytes) {
    throw new UploadSecurityError(
      "FILE_TOO_LARGE",
      `File exceeds maximum allowed size (${Math.round(options.maxBytes / (1024 * 1024))} MB).`
    );
  }

  // Check executable magic bytes (PE 'MZ', ELF '\x7fELF') and EICAR / active script payloads
  const isPE = options.bytes[0] === 0x4d && options.bytes[1] === 0x5a;
  const isELF =
    options.bytes[0] === 0x7f &&
    options.bytes[1] === 0x45 &&
    options.bytes[2] === 0x4c &&
    options.bytes[3] === 0x46;
  const textSample = Buffer.from(options.bytes.subarray(0, Math.min(options.bytes.length, 65536))).toString("utf8");
  const hasMalwareSig =
    textSample.includes(EICAR_SIGNATURE) ||
    /<script[\s>]/i.test(textSample) ||
    /<\?php/i.test(textSample);

  if (isPE || isELF || hasMalwareSig) {
    let quarantineKey: string | undefined;
    if (isR2Configured()) {
      quarantineKey = `${getR2KeyPrefix()}quarantine/${Date.now()}-${safeName}`;
      await putR2Object(quarantineKey, options.bytes, "application/octet-stream").catch(() => {});
    }
    throw new UploadSecurityError(
      "MALWARE_OR_UNSAFE_CONTENT",
      "Upload rejected and quarantined by security scanner (unsafe signature or executable payload detected).",
      quarantineKey
    );
  }

  return { sha256: sha256Hex(options.bytes), ext };
}
