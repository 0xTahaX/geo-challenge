# Geo Challenge Web Foundation

This is the new Next.js App Router application, isolated from the legacy MVP at the repository root. The root application and its data are not imported for runtime use; the legacy geography JSON is read only by the explicit import task.

## Run locally

From this directory:

```sh
npm ci
npm run dev
```

Open <http://localhost:3000>.

## Geography import and checks

`npm run data:import:legacy` reads the root `data/geo.json` and root flag filenames, then deterministically writes `src/infrastructure/geography/data/legacy-country-reference.json` and `legacy-import-report.json`. It never changes the legacy source or a database. Every imported fact remains unverified until a reviewer supplies source URLs and verification dates.

The local world map is `public/maps/countries-110m.json`. Source, version, license notice, attribution, and unresolved map-ID limitations are documented in `public/maps/README.md`.

Run checks with:

```sh
npm run lint
npm run format:check
npm run typecheck
npm test
npm run build
npm run test:e2e
```

Playwright's Chromium browser must be installed before running the browser suite. On Linux, install the browser and its system dependencies with:

```sh
npx playwright install --with-deps chromium
npm run test:e2e
```

The CI workflow installs Chromium before running E2E. The browser tests and axe accessibility audit use only the local app and map asset.

## Architecture boundaries

- `src/domain`: pure product rules and typed geography records; no framework, browser, or persistence imports.
- `src/application`: import and map-preparation use cases; depends on domain contracts, not concrete persistence adapters.
- `src/infrastructure`: validated local content and TopoJSON adapters.
- `src/ui`: React presentation; `GameMap` receives prepared map features through an injected loader.
- `src/app`: Next.js App Router entry points and composition root.

The current UI is limited to the local world map and data foundation. Authentication, a backend, game mechanics, and persistence are intentionally out of scope.

The initial color tokens reuse the legacy MVP palette as a provisional reference because the authoritative visual-direction documents are not present in this checkout.
