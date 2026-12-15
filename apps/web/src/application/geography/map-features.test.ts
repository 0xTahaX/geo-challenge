import { describe, expect, it } from "vitest";
import {
  prepareWorldMapFeatures,
  type RawWorldMapFeature,
} from "./map-features";
import {
  geographyCountrySchema,
  type GeographyCountry,
} from "@/domain/geography/country";

const provenance = {
  status: "unverified" as const,
  sourceUrl: null,
  verifiedAt: null,
};

function country(
  id: string,
  numeric: string,
  faName: string,
): GeographyCountry {
  return geographyCountrySchema.parse({
    id,
    identifiers: {
      alpha2: { value: id, provenance },
      alpha3: { value: null, provenance },
      numeric: { value: numeric, provenance },
    },
    names: {
      fa: { value: faName, provenance },
      en: { value: null, provenance },
    },
    region: { value: "asia", provenance },
    capital: { value: null, provenance },
    neighbors: { value: [], provenance },
    flagAsset: { value: null, provenance },
  });
}

const geometry: RawWorldMapFeature["geometry"] = {
  type: "Polygon",
  coordinates: [
    [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 0],
    ],
  ],
};

describe("prepareWorldMapFeatures", () => {
  it("joins ISO numeric geometry IDs to the matching country ID and uses its Persian label", () => {
    const result = prepareWorldMapFeatures(
      [
        {
          mapId: "364" as RawWorldMapFeature["mapId"],
          englishName: "Iran",
          geometry,
        },
      ],
      [country("IR", "364", "ایران")],
    );
    expect(result[0].properties).toEqual({
      mapId: "364",
      countryId: "IR",
      label: "ایران",
    });
  });

  it("preserves map-only features without manufacturing a geography record", () => {
    const result = prepareWorldMapFeatures(
      [
        {
          mapId: "840" as RawWorldMapFeature["mapId"],
          englishName: "United States of America",
          geometry,
        },
      ],
      [country("IR", "364", "ایران")],
    );
    expect(result[0].properties).toEqual({
      mapId: "840",
      countryId: null,
      label: "United States of America",
    });
  });

  it("leaves features without a map ID unlinked", () => {
    const result = prepareWorldMapFeatures(
      [{ mapId: null, englishName: "Unresolved map geometry", geometry }],
      [],
    );
    expect(result[0].properties.countryId).toBeNull();
  });
});
