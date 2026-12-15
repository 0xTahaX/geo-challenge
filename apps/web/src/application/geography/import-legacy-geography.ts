import { z } from "zod";
import {
  countryIdSchema,
  factSchema,
  flagAssetSchema,
  geographyCountrySchema,
  isoAlpha3Schema,
  isoNumericCodeSchema,
  regionIdSchema,
  validateCountryCollection,
  type GeographyCountry,
  type GeographyIssue,
} from "@/domain/geography/country";

const legacyCountrySchema = z.object({
  code: z.string(),
  num: z.string(),
  name: z.string(),
  capital: z.string(),
  continent: regionIdSchema,
  neighbors: z.array(z.string()),
  neighborNames: z.array(z.string()),
});

const legacyDatasetSchema = z.object({
  countries: z.array(z.unknown()),
});

export type LegacyImportIssueCode =
  | "INVALID_DATASET"
  | "INVALID_LEGACY_COUNTRY"
  | "INVALID_ALPHA2"
  | "INVALID_NUMERIC_CODE"
  | "DUPLICATE_COUNTRY_ID"
  | "DUPLICATE_NUMERIC_CODE"
  | "MISSING_ALPHA3"
  | "MISSING_ENGLISH_NAME"
  | "UNVERIFIED_GEOGRAPHIC_FACTS"
  | "INVALID_NEIGHBOR_REFERENCE"
  | "NEIGHBOR_OUTSIDE_DATASET"
  | "DUPLICATE_NEIGHBOR_REFERENCE"
  | "SELF_NEIGHBOR_REFERENCE"
  | "NON_RECIPROCAL_NEIGHBOR"
  | "NEIGHBOR_NAME_COUNT_MISMATCH"
  | "NEIGHBOR_NAME_MISMATCH"
  | "MISSING_LEGACY_FLAG_ASSET";

export interface LegacyImportIssue {
  code: LegacyImportIssueCode;
  countryId?: string;
  relatedCountryId?: string;
  field?: string;
  count?: number;
  message: string;
}

export interface LegacyImportReport {
  formatVersion: 1;
  source: "data/geo.json";
  records: GeographyCountry[];
  importedCount: number;
  rejectedCount: number;
  unverifiedCount: number;
  factsWithoutSourceUrl: number;
  factsWithoutVerifiedAt: number;
  issues: LegacyImportIssue[];
}

const unverified = {
  status: "unverified",
  sourceUrl: null,
  verifiedAt: null,
} as const;

function issueFromGeographyIssue(issue: GeographyIssue): LegacyImportIssue {
  const messageByCode: Record<GeographyIssue["code"], string> = {
    DUPLICATE_COUNTRY_ID: "Country identifier is duplicated in the input set.",
    DUPLICATE_NUMERIC_CODE: "ISO numeric code is duplicated in the input set.",
    INVALID_NEIGHBOR_REFERENCE: "Neighbor reference is malformed.",
    NEIGHBOR_OUTSIDE_DATASET:
      "Neighbor is referenced but is not a country record in this imported subset.",
    DUPLICATE_NEIGHBOR_REFERENCE: "The same neighbor is listed more than once.",
    SELF_NEIGHBOR_REFERENCE: "A country references itself as a neighbor.",
    NON_RECIPROCAL_NEIGHBOR:
      "The in-dataset neighbor relationship is not reciprocal in the source data.",
  };
  return {
    code: issue.code,
    countryId: issue.countryId,
    relatedCountryId: issue.relatedCountryId,
    message: messageByCode[issue.code],
  };
}

function fact<T extends z.ZodType>(valueSchema: T, value: z.infer<T>) {
  return factSchema(valueSchema).parse({ value, provenance: unverified });
}

function countFactsWithoutProvenance(country: GeographyCountry): number {
  return [
    country.identifiers.alpha2,
    country.identifiers.alpha3,
    country.identifiers.numeric,
    country.names.fa,
    country.names.en,
    country.region,
    country.capital,
    country.neighbors,
    country.flagAsset,
  ].filter(
    (item) =>
      item.provenance.sourceUrl === null && item.provenance.verifiedAt === null,
  ).length;
}

export interface LegacyImportOptions {
  availableLegacyFlagAssets?: ReadonlySet<string>;
}

/** Converts the legacy JSON into a deterministic, explicitly unverified reference set. */
export function importLegacyGeography(
  input: unknown,
  options: LegacyImportOptions = {},
): LegacyImportReport {
  const parsedDataset = legacyDatasetSchema.safeParse(input);
  if (!parsedDataset.success) {
    return {
      formatVersion: 1,
      source: "data/geo.json",
      records: [],
      importedCount: 0,
      rejectedCount: 1,
      unverifiedCount: 0,
      factsWithoutSourceUrl: 0,
      factsWithoutVerifiedAt: 0,
      issues: [
        {
          code: "INVALID_DATASET",
          message: "Legacy dataset must contain a countries array.",
        },
      ],
    };
  }

  const issues: LegacyImportIssue[] = [];
  const validSourceRows: z.infer<typeof legacyCountrySchema>[] = [];
  for (const [index, rawCountry] of parsedDataset.data.countries.entries()) {
    const result = legacyCountrySchema.safeParse(rawCountry);
    if (!result.success) {
      issues.push({
        code: "INVALID_LEGACY_COUNTRY",
        message: `Country row ${index} does not match the expected legacy shape.`,
      });
      continue;
    }
    validSourceRows.push(result.data);
  }

  const alpha2Counts = new Map<string, number>();
  const numericCounts = new Map<string, number>();
  for (const row of validSourceRows) {
    if (countryIdSchema.safeParse(row.code).success) {
      alpha2Counts.set(row.code, (alpha2Counts.get(row.code) ?? 0) + 1);
    }
    if (isoNumericCodeSchema.safeParse(row.num).success) {
      numericCounts.set(row.num, (numericCounts.get(row.num) ?? 0) + 1);
    }
  }

  const candidateRecords: GeographyCountry[] = [];
  for (const row of validSourceRows) {
    const countryId = countryIdSchema.safeParse(row.code);
    const numeric = isoNumericCodeSchema.safeParse(row.num);
    if (!countryId.success) {
      issues.push({
        code: "INVALID_ALPHA2",
        countryId: row.code,
        message: "Legacy alpha-2 code is not a two-letter uppercase code.",
      });
      continue;
    }
    if (!numeric.success) {
      issues.push({
        code: "INVALID_NUMERIC_CODE",
        countryId: row.code,
        message: "Legacy numeric identifier must be a three-digit string.",
      });
      continue;
    }

    const duplicateId = (alpha2Counts.get(row.code) ?? 0) > 1;
    const duplicateNumeric = (numericCounts.get(row.num) ?? 0) > 1;
    if (duplicateId) {
      issues.push({
        code: "DUPLICATE_COUNTRY_ID",
        countryId: row.code,
        message: "Duplicate alpha-2 records were excluded from import.",
      });
    }
    if (duplicateNumeric) {
      issues.push({
        code: "DUPLICATE_NUMERIC_CODE",
        countryId: row.code,
        message: "Duplicate numeric-code records were excluded from import.",
      });
    }
    if (duplicateId || duplicateNumeric) continue;

    const neighbors = [];
    for (const neighbor of row.neighbors) {
      const parsedNeighbor = countryIdSchema.safeParse(neighbor);
      if (!parsedNeighbor.success) {
        issues.push({
          code: "INVALID_NEIGHBOR_REFERENCE",
          countryId: row.code,
          relatedCountryId: neighbor,
          message:
            "Malformed neighbor reference was excluded; source data was not corrected.",
        });
        continue;
      }
      neighbors.push(parsedNeighbor.data);
    }

    const legacyFlagPath = `public/flags/${row.code.toLowerCase()}.svg`;
    if (
      options.availableLegacyFlagAssets &&
      !options.availableLegacyFlagAssets.has(legacyFlagPath)
    ) {
      issues.push({
        code: "MISSING_LEGACY_FLAG_ASSET",
        countryId: row.code,
        field: "flagAsset",
        message: `Legacy flag reference does not exist: ${legacyFlagPath}`,
      });
    }

    const rawRecord = {
      id: countryId.data,
      identifiers: {
        alpha2: fact(countryIdSchema, countryId.data),
        alpha3: fact(isoAlpha3Schema.nullable(), null),
        numeric: fact(isoNumericCodeSchema, numeric.data),
      },
      names: {
        fa: fact(z.string().trim().min(1).nullable(), row.name),
        en: fact(z.string().trim().min(1).nullable(), null),
      },
      region: fact(
        regionIdSchema.nullable(),
        regionIdSchema.parse(row.continent),
      ),
      capital: fact(z.string().trim().min(1).nullable(), row.capital),
      neighbors: fact(z.array(countryIdSchema), neighbors),
      flagAsset: fact(flagAssetSchema.nullable(), {
        kind: "legacy-reference",
        path: legacyFlagPath,
      }),
    };

    const record = geographyCountrySchema.safeParse(rawRecord);
    if (!record.success) {
      issues.push({
        code: "INVALID_LEGACY_COUNTRY",
        countryId: row.code,
        message: "Converted country record failed geography schema validation.",
      });
      continue;
    }
    candidateRecords.push(record.data);

    issues.push({
      code: "MISSING_ALPHA3",
      countryId: row.code,
      field: "identifiers.alpha3",
      message: "Legacy dataset does not provide an ISO alpha-3 code.",
    });
    issues.push({
      code: "MISSING_ENGLISH_NAME",
      countryId: row.code,
      field: "names.en",
      message: "Legacy dataset does not provide an English country name.",
    });
    issues.push({
      code: "UNVERIFIED_GEOGRAPHIC_FACTS",
      countryId: row.code,
      message:
        "All imported facts remain unverified; no source URL or verification date was invented.",
    });

    if (row.neighbors.length !== row.neighborNames.length) {
      issues.push({
        code: "NEIGHBOR_NAME_COUNT_MISMATCH",
        countryId: row.code,
        message: "Neighbor code/name arrays have different lengths.",
      });
    }
  }

  const sourceCodes = new Set(validSourceRows.map((row) => row.code));
  const sourceNames = new Map(
    validSourceRows.map((row) => [row.code, row.name]),
  );
  for (const row of validSourceRows) {
    for (const [index, neighborId] of row.neighbors.entries()) {
      if (
        sourceCodes.has(neighborId) &&
        row.neighborNames[index] !== sourceNames.get(neighborId)
      ) {
        issues.push({
          code: "NEIGHBOR_NAME_MISMATCH",
          countryId: row.code,
          relatedCountryId: neighborId,
          message:
            "Stored neighbor name differs from the name in the imported subset; neither value was changed.",
        });
      }
    }
  }

  for (const issue of validateCountryCollection(candidateRecords))
    issues.push(issueFromGeographyIssue(issue));

  const factsWithoutSourceUrl = candidateRecords.reduce(
    (sum, country) => sum + countFactsWithoutProvenance(country),
    0,
  );
  const factsWithoutVerifiedAt = factsWithoutSourceUrl;
  return {
    formatVersion: 1,
    source: "data/geo.json",
    records: candidateRecords,
    importedCount: candidateRecords.length,
    rejectedCount:
      parsedDataset.data.countries.length - candidateRecords.length,
    unverifiedCount: candidateRecords.length,
    factsWithoutSourceUrl,
    factsWithoutVerifiedAt,
    issues,
  };
}
