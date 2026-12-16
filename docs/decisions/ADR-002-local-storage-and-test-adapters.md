# ADR-002: Local storage and IndexedDB contract-test adapters

- **Status:** Accepted for GC-P2-002; future schema and dependency changes require review.
- **Date:** 2026-12-16
- **Scope:** Local persistence for profiles and progress, plus the test implementation for IndexedDB contracts.
- **Rule:** G-01 (Dexie) and L-04 (ports and layer boundaries).

## Context

The app needs a local adapter for the existing storage ports, atomic multi-record level completion, and a way to run the same contract suite against real IndexedDB semantics in Node-based tests. The project keeps `npm`, has no database server in this phase, and must not add dependencies beyond the two explicitly authorized here.

## Options considered

1. **Use the browser IndexedDB API directly.** This adds no package, but requires maintaining transaction, request, and schema-upgrade plumbing in the app adapter and offers no IndexedDB test implementation by itself.
2. **Use Dexie for the runtime adapter and fake-indexeddb for development tests.** This adds one focused runtime library and one dev-only IndexedDB implementation, supports transactions and indexes, and lets the production adapter run the shared contracts under Node.

## Decision

Use Dexie for `storage-local` and fake-indexeddb only in development tests. Keep the production schema at database version 1. A documented, tested no-op v1-to-v2 migration registration helper shows where future transforms belong; it is not registered by the production v1 factory.

Versions were checked against the official npm registry on 2026-12-16:

| Package          | Role                                    | Exact version | License    | Official package metadata                    |
| ---------------- | --------------------------------------- | ------------: | ---------- | -------------------------------------------- |
| `dexie`          | Runtime IndexedDB adapter               |       `4.4.7` | Apache-2.0 | https://www.npmjs.com/package/dexie          |
| `fake-indexeddb` | Development-only IndexedDB test adapter |       `6.2.9` | Apache-2.0 | https://www.npmjs.com/package/fake-indexeddb |

Both versions are pinned exactly in `apps/web/package.json` and `apps/web/package-lock.json`. No other dependency was added for GC-P2-002.

## Consequences

- Local store creation is explicit and asynchronous. It opens IndexedDB only when `createLocalStores()` is called; it is not run during module import or SSR.
- If IndexedDB is absent or cannot be opened, the factory returns the memory stores and `persistent: false`.
- The IndexedDB adapter and in-memory adapter run the same profile, progress, and backup contract suites.
- Every retrieved record is parsed with its Zod schema. Invalid records are skipped and passed to the optional corruption callback.
- Future database schema changes must add a Dexie version declaration and an explicit, tested transform. Existing stored records carry `schemaVersion` independently of the database version.
- `fake-indexeddb` is not bundled into the app runtime.
