import { readFile } from "node:fs/promises";
import path from "node:path";
import {
  applyLegacyAlpha2Scope,
  fetchAndStoreSnapshots,
  type RemoteSnapshotSpec,
} from "../src/infrastructure/sources/snapshot-tools.js";

const sourcesRoot = path.resolve("data/sources");
const queryRoot = path.join(sourcesRoot, "queries");
const queryEndpoint = "https://query.wikidata.org/sparql";
const wikidataLicenseUrl = "https://www.wikidata.org/wiki/Wikidata:Licensing";
const unTermsUrl = "https://www.un.org/en/about-us/terms-of-use";
const wikimediaTermsUrl =
  "https://foundation.wikimedia.org/wiki/Policy:Terms_of_Use";

async function sparqlSpec(
  queryFile: string,
  file: string,
  legacyJson: string,
): Promise<RemoteSnapshotSpec> {
  const template = await readFile(path.join(queryRoot, queryFile), "utf8");
  const query = applyLegacyAlpha2Scope(template, legacyJson);
  const url = `${queryEndpoint}?query=${encodeURIComponent(query)}&format=json`;
  return {
    sourceName: "Wikidata Query Service",
    file,
    url,
    queryFile,
    license: "unknown",
    licenseUrl: wikidataLicenseUrl,
    licenseEvidenceFile: "wikidata-license.html",
  };
}

async function main() {
  const legacyJson = await readFile(
    path.resolve(
      "src/infrastructure/geography/data/legacy-country-reference.json",
    ),
    "utf8",
  );
  const specs: RemoteSnapshotSpec[] = [
    {
      sourceName:
        "UN Statistics Division M49 overview page (raw HTML; parsing deferred)",
      file: "un-m49-overview.html",
      url: "https://unstats.un.org/unsd/methodology/m49/",
      license: "unknown",
      licenseUrl: unTermsUrl,
    },
    {
      sourceName: "United Nations terms of use (license evidence)",
      file: "un-terms-of-use.html",
      url: unTermsUrl,
      license: "unknown",
      licenseUrl: unTermsUrl,
    },
    {
      sourceName: "Wikidata licensing page (license evidence)",
      file: "wikidata-license.html",
      url: wikidataLicenseUrl,
      license: "unknown",
      licenseUrl: wikidataLicenseUrl,
      licenseEvidenceFile: "wikidata-license.html",
    },
    {
      sourceName: "Wikimedia Foundation terms of use (terms evidence)",
      file: "wikimedia-terms-of-use.html",
      url: wikimediaTermsUrl,
      license: "unknown",
      licenseUrl: wikimediaTermsUrl,
    },
    await sparqlSpec(
      "identifiers-labels.sparql",
      "wikidata-identifiers-labels.json",
      legacyJson,
    ),
    await sparqlSpec("capitals.sparql", "wikidata-capitals.json", legacyJson),
    await sparqlSpec("neighbors.sparql", "wikidata-neighbors.json", legacyJson),
  ];

  const manifest = await fetchAndStoreSnapshots(sourcesRoot, specs);
  const totalBytes = manifest.files.reduce(
    (total, item) => total + item.byteSize,
    0,
  );
  console.log(
    `Fetched ${manifest.files.length} source snapshots (${totalBytes} bytes).`,
  );
  for (const item of manifest.files) {
    console.log(
      `${item.file}: HTTP ${item.httpStatus}; ${item.license}; SHA-256 ${item.sha256}`,
    );
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
