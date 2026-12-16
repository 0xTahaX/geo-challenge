import { createHash } from "node:crypto";
import {
  mkdir,
  readFile,
  rename,
  stat,
  unlink,
  writeFile,
} from "node:fs/promises";
import path from "node:path";
import { z } from "zod";

const isoDateTime = z.string().datetime({ offset: true });
const safeFileName = z
  .string()
  .min(1)
  .max(180)
  .regex(/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/u, "File names must be plain names.")
  .refine(
    (value) => value !== "inbox.json",
    "inbox.json is reserved for metadata.",
  );
const httpsUrl = z
  .string()
  .url()
  .refine((value) => value.startsWith("https://"));

export const manifestEntrySchema = z.strictObject({
  sourceName: z.string().min(1),
  file: safeFileName,
  url: httpsUrl,
  queryFile: safeFileName.optional(),
  retrievedAt: isoDateTime,
  httpStatus: z.number().int().min(100).max(599).nullable(),
  license: z.string().min(1),
  licenseUrl: httpsUrl,
  sha256: z.string().regex(/^[a-f0-9]{64}$/u),
  byteSize: z.number().int().nonnegative(),
});

export const snapshotManifestSchema = z
  .strictObject({
    files: z.array(manifestEntrySchema),
  })
  .superRefine((manifest, context) => {
    const seen = new Set<string>();
    manifest.files.forEach((entry, index) => {
      if (seen.has(entry.file)) {
        context.addIssue({
          code: "custom",
          path: ["files", index, "file"],
          message: `Duplicate manifest file: ${entry.file}`,
        });
      }
      seen.add(entry.file);
    });
  });

export const inboxFileSchema = z.strictObject({
  file: safeFileName,
  source: z.string().min(1),
  url: httpsUrl,
  retrievedAt: isoDateTime,
  license: z.string().min(1),
  licenseUrl: httpsUrl,
});

export const inboxManifestSchema = z.strictObject({
  files: z.array(inboxFileSchema).min(1),
});

export type SnapshotManifestEntry = z.infer<typeof manifestEntrySchema>;
export type SnapshotManifest = z.infer<typeof snapshotManifestSchema>;
export type InboxManifest = z.infer<typeof inboxManifestSchema>;

export function parseSnapshotManifest(text: string): SnapshotManifest {
  return snapshotManifestSchema.parse(JSON.parse(text) as unknown);
}

export function parseInboxManifest(text: string): InboxManifest {
  return inboxManifestSchema.parse(JSON.parse(text) as unknown);
}

const sparqlBindingValueSchema = z.object({
  type: z.string(),
  value: z.string(),
  "xml:lang": z.string().optional(),
  datatype: z.string().optional(),
});

export const sparqlJsonSchema = z.object({
  head: z.object({ vars: z.array(z.string()) }),
  results: z.object({
    bindings: z.array(z.record(z.string(), sparqlBindingValueSchema)),
  }),
});

export function parseSparqlJson(text: string) {
  return sparqlJsonSchema.parse(JSON.parse(text) as unknown);
}

const legacyScopeSchema = z.object({
  records: z.array(
    z.object({
      identifiers: z.object({
        alpha2: z.object({ value: z.string().regex(/^[A-Z]{2}$/u) }),
      }),
    }),
  ),
});

export function applyAlpha2Scope(
  queryTemplate: string,
  alpha2Codes: string[],
): string {
  const parsedCodes = z
    .array(z.string().regex(/^[A-Z]{2}$/u))
    .min(1)
    .parse(alpha2Codes);
  const sortedCodes = [...parsedCodes].sort();
  if (new Set(sortedCodes).size !== sortedCodes.length) {
    throw new Error(
      "Legacy country codes must be unique before querying sources.",
    );
  }
  const marker = "# INJECT_LEGACY_ALPHA2_SCOPE";
  if (queryTemplate.split(marker).length !== 2) {
    throw new Error(
      "Query template must contain exactly one legacy scope marker.",
    );
  }
  const values = sortedCodes.map((code) => JSON.stringify(code)).join(" ");
  return queryTemplate.replace(marker, `VALUES ?scopeAlpha2 { ${values} }`);
}

export function applyLegacyAlpha2Scope(
  queryTemplate: string,
  legacyJson: string,
): string {
  const parsed = legacyScopeSchema.parse(JSON.parse(legacyJson) as unknown);
  if (parsed.records.length !== 69) {
    throw new Error(
      `Expected exactly 69 legacy records; got ${parsed.records.length}.`,
    );
  }
  const alpha2Codes = parsed.records.map(
    (record) => record.identifiers.alpha2.value,
  );
  return applyAlpha2Scope(queryTemplate, alpha2Codes);
}

export function licenseFromWikidataEvidence(html: string): string {
  const visibleText = html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/giu, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/giu, " ")
    .replace(/<[^>]+>/gu, " ")
    .replace(/&nbsp;|&#0*160;/giu, " ")
    .replace(/&amp;/giu, "&")
    .replace(/\s+/gu, " ");
  return /CC0\s*1\.0(?:\s+Universal)?/iu.test(visibleText)
    ? "CC0 1.0 Universal"
    : "unknown";
}

export function makeManifestEntry(input: {
  sourceName: string;
  file: string;
  url: string;
  queryFile?: string;
  retrievedAt: string;
  httpStatus: number | null;
  license: string;
  licenseUrl: string;
  bytes: Uint8Array;
}): SnapshotManifestEntry {
  const { bytes, ...metadata } = input;
  return manifestEntrySchema.parse({
    ...metadata,
    sha256: createHash("sha256").update(bytes).digest("hex"),
    byteSize: bytes.byteLength,
  });
}

export function serializeManifest(files: SnapshotManifestEntry[]): string {
  const validated = snapshotManifestSchema.parse({
    files: [...files].sort((a, b) => a.file.localeCompare(b.file)),
  });
  return `${JSON.stringify(validated, null, 2)}\n`;
}

async function readExistingManifest(
  filePath: string,
): Promise<SnapshotManifest> {
  try {
    return parseSnapshotManifest(await readFile(filePath, "utf8"));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT")
      return { files: [] };
    throw error;
  }
}

/** Imports an owner-provided inbox atomically with respect to validation. */
export async function importInbox(
  sourcesRoot: string,
): Promise<SnapshotManifest> {
  const inboxRoot = path.join(sourcesRoot, "inbox");
  const rawRoot = path.join(sourcesRoot, "raw");
  const inboxText = await readFile(path.join(inboxRoot, "inbox.json"), "utf8");
  const inbox = parseInboxManifest(inboxText);
  const manifestPath = path.join(sourcesRoot, "manifest.json");
  const current = await readExistingManifest(manifestPath);
  const targets = new Set<string>();
  const staged: Array<{
    source: z.infer<typeof inboxFileSchema>;
    sourcePath: string;
    targetPath: string;
    bytes: Buffer;
  }> = [];

  for (const item of inbox.files) {
    if (targets.has(item.file))
      throw new Error(`Duplicate inbox target: ${item.file}`);
    targets.add(item.file);
    const sourcePath = path.join(inboxRoot, item.file);
    const targetPath = path.join(rawRoot, item.file);
    const sourceStat = await stat(sourcePath);
    if (!sourceStat.isFile())
      throw new Error(`Inbox entry is not a file: ${item.file}`);
    try {
      await stat(targetPath);
      throw new Error(`Raw snapshot already exists: ${item.file}`);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
    staged.push({
      source: item,
      sourcePath,
      targetPath,
      bytes: await readFile(sourcePath),
    });
  }

  const newEntries = staged.map(({ source, bytes }) =>
    makeManifestEntry({
      sourceName: source.source,
      file: source.file,
      url: source.url,
      retrievedAt: source.retrievedAt,
      httpStatus: null,
      license: source.license,
      licenseUrl: source.licenseUrl,
      bytes,
    }),
  );
  const updated = snapshotManifestSchema.parse({
    files: [...current.files, ...newEntries],
  });

  await mkdir(rawRoot, { recursive: true });
  for (const item of staged) await rename(item.sourcePath, item.targetPath);
  await writeFile(manifestPath, serializeManifest(updated.files), "utf8");
  await unlink(path.join(inboxRoot, "inbox.json"));
  return updated;
}

export interface FetchResponseLike {
  ok: boolean;
  status: number;
  url: string;
  arrayBuffer(): Promise<ArrayBuffer>;
}

export type FetchLike = (
  input: string,
  init: { headers: Record<string, string>; signal: AbortSignal },
) => Promise<FetchResponseLike>;

export async function fetchWithRetry(
  url: string,
  fetchImpl: FetchLike = fetch as unknown as FetchLike,
  options: {
    timeoutMs?: number;
    attempts?: number;
    sleep?: (milliseconds: number) => Promise<void>;
  } = {},
): Promise<{ bytes: Uint8Array; status: number; finalUrl: string }> {
  const attempts = Math.min(options.attempts ?? 3, 3);
  const timeoutMs = options.timeoutMs ?? 30_000;
  const sleep =
    options.sleep ??
    ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
  let lastError = "no HTTP status (request failed)";
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      const response = await fetchImpl(url, {
        headers: {
          Accept: "application/json, text/html;q=0.9, */*;q=0.8",
          "User-Agent":
            "Geo-Challenge source snapshot fetcher/1.0 (+https://github.com/0xTahaX/geo-challenge)",
        },
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!response.ok) {
        lastError = `HTTP ${response.status}`;
      } else {
        return {
          bytes: new Uint8Array(await response.arrayBuffer()),
          status: response.status,
          finalUrl: response.url || url,
        };
      }
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      lastError = `no HTTP status (network error): ${reason}`;
    }
    if (attempt < attempts) await sleep(500 * 2 ** (attempt - 1));
  }
  throw new Error(
    `Failed to fetch ${url} after ${attempts} attempts: ${lastError}`,
  );
}

export interface RemoteSnapshotSpec {
  sourceName: string;
  file: string;
  url: string;
  queryFile?: string;
  license: string;
  licenseUrl: string;
  licenseEvidenceFile?: string;
}

export async function fetchAndStoreSnapshots(
  sourcesRoot: string,
  specs: RemoteSnapshotSpec[],
  options: {
    fetchImpl?: FetchLike;
    now?: () => Date;
    sleep?: (milliseconds: number) => Promise<void>;
  } = {},
): Promise<SnapshotManifest> {
  const rawRoot = path.join(sourcesRoot, "raw");
  const now = options.now ?? (() => new Date());
  const fetched: Array<{
    spec: RemoteSnapshotSpec;
    response: { bytes: Uint8Array; status: number; finalUrl: string };
    retrievedAt: string;
  }> = [];

  for (const spec of specs) {
    const response = await fetchWithRetry(spec.url, options.fetchImpl, {
      sleep: options.sleep,
    });
    fetched.push({ spec, response, retrievedAt: now().toISOString() });
  }

  const byFile = new Map(fetched.map((item) => [item.spec.file, item]));
  const manifestEntries = fetched.map(({ spec, response, retrievedAt }) => {
    let license = spec.license;
    if (spec.licenseEvidenceFile) {
      const evidence = byFile.get(spec.licenseEvidenceFile);
      license = evidence
        ? licenseFromWikidataEvidence(
            Buffer.from(evidence.response.bytes).toString("utf8"),
          )
        : "unknown";
    }
    return makeManifestEntry({
      sourceName: spec.sourceName,
      file: spec.file,
      url: spec.url,
      ...(spec.queryFile ? { queryFile: spec.queryFile } : {}),
      retrievedAt,
      httpStatus: response.status,
      license,
      licenseUrl: spec.licenseUrl,
      bytes: response.bytes,
    });
  });

  const refreshedFiles = new Set(manifestEntries.map((entry) => entry.file));
  const existing = await readExistingManifest(
    path.join(sourcesRoot, "manifest.json"),
  );
  const manifest = snapshotManifestSchema.parse({
    files: [
      ...existing.files.filter((entry) => !refreshedFiles.has(entry.file)),
      ...manifestEntries,
    ],
  });

  await mkdir(rawRoot, { recursive: true });
  for (const { spec, response } of fetched) {
    await writeFile(path.join(rawRoot, spec.file), response.bytes);
  }
  await writeFile(
    path.join(sourcesRoot, "manifest.json"),
    serializeManifest(manifest.files),
    "utf8",
  );
  return manifest;
}
