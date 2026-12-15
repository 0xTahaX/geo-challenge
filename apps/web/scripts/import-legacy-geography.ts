import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { importLegacyGeography } from "../src/application/geography/import-legacy-geography";

const appRoot = fileURLToPath(new URL("../", import.meta.url));
const repositoryRoot = resolve(appRoot, "../..");
const sourcePath = resolve(repositoryRoot, "data/geo.json");
const outputPath = resolve(
  appRoot,
  "src/infrastructure/geography/data/legacy-country-reference.json",
);
const reportPath = resolve(
  appRoot,
  "src/infrastructure/geography/data/legacy-import-report.json",
);

const source = JSON.parse(await readFile(sourcePath, "utf8")) as unknown;
const flagFiles = await readdir(resolve(repositoryRoot, "public/flags"));
const availableLegacyFlagAssets = new Set(
  flagFiles.map((file) => `public/flags/${file}`),
);
const report = importLegacyGeography(source, { availableLegacyFlagAssets });
await mkdir(dirname(outputPath), { recursive: true });
await writeFile(
  outputPath,
  `${JSON.stringify({ formatVersion: report.formatVersion, source: report.source, records: report.records }, null, 2)}\n`,
);
await writeFile(
  reportPath,
  `${JSON.stringify(
    {
      source: report.source,
      importedCount: report.importedCount,
      rejectedCount: report.rejectedCount,
      unverifiedCount: report.unverifiedCount,
      factsWithoutSourceUrl: report.factsWithoutSourceUrl,
      factsWithoutVerifiedAt: report.factsWithoutVerifiedAt,
      issues: report.issues,
    },
    null,
    2,
  )}\n`,
);

const issueCounts = Object.groupBy(report.issues, (issue) => issue.code);
console.log(
  `Imported ${report.importedCount} unverified records; rejected ${report.rejectedCount}.`,
);
console.log(
  `Missing source URLs: ${report.factsWithoutSourceUrl}; missing verification dates: ${report.factsWithoutVerifiedAt}.`,
);
for (const [code, issues] of Object.entries(issueCounts))
  console.log(`${code}: ${issues?.length ?? 0}`);
console.log(`Wrote ${outputPath} and ${reportPath}`);
