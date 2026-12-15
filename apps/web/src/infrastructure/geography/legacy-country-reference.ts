import legacyReference from "./data/legacy-country-reference.json";
import {
  geographyCountryListSchema,
  type GeographyCountry,
} from "@/domain/geography/country";

const parsed = geographyCountryListSchema.parse(legacyReference.records);

/** This bundle contains only explicitly unverified legacy reference records. */
export function loadLegacyCountryReference(): readonly GeographyCountry[] {
  return parsed;
}
