# Geo Challenge Web Foundation

This is the new Next.js App Router application, isolated from the legacy MVP at the repository root. The root application and its data are not imported or modified.

## Run locally

From this directory:

```sh
npm ci
npm run dev
```

Open <http://localhost:3000>.

## Checks

```sh
npm run lint
npm run format:check
npm run typecheck
npm test
npm run build
npm run test:e2e
```

Playwright's Chromium browser must be installed before running the browser suite (`npx playwright install chromium`). The test uses a local development server and does not connect to a backend.

## Architecture boundaries

- `src/domain`: pure product rules and value types; no framework, browser, or persistence imports.
- `src/application`: use cases and ports; depends on domain, not concrete adapters.
- `src/infrastructure`: concrete persistence and external-service adapters; none are added in Phase 0.
- `src/ui`: React presentation components.
- `src/app`: Next.js App Router entry points and layout.

The landing page is a technical foundation only. Game behavior, authentication, database integration, and legacy code migration are intentionally out of scope.

The initial color tokens are copied from the legacy MVP stylesheet as a provisional reference because the authoritative visual-direction documents are not present in this checkout. They are not a new product-design decision.
