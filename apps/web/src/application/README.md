# Application

Application use cases coordinate domain rules and ports. They may depend on `domain`, but must not depend directly on React/Next.js or concrete database adapters.

`geography/import-legacy-geography.ts` performs a deterministic pure transform and validation report for the legacy JSON. `geography/map-features.ts` joins parsed map source features to country records by ISO numeric identifier; it returns map-only features without creating missing country records.
