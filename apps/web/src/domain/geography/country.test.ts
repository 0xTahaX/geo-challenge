import { describe, expect, it } from "vitest";
import {
  buildCountryIndexByNumericCode,
  countryIdForMapNumericCode,
  geographyCountrySchema,
  validateCountryCollection,
  type GeographyCountry,
} from "./country";

const unverified = {
  status: "unverified" as const,
  sourceUrl: null,
  verifiedAt: null,
};

function country(
  id: string,
  numeric: string,
  neighbors: string[] = [],
): GeographyCountry {
  return geographyCountrySchema.parse({
    id,
    identifiers: {
      alpha2: { value: id, provenance: unverified },
      alpha3: { value: null, provenance: unverified },
      numeric: { value: numeric, provenance: unverified },
    },
    names: {
      fa: { value: `نام ${id}`, provenance: unverified },
      en: { value: null, provenance: unverified },
    },
    region: { value: "asia", provenance: unverified },
    capital: { value: "پایتخت", provenance: unverified },
    neighbors: { value: neighbors, provenance: unverified },
    flagAsset: { value: null, provenance: unverified },
  });
}

describe("geography country schema", () => {
  it("accepts unverified facts but requires source URL and verification date for approved facts", () => {
    const record = country("IR", "364");
    expect(geographyCountrySchema.safeParse(record).success).toBe(true);

    const invalidApproved = {
      ...record,
      capital: {
        value: "Tehran",
        provenance: { status: "approved", sourceUrl: null, verifiedAt: null },
      },
    };
    expect(geographyCountrySchema.safeParse(invalidApproved).success).toBe(
      false,
    );

    const approved = {
      ...record,
      capital: {
        value: "Tehran",
        provenance: {
          status: "approved",
          sourceUrl: "https://example.org/source",
          verifiedAt: "2026-12-15T00:00:00.000Z",
        },
      },
    };
    expect(geographyCountrySchema.safeParse(approved).success).toBe(true);
  });

  it("reports duplicate country and numeric identifiers", () => {
    const issues = validateCountryCollection([
      country("IR", "364"),
      country("IR", "364"),
    ]);
    expect(issues.map((issue) => issue.code)).toContain("DUPLICATE_COUNTRY_ID");
    expect(issues.map((issue) => issue.code)).toContain(
      "DUPLICATE_NUMERIC_CODE",
    );
    expect(() =>
      buildCountryIndexByNumericCode([
        country("IR", "364"),
        country("IQ", "364"),
      ]),
    ).toThrow(/Duplicate ISO numeric code/);
  });

  it("reports unresolved and non-reciprocal neighbor references without correcting them", () => {
    const records = [country("IR", "364", ["IQ", "AF"]), country("IQ", "368")];
    const issues = validateCountryCollection(records);
    expect(issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: "NON_RECIPROCAL_NEIGHBOR",
          countryId: "IR",
          relatedCountryId: "IQ",
        }),
        expect.objectContaining({
          code: "NEIGHBOR_OUTSIDE_DATASET",
          countryId: "IR",
          relatedCountryId: "AF",
        }),
      ]),
    );
    expect(records[0].neighbors.value).toEqual(["IQ", "AF"]);
  });

  it("maps ISO numeric map IDs to a country record when one is present", () => {
    const countryRecord = country("IR", "364");
    const index = buildCountryIndexByNumericCode([countryRecord]);
    expect(
      countryIdForMapNumericCode(
        countryRecord.identifiers.numeric.value,
        index,
      ),
    ).toBe("IR");
    expect(
      countryIdForMapNumericCode(
        "368" as typeof countryRecord.identifiers.numeric.value,
        index,
      ),
    ).toBeUndefined();
  });
});
