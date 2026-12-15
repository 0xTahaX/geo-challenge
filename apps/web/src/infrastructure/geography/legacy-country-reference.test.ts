import { describe, expect, it } from "vitest";
import { loadLegacyCountryReference } from "./legacy-country-reference";

describe("legacy geography reference", () => {
  it("loads only unverified country facts and keeps legacy flag paths as references", () => {
    const countries = loadLegacyCountryReference();
    expect(countries).toHaveLength(69);
    expect(
      countries.every(
        (country) => country.capital.provenance.status === "unverified",
      ),
    ).toBe(true);
    expect(
      countries.every(
        (country) => country.flagAsset.value?.kind === "legacy-reference",
      ),
    ).toBe(true);
  });
});
