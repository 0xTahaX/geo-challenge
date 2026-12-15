import type { Feature, MultiPolygon, Polygon } from "geojson";
import {
  buildCountryIndexByNumericCode,
  countryIdForMapNumericCode,
  type CountryId,
  type GeographyCountry,
  type IsoNumericCode,
} from "@/domain/geography/country";

export type CountryMapGeometry = Polygon | MultiPolygon;

export interface RawWorldMapFeature {
  mapId: IsoNumericCode | null;
  englishName: string;
  geometry: CountryMapGeometry;
}

export type PreparedWorldMapFeature = Feature<
  CountryMapGeometry,
  {
    mapId: IsoNumericCode | null;
    countryId: CountryId | null;
    label: string;
  }
>;

/** Joins map numeric IDs to available country records without manufacturing missing records. */
export function prepareWorldMapFeatures(
  rawFeatures: readonly RawWorldMapFeature[],
  countries: readonly GeographyCountry[],
): PreparedWorldMapFeature[] {
  const byNumeric = buildCountryIndexByNumericCode(countries);
  const byId = new Map(countries.map((country) => [country.id, country]));

  return rawFeatures.map((feature) => {
    const countryId = feature.mapId
      ? (countryIdForMapNumericCode(feature.mapId, byNumeric) ?? null)
      : null;
    const country = countryId ? byId.get(countryId) : undefined;
    const persianName = country?.names.fa.value;

    return {
      type: "Feature",
      id: feature.mapId ?? undefined,
      geometry: feature.geometry,
      properties: {
        mapId: feature.mapId,
        countryId,
        label: persianName ?? feature.englishName,
      },
    };
  });
}
