"use client";

import { useCallback } from "react";
import { prepareWorldMapFeatures } from "@/application/geography/map-features";
import { loadLegacyCountryReference } from "@/infrastructure/geography/legacy-country-reference";
import { loadWorldAtlasTopology } from "@/infrastructure/geography/world-atlas-topology";
import { GameMap } from "@/ui/game-map";

export function GeographyMapScreen() {
  const loadFeatures = useCallback(async () => {
    const [rawFeatures, countryRecords] = await Promise.all([
      loadWorldAtlasTopology(),
      Promise.resolve(loadLegacyCountryReference()),
    ]);
    return prepareWorldMapFeatures(rawFeatures, countryRecords);
  }, []);

  return (
    <main className="bg-geo-background min-h-svh px-4 py-8 sm:px-8 sm:py-12">
      <div className="mx-auto max-w-6xl">
        <header className="bg-geo-ink mb-6 rounded-3xl px-5 py-6 text-white sm:px-8 sm:py-8">
          <p className="text-geo-sun text-sm font-semibold">
            مرحلهٔ یک · پایهٔ جغرافیا
          </p>
          <h1 dir="ltr" className="mt-2 text-3xl font-extrabold sm:text-4xl">
            Geo Challenge
          </h1>
          <p className="mt-4 max-w-3xl leading-8 text-white/85">
            نقشهٔ محلی جهان آماده است. اطلاعات واردشده از نسخهٔ مرجع برای نمایش و
            اتصال شناسه‌هاست و تا بررسی منبع معتبر، تأییدشده محسوب نمی‌شود.
          </p>
        </header>

        <section
          aria-labelledby="map-heading"
          className="border-geo-ink/10 bg-geo-paper shadow-geo-ink/5 rounded-3xl border p-4 shadow-xl sm:p-6"
        >
          <div className="mb-4">
            <h2 id="map-heading" className="text-xl font-bold sm:text-2xl">
              کاوش نقشهٔ جهان
            </h2>
            <p className="text-geo-ink/75 mt-2 text-sm leading-7">
              شناسه‌های نقشه از کد عددی ISO 3166-1 به رکوردهای موجود متصل
              می‌شوند؛ کشورهایی که هنوز رکورد ندارند فقط با نام منبع نقشه شناخته
              می‌شوند. نمایش مرزها بازتاب منبع داده است و تصمیم یا موضع سیاسی
              پروژه دربارهٔ مرزها نیست.
            </p>
          </div>
          <GameMap loadFeatures={loadFeatures} />
        </section>
      </div>
    </main>
  );
}
