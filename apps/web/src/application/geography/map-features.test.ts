import { describe, expect, it } from "vitest";
import {
  prepareWorldMapFeatures,
  type RawWorldMapFeature,
} from "./map-features";
import {
  geographyCountrySchema,
  type GeographyCountry,
  type IsoNumericCode,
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

const included = (...ids: string[]) => new Set(ids as IsoNumericCode[]);

describe("prepareWorldMapFeatures", () => {
  it("joins included ISO numeric geometry IDs to country records and uses Persian labels", () => {
    const result = prepareWorldMapFeatures(
      [
        {
          mapId: "364" as RawWorldMapFeature["mapId"],
          englishName: "Iran",
          geometry,
        },
      ],
      [country("IR", "364", "ایران")],
      included("364"),
    );
    expect(result[0].properties).toEqual({
      mapId: "364",
      countryId: "IR",
      label: "ایران",
    });
  });

  it("preserves an included map-only geometry without manufacturing a geography record", () => {
    const result = prepareWorldMapFeatures(
      [
        {
          mapId: "840" as RawWorldMapFeature["mapId"],
          englishName: "United States of America",
          geometry,
        },
      ],
      [country("IR", "364", "ایران")],
      included("840"),
    );
    expect(result[0].properties).toEqual({
      mapId: "840",
      countryId: null,
      label: "United States of America",
    });
  });

  it("filters out geometries outside the inclusion list even when their names look familiar", () => {
    const result = prepareWorldMapFeatures(
      [
        {
          mapId: "840" as RawWorldMapFeature["mapId"],
          englishName: "Iran",
          geometry,
        },
      ],
      [country("IR", "364", "ایران")],
      included("364"),
    );
    expect(result).toEqual([]);
  });

  it("excludes geometries without an ISO numeric ID", () => {
    const result = prepareWorldMapFeatures(
      [{ mapId: null, englishName: "Unresolved map geometry", geometry }],
      [],
      included(),
    );
    expect(result).toEqual([]);
  });
});
