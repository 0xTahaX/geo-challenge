import { describe, expect, it } from "vitest";
import {
  geographyCountrySchema,
  type GeographyCountry,
  type IsoNumericCode,
} from "@/domain/geography/country";
import { toGameEntities } from "./to-game-entities";

const approved = {
  status: "approved" as const,
  sourceUrl: "https://example.invalid/synthetic-fixture",
  verifiedAt: "2026-12-16T00:00:00.000Z",
};
const unverified = {
  status: "unverified" as const,
  sourceUrl: null,
  verifiedAt: null,
};

function fixtureCountry(
  id: string,
  numeric: string,
  nameStatus: "approved" | "unverified" = "approved",
): GeographyCountry {
  const nameProvenance = nameStatus === "approved" ? approved : unverified;
  return geographyCountrySchema.parse({
    id,
    identifiers: {
      alpha2: { value: id, provenance: approved },
      alpha3: { value: null, provenance: unverified },
      numeric: { value: numeric, provenance: approved },
    },
    names: {
      fa: {
        value: `کشور آزمایشی ${id}`,
        provenance: nameProvenance,
      },
      en: { value: null, provenance: unverified },
    },
    region: { value: "fixture-region", provenance: approved },
    capital: {
      value: `پایتخت آزمایشی ${id}`,
      provenance: approved,
    },
    neighbors: { value: [], provenance: unverified },
    flagAsset: { value: null, provenance: unverified },
  });
}

describe("toGameEntities", () => {
  it("maps allowed numeric IDs and drops records outside the inclusion set", () => {
    const result = toGameEntities(
      [fixtureCountry("ZZ", "901"), fixtureCountry("XX", "902")],
      new Set(["901"] as IsoNumericCode[]),
    );

    expect(result).toEqual([
      {
        id: "ZZ",
        names: { fa: "کشور آزمایشی ZZ", aliasesFa: [] },
        capital: { fa: "پایتخت آزمایشی ZZ", aliasesFa: [] },
        region: "fixture-region",
        difficulty: 1,
      },
    ]);
    expect(result.some(({ id }) => id === "XX")).toBe(false);
  });

  it("does not pass unverified Persian names into the game engine", () => {
    const result = toGameEntities(
      [fixtureCountry("ZZ", "901", "unverified")],
      new Set(["901"] as IsoNumericCode[]),
    );
    expect(result).toEqual([]);
  });
});
