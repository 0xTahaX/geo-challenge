import { z } from "zod";
import {
  geographyCountryListSchema,
  isoNumericCodeSchema,
  type GeographyCountry,
  type IsoNumericCode,
} from "@/domain/geography/country";
import { gameEntitySchema, type GameEntity } from "@/domain/game";

/**
 * Maps only owner-included numeric IDs with an approved Persian name.
 * Unapproved optional facts are omitted rather than promoted into game content.
 */
export function toGameEntities(
  countries: readonly GeographyCountry[],
  allowedIds: ReadonlySet<IsoNumericCode>,
): GameEntity[] {
  const parsedCountries = geographyCountryListSchema.parse(countries);
  const parsedAllowedIds = z.set(isoNumericCodeSchema).parse(allowedIds);

  return parsedCountries.flatMap((country) => {
    if (!parsedAllowedIds.has(country.identifiers.numeric.value)) return [];
    if (
      country.names.fa.provenance.status !== "approved" ||
      country.names.fa.value === null
    ) {
      return [];
    }

    const capital =
      country.capital.provenance.status === "approved" &&
      country.capital.value !== null
        ? { fa: country.capital.value, aliasesFa: [] }
        : undefined;
    const region =
      country.region.provenance.status === "approved"
        ? country.region.value
        : null;

    return [
      gameEntitySchema.parse({
        id: country.id,
        names: { fa: country.names.fa.value, aliasesFa: [] },
        ...(capital ? { capital } : {}),
        region,
        difficulty: 1,
      }),
    ];
  });
}
