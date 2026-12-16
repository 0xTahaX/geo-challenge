"use client";

import { useCallback } from "react";
import { prepareWorldMapFeatures } from "@/application/geography/map-features";
import { loadLegacyCountryReference } from "@/infrastructure/geography/legacy-country-reference";
import { loadMapInclusionList } from "@/infrastructure/geography/map-inclusion-list";
import { loadWorldAtlasTopology } from "@/infrastructure/geography/world-atlas-topology";
import { GameMap } from "@/ui/game-map";
import { messages } from "@/ui/messages";

export function GeographyMapScreen() {
  const loadFeatures = useCallback(async () => {
    const [rawFeatures, countryRecords] = await Promise.all([
      loadWorldAtlasTopology(),
      Promise.resolve(loadLegacyCountryReference()),
    ]);
    return prepareWorldMapFeatures(
      rawFeatures,
      countryRecords,
      loadMapInclusionList(),
    );
  }, []);

  return (
    <main className="bg-geo-background min-h-svh px-4 py-8 sm:px-8 sm:py-12">
      <div className="mx-auto max-w-6xl">
        <header className="bg-geo-ink mb-6 rounded-3xl px-5 py-6 text-white sm:px-8 sm:py-8">
          <p className="text-geo-sun text-sm font-semibold">
            {messages.screen.phase}
          </p>
          <h1 dir="ltr" className="mt-2 text-3xl font-extrabold sm:text-4xl">
            {messages.screen.brand}
          </h1>
          <p className="mt-4 max-w-3xl leading-8 text-white/85">
            {messages.screen.introduction}
          </p>
        </header>

        <section
          aria-labelledby="map-heading"
          className="border-geo-ink/10 bg-geo-paper shadow-geo-ink/5 rounded-3xl border p-4 shadow-xl sm:p-6"
        >
          <div className="mb-4">
            <h2 id="map-heading" className="text-xl font-bold sm:text-2xl">
              {messages.screen.heading}
            </h2>
            <p className="text-geo-ink/75 mt-2 text-sm leading-7">
              {messages.screen.mapExplanation}
            </p>
          </div>
          <GameMap loadFeatures={loadFeatures} />
        </section>
      </div>
    </main>
  );
}
