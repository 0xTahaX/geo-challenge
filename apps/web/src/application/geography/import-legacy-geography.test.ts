import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { importLegacyGeography } from "./import-legacy-geography";

const legacyPath = fileURLToPath(
  new URL("../../../../../data/geo.json", import.meta.url),
);

async function readLegacyDataset(): Promise<unknown> {
  return JSON.parse(await readFile(legacyPath, "utf8"));
}

describe("importLegacyGeography", () => {
  it("imports all legacy rows as unverified, stable reference records", async () => {
    const input = await readLegacyDataset();
    const first = importLegacyGeography(input);
    const second = importLegacyGeography(input);

    expect(first.importedCount).toBe(69);
    expect(first.unverifiedCount).toBe(69);
    expect(first.records).toEqual(second.records);
    expect(first.factsWithoutSourceUrl).toBe(621);
    expect(first.factsWithoutVerifiedAt).toBe(621);
    expect(
      first.records.every((country) => {
        const facts = [
          country.identifiers.alpha2,
          country.identifiers.alpha3,
          country.identifiers.numeric,
          country.names.fa,
          country.names.en,
          country.region,
          country.capital,
          country.neighbors,
          country.flagAsset,
        ];
        return facts.every((fact) => fact.provenance.status === "unverified");
      }),
    ).toBe(true);
    expect(
      first.records.every(
        (country) => country.capital.provenance.sourceUrl === null,
      ),
    ).toBe(true);
    expect(
      first.records.every(
        (country) => country.identifiers.alpha3.value === null,
      ),
    ).toBe(true);
    expect(first.issues.some((issue) => issue.code === "MISSING_ALPHA3")).toBe(
      true,
    );
    expect(
      first.issues.some((issue) => issue.code === "MISSING_ENGLISH_NAME"),
    ).toBe(true);
  });

  it("rejects duplicate identifiers instead of silently retaining duplicate records", () => {
    const input = {
      countries: [
        {
          code: "IR",
          num: "364",
          name: "ایران",
          capital: "تهران",
          continent: "asia",
          neighbors: [],
          neighborNames: [],
        },
        {
          code: "IR",
          num: "364",
          name: "ایران تکراری",
          capital: "تهران",
          continent: "asia",
          neighbors: [],
          neighborNames: [],
        },
      ],
    };
    const report = importLegacyGeography(input);
    expect(report.records).toHaveLength(0);
    expect(report.rejectedCount).toBe(2);
    expect(report.issues.map((issue) => issue.code)).toContain(
      "DUPLICATE_COUNTRY_ID",
    );
    expect(report.issues.map((issue) => issue.code)).toContain(
      "DUPLICATE_NUMERIC_CODE",
    );
  });

  it("reports missing legacy flag assets when an asset inventory is supplied", () => {
    const report = importLegacyGeography(
      {
        countries: [
          {
            code: "IR",
            num: "364",
            name: "ایران",
            capital: "تهران",
            continent: "asia",
            neighbors: [],
            neighborNames: [],
          },
        ],
      },
      { availableLegacyFlagAssets: new Set() },
    );
    expect(report.issues).toContainEqual(
      expect.objectContaining({
        code: "MISSING_LEGACY_FLAG_ASSET",
        countryId: "IR",
      }),
    );
  });

  it("reports malformed neighbor IDs and missing subset references without inventing replacements", () => {
    const input = {
      countries: [
        {
          code: "IR",
          num: "364",
          name: "ایران",
          capital: "تهران",
          continent: "asia",
          neighbors: ["IQ", "??"],
          neighborNames: ["عراق", "ناشناخته"],
        },
      ],
    };
    const report = importLegacyGeography(input);
    expect(report.records[0].neighbors.value).toEqual(["IQ"]);
    expect(report.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: "INVALID_NEIGHBOR_REFERENCE",
          relatedCountryId: "??",
        }),
        expect.objectContaining({
          code: "NEIGHBOR_OUTSIDE_DATASET",
          relatedCountryId: "IQ",
        }),
      ]),
    );
  });
});
