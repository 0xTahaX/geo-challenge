import { createHash } from "node:crypto";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  applyAlpha2Scope,
  fetchAndStoreSnapshots,
  fetchWithRetry,
  importInbox,
  licenseFromWikidataEvidence,
  makeManifestEntry,
  parseInboxManifest,
  parseSparqlJson,
  parseSnapshotManifest,
  serializeManifest,
  type FetchLike,
} from "./snapshot-tools";

const temporaryDirectories: string[] = [];

async function temporaryDirectory() {
  const directory = await mkdtemp(path.join(os.tmpdir(), "source-fixtures-"));
  temporaryDirectories.push(directory);
  return directory;
}

afterEach(async () => {
  await Promise.all(
    temporaryDirectories
      .splice(0)
      .map((directory) => rm(directory, { recursive: true, force: true })),
  );
});

describe("source snapshot tools", () => {
  it("parses a synthetic SPARQL JSON document without real geographic records", () => {
    const parsed = parseSparqlJson(
      JSON.stringify({
        head: { vars: ["item", "alpha2", "labelEn"] },
        results: {
          bindings: [
            {
              item: {
                type: "uri",
                value: "http://example.invalid/entity/Q999",
              },
              alpha2: { type: "literal", value: "ZZ" },
              labelEn: {
                type: "literal",
                value: "Fictional Sampleland",
                "xml:lang": "en",
              },
            },
          ],
        },
      }),
    );
    expect(parsed.results.bindings).toHaveLength(1);
    expect(parsed.results.bindings[0]?.alpha2?.value).toBe("ZZ");
    expect(() => parseSparqlJson('{"results":{"bindings":[]}}')).toThrow();
  });

  it("scopes synthetic query templates to exactly their supplied IDs", () => {
    const query = applyAlpha2Scope(
      `PREFIX ex: <https://example.invalid/>
SELECT ?id WHERE {
  # INJECT_LEGACY_ALPHA2_SCOPE
  ?id ex:code ?scopeAlpha2 .
}`,
      ["ZZ", "XY"],
    );
    expect(query).toContain('VALUES ?scopeAlpha2 { "XY" "ZZ" }');
    expect(query.indexOf("WHERE {")).toBeLessThan(
      query.indexOf('VALUES ?scopeAlpha2 { "XY" "ZZ" }'),
    );
    expect(() => applyAlpha2Scope("# missing marker", ["ZZ"])).toThrow();
    expect(() =>
      applyAlpha2Scope("# INJECT_LEGACY_ALPHA2_SCOPE", ["ZZ", "ZZ"]),
    ).toThrow();
  });

  it("generates, serializes, hashes, and validates a deterministic manifest entry", () => {
    const bytes = Buffer.from("synthetic sample bytes", "utf8");
    const entry = makeManifestEntry({
      sourceName: "Synthetic fixture only",
      file: "fictional-sample.json",
      url: "https://example.invalid/synthetic.json",
      retrievedAt: "2026-12-16T00:00:00.000Z",
      httpStatus: 200,
      license: "unknown",
      licenseUrl: "https://example.invalid/terms",
      bytes,
    });
    const serialized = serializeManifest([entry]);
    expect(parseSnapshotManifest(serialized).files[0]).toEqual(entry);
    expect(entry.sha256).toBe(createHash("sha256").update(bytes).digest("hex"));
    expect(entry.byteSize).toBe(bytes.byteLength);
    expect(() =>
      parseSnapshotManifest('{"files":[{"file":"../escape"}]}'),
    ).toThrow();
  });

  it("stores sequential synthetic responses and derives license only from snapshot evidence", async () => {
    const root = await temporaryDirectory();
    let active = 0;
    let maximumActive = 0;
    const responses = [
      "<p>CC0 1.0 Universal</p>",
      '{"head":{"vars":[]},"results":{"bindings":[]}}',
    ];
    const fetchImpl: FetchLike = async (url, init) => {
      expect(init.headers["User-Agent"]).toContain(
        "github.com/0xTahaX/geo-challenge",
      );
      expect(init.signal).toBeInstanceOf(AbortSignal);
      active += 1;
      maximumActive = Math.max(maximumActive, active);
      const body = responses.shift();
      await Promise.resolve();
      active -= 1;
      return {
        ok: true,
        status: 200,
        url,
        arrayBuffer: async () => {
          const buffer = Buffer.from(body ?? "", "utf8");
          const copy = new Uint8Array(buffer.byteLength);
          copy.set(buffer);
          return copy.buffer;
        },
      };
    };
    const specs = [
      {
        sourceName: "Synthetic license evidence fixture",
        file: "fictional-license.html",
        url: "https://example.invalid/license",
        license: "unknown",
        licenseUrl: "https://example.invalid/license",
        licenseEvidenceFile: "fictional-license.html",
      },
      {
        sourceName: "Synthetic query fixture",
        file: "fictional-result.json",
        url: "https://example.invalid/query",
        queryFile: "fictional.sparql",
        license: "unknown",
        licenseUrl: "https://example.invalid/license",
        licenseEvidenceFile: "fictional-license.html",
      },
    ];
    const manifest = await fetchAndStoreSnapshots(root, specs, {
      fetchImpl,
      now: () => new Date("2026-12-16T01:02:03.000Z"),
      sleep: async () => undefined,
    });
    expect(maximumActive).toBe(1);
    expect(manifest.files.map((item) => item.license)).toEqual([
      "CC0 1.0 Universal",
      "CC0 1.0 Universal",
    ]);
    expect(manifest.files[1]).toMatchObject({
      queryFile: "fictional.sparql",
      retrievedAt: "2026-12-16T01:02:03.000Z",
      httpStatus: 200,
    });
    const diskManifest = parseSnapshotManifest(
      await readFile(path.join(root, "manifest.json"), "utf8"),
    );
    expect(diskManifest).toEqual(manifest);
  });

  it("retries no more than three times and names the failed URL/status", async () => {
    let calls = 0;
    const sleeps: number[] = [];
    const fetchImpl: FetchLike = async () => {
      calls += 1;
      return {
        ok: false,
        status: 503,
        url: "https://example.invalid/unavailable",
        arrayBuffer: async () => new ArrayBuffer(0),
      };
    };
    await expect(
      fetchWithRetry("https://example.invalid/unavailable", fetchImpl, {
        attempts: 99,
        sleep: async (milliseconds) => void sleeps.push(milliseconds),
      }),
    ).rejects.toThrow(
      "https://example.invalid/unavailable after 3 attempts: HTTP 503",
    );
    expect(calls).toBe(3);
    expect(sleeps).toEqual([500, 1000]);
  });

  it("reports a URL and explicit missing HTTP status after network failures", async () => {
    let calls = 0;
    const fetchImpl: FetchLike = async () => {
      calls += 1;
      throw new Error("ECONNRESET synthetic fixture");
    };
    await expect(
      fetchWithRetry("https://example.invalid/network-failure", fetchImpl, {
        sleep: async () => undefined,
      }),
    ).rejects.toThrow(
      "https://example.invalid/network-failure after 3 attempts: no HTTP status (network error): ECONNRESET synthetic fixture",
    );
    expect(calls).toBe(3);
  });

  it("validates inbox metadata before moving and hashes manually supplied synthetic files", async () => {
    const root = await temporaryDirectory();
    const inbox = path.join(root, "inbox");
    await mkdir(inbox, { recursive: true });
    const fixture = Buffer.from("fictional owner-uploaded snapshot", "utf8");
    await writeFile(path.join(inbox, "fictional-upload.html"), fixture);
    const metadata = {
      files: [
        {
          file: "fictional-upload.html",
          source: "Synthetic inbox fixture",
          url: "https://example.invalid/source",
          retrievedAt: "2026-12-16T03:00:00.000Z",
          license: "unknown",
          licenseUrl: "https://example.invalid/terms",
        },
      ],
    };
    expect(parseInboxManifest(JSON.stringify(metadata)).files).toHaveLength(1);
    await writeFile(path.join(inbox, "inbox.json"), JSON.stringify(metadata));
    const result = await importInbox(root);
    expect(result.files[0]).toMatchObject({
      sourceName: "Synthetic inbox fixture",
      httpStatus: null,
      sha256: createHash("sha256").update(fixture).digest("hex"),
      byteSize: fixture.byteLength,
    });
    expect(
      await readFile(path.join(root, "raw", "fictional-upload.html")),
    ).toEqual(fixture);
    await expect(
      readFile(path.join(inbox, "fictional-upload.html")),
    ).rejects.toMatchObject({ code: "ENOENT" });

    expect(() =>
      parseInboxManifest(
        JSON.stringify({
          files: [{ ...metadata.files[0], file: "../escape" }],
        }),
      ),
    ).toThrow();
  });

  it("uses visible license-page text only and otherwise leaves the license unknown", () => {
    expect(licenseFromWikidataEvidence("<p>CC0 1.0 Universal</p>")).toBe(
      "CC0 1.0 Universal",
    );
    expect(
      licenseFromWikidataEvidence("<script>CC0 1.0 Universal</script>"),
    ).toBe("unknown");
    expect(
      licenseFromWikidataEvidence("<p>Terms are available here.</p>"),
    ).toBe("unknown");
  });
});
