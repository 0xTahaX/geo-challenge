# ADR-001: Tooling and application-boundary deviations for GC-P1-001

- **Status:** Accepted as a record of the current implementation; future changes require owner review.
- **Date:** 2026-12-15
- **Scope:** GC-P1-001 geography foundation and its verification close-out.

## Context

The product rules require npm to remain the package manager until the owner decides otherwise. GC-P1-001 also had to remain isolated from the legacy MVP while establishing domain, application, infrastructure, UI, and route-composition boundaries. The Arena session assigns and fixes the active branch name.

## Recorded deviations

### npm rather than pnpm

**Current state:** `apps/web/package.json` and `apps/web/package-lock.json` use npm. There is no pnpm migration in this work.

**Reason:** The owner explicitly directed the project to keep npm until a package-manager decision is made. The request to record npm vs pnpm as a deviation is therefore documented, not treated as authorization to migrate.

**Proposal:** Keep npm until the owner makes and records a package-manager decision. No migration is proposed in this ADR.

### Isolated `apps/web` application structure

**Current state:** The new Next.js App Router application is in `apps/web`; the legacy root application/data remain separate. Within `apps/web`, geography models and validation are in `src/domain/geography/country.ts`, import/map-preparation use cases are in `src/application/geography/`, local map and content adapters are in `src/infrastructure/geography/`, React presentation is in `src/ui/`, and `src/app/` composes the page.

**Reason:** This preserves the legacy MVP as a read-only reference and provides the requested boundaries. There was no root `AGENTS.md`, `docs/geo-challenge-plan.md`, or `docs/PROGRESS.md` in the checkout on initial inspection; absent owner/product decisions were not reconstructed.

**Proposal:** Keep the app isolated unless the owner approves an integration or migration plan. No restructure is proposed here.

### Arena-fixed branch name

**Current state:** Work was performed on `arena/c25f4018-geo-challenge`, the session-assigned branch, rather than `feat/gc-p1-001-geography-map`.

**Reason:** Arena fixes the branch for this session and does not permit renaming or switching to another branch. The branch restriction was followed.

**Proposal:** None; retain the platform-assigned name for this session.

## Project guidance file proposal (not applied)

`apps/web/AGENTS.md` exists and contains Next.js-generated agent instructions. No edits were made to it. If the owner wants project-specific guidance there, propose appending a project section **after** the generated blocks covering: domain purity and ports; source/provenance and disputed-geography safeguards; Persian message catalogs and RTL logical CSS properties; no student personal data or third-party tracking; no destructive legacy changes; and required validation commands. Preserve the generated block verbatim. There is no root `AGENTS.md` to update in this checkout.

## Accessibility test dependency

**Current state:** `@axe-core/playwright@4.14.1` is a development-only dependency. The browser suite audits the rendered map page and fails on axe violations with serious or critical impact.

**Reason:** The task requires an automated accessibility check in CI. The dependency is confined to E2E tests and adds no runtime or tracking behavior.

## Verification follow-up

The previous CI attempts installed Chromium successfully but E2E initially failed to find the Iran control. Browser diagnostics found failed Next.js HMR WebSocket handshakes at `127.0.0.1`; `apps/web/next.config.ts` had allowed only the Arena preview origin. The local Playwright origin was added to `allowedDevOrigins`, enabling the browser client. Follow-up tests exposed and fixed two test/interaction cases: React development Strict Mode invokes the initial loader twice, and pointer capture required handling pointer selection on release. The completed CI run [49744405343](https://github.com/0xTahaX/geo-challenge/actions/runs/49744405343) passed all steps, including `npx playwright install --with-deps chromium`, all seven Playwright E2E tests (including axe), and the production build. Local browser setup instructions are in `apps/web/README.md`; a local browser download was blocked by the sandbox's TLS connection to `cdn.playwright.dev`.
