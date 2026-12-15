import { z } from "zod";

export const countryIdSchema = z
  .string()
  .regex(/^[A-Z]{2}$/)
  .brand<"CountryId">();
export const isoAlpha3Schema = z
  .string()
  .regex(/^[A-Z]{3}$/)
  .brand<"IsoAlpha3">();
export const isoNumericCodeSchema = z
  .string()
  .regex(/^\d{3}$/)
  .brand<"IsoNumericCode">();
export const regionIdSchema = z
  .string()
  .regex(/^[a-z][a-z0-9-]*$/)
  .brand<"RegionId">();

export type CountryId = z.infer<typeof countryIdSchema>;
export type IsoAlpha3 = z.infer<typeof isoAlpha3Schema>;
export type IsoNumericCode = z.infer<typeof isoNumericCodeSchema>;
export type RegionId = z.infer<typeof regionIdSchema>;

export const provenanceSchema = z.discriminatedUnion("status", [
  z.strictObject({
    status: z.literal("approved"),
    sourceUrl: z.url({ protocol: /^https?$/ }),
    verifiedAt: z.iso.datetime(),
  }),
  z.strictObject({
    status: z.literal("unverified"),
    sourceUrl: z.url().nullable(),
    verifiedAt: z.null(),
  }),
]);

export type Provenance = z.infer<typeof provenanceSchema>;

export function factSchema<T extends z.ZodType>(valueSchema: T) {
  return z.strictObject({
    value: valueSchema,
    provenance: provenanceSchema,
  });
}

export const flagAssetSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("local"),
    src: z.string().startsWith("/"),
  }),
  z.strictObject({
    kind: z.literal("legacy-reference"),
    path: z.string().min(1),
  }),
]);

const nullableNameSchema = z.string().trim().min(1).nullable();

export const geographyCountrySchema = z
  .strictObject({
    id: countryIdSchema,
    identifiers: z.strictObject({
      alpha2: factSchema(countryIdSchema),
      alpha3: factSchema(isoAlpha3Schema.nullable()),
      numeric: factSchema(isoNumericCodeSchema),
    }),
    names: z.strictObject({
      fa: factSchema(nullableNameSchema),
      en: factSchema(nullableNameSchema),
    }),
    region: factSchema(regionIdSchema.nullable()),
    capital: factSchema(nullableNameSchema),
    neighbors: factSchema(z.array(countryIdSchema)),
    flagAsset: factSchema(flagAssetSchema.nullable()),
  })
  .superRefine((country, context) => {
    if (country.identifiers.alpha2.value !== country.id) {
      context.addIssue({
        code: "custom",
        path: ["identifiers", "alpha2", "value"],
        message: "alpha2 identifier must match country id",
      });
    }
  });

export type GeographyCountry = z.infer<typeof geographyCountrySchema>;
export const geographyCountryListSchema = z.array(geographyCountrySchema);

export type GeographyIssueCode =
  | "DUPLICATE_COUNTRY_ID"
  | "DUPLICATE_NUMERIC_CODE"
  | "INVALID_NEIGHBOR_REFERENCE"
  | "NEIGHBOR_OUTSIDE_DATASET"
  | "DUPLICATE_NEIGHBOR_REFERENCE"
  | "SELF_NEIGHBOR_REFERENCE"
  | "NON_RECIPROCAL_NEIGHBOR";

export interface GeographyIssue {
  code: GeographyIssueCode;
  countryId: string;
  relatedCountryId?: string;
}

/** Structural consistency checks; these report source data and never repair it. */
export function validateCountryCollection(
  countries: readonly GeographyCountry[],
): GeographyIssue[] {
  const issues: GeographyIssue[] = [];
  const idCounts = new Map<string, number>();
  const numericCounts = new Map<string, number>();
  const countriesById = new Map<string, GeographyCountry>();

  for (const country of countries) {
    idCounts.set(country.id, (idCounts.get(country.id) ?? 0) + 1);
    const numeric = country.identifiers.numeric.value;
    numericCounts.set(numeric, (numericCounts.get(numeric) ?? 0) + 1);
    if (!countriesById.has(country.id)) countriesById.set(country.id, country);
  }

  for (const country of countries) {
    if ((idCounts.get(country.id) ?? 0) > 1) {
      issues.push({ code: "DUPLICATE_COUNTRY_ID", countryId: country.id });
    }
    if ((numericCounts.get(country.identifiers.numeric.value) ?? 0) > 1) {
      issues.push({ code: "DUPLICATE_NUMERIC_CODE", countryId: country.id });
    }

    const seenNeighbors = new Set<string>();
    for (const neighborId of country.neighbors.value) {
      if (neighborId === country.id) {
        issues.push({
          code: "SELF_NEIGHBOR_REFERENCE",
          countryId: country.id,
          relatedCountryId: neighborId,
        });
      }
      if (seenNeighbors.has(neighborId)) {
        issues.push({
          code: "DUPLICATE_NEIGHBOR_REFERENCE",
          countryId: country.id,
          relatedCountryId: neighborId,
        });
      }
      seenNeighbors.add(neighborId);

      const neighbor = countriesById.get(neighborId);
      if (!neighbor) {
        issues.push({
          code: "NEIGHBOR_OUTSIDE_DATASET",
          countryId: country.id,
          relatedCountryId: neighborId,
        });
      } else if (!neighbor.neighbors.value.includes(country.id)) {
        issues.push({
          code: "NON_RECIPROCAL_NEIGHBOR",
          countryId: country.id,
          relatedCountryId: neighborId,
        });
      }
    }
  }

  return issues;
}

export function buildCountryIndexByNumericCode(
  countries: readonly GeographyCountry[],
): ReadonlyMap<IsoNumericCode, CountryId> {
  const index = new Map<IsoNumericCode, CountryId>();
  for (const country of countries) {
    const numeric = country.identifiers.numeric.value;
    if (index.has(numeric))
      throw new Error(`Duplicate ISO numeric code: ${numeric}`);
    index.set(numeric, country.id);
  }
  return index;
}

export function countryIdForMapNumericCode(
  numericCode: IsoNumericCode,
  index: ReadonlyMap<IsoNumericCode, CountryId>,
): CountryId | undefined {
  return index.get(numericCode);
}
