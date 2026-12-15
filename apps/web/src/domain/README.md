# Domain

Pure product rules and value types belong here. This layer must not import React, Next.js, browser APIs, Dexie, SQLite, PostgreSQL, or infrastructure modules. Keep functions deterministic where practical and test them without a browser or database.

`geography/country.ts` defines country identifiers, fact-level provenance, country schemas, collection diagnostics, and the pure numeric-map-ID index. Approved facts require an HTTPS/HTTP source URL and an ISO timestamp. Legacy imports use the explicit `unverified` status with a null source URL and null verification date.
