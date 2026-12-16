# Storage ports and adapters (GC-P2-002)

## Layering and public types

- `src/domain/ports/` declares `ProfileStore`, `ProgressStore`, `IdGenerator`, and the shared `Clock` type.
- `src/domain/storage/records.ts` owns Zod schemas for profiles, persisted progress records, and `BackupV1`.
- `src/application/storage/` contains port-driven use cases (`completeLevel`, `getDueItems`, `exportBackup`, and `importBackup`). It has no adapter imports.
- `src/infrastructure/storage-memory/` supplies the non-persistent implementation and test double.
- `src/infrastructure/storage-local/` supplies the Dexie/IndexedDB adapter and `createLocalStores()` factory.
- `src/app/` is the permitted composition-root location. Infrastructure is otherwise referenced by tests only.

All port operations are asynchronous. Inputs and returned records are validated; storage records have stable IDs, ISO-8601 UTC `createdAt`/`updatedAt` timestamps, and `schemaVersion: 1`. `ItemState` remains the engine's existing type (including numeric epoch scheduling fields); its persisted envelope adds an ID, profile ID, an ISO update timestamp used for conflict resolution, and its own schema version.

A profile nickname is 1–24 Unicode characters from the Persian/Arabic-script letter set, Persian/Arabic-Indic digits, spaces, and ZWNJ. Email/URL punctuation is not allowed, and seven-or-more adjacent Persian/Arabic-Indic digits after whitespace/ZWNJ removal are rejected as phone-like. PIN data is represented only as opaque `{salt, hash, iterations}`; this task does not compute, verify, or import PIN material.

## Port behavior

### `ProfileStore`

- `list`, `get`, `create`, and `update` return schema-validated records.
- `delete(profileId)` atomically removes the profile and all of its item states, level results, wallet, and achievement unlocks.
- The in-memory and Dexie implementations share the same profile CRUD and cascade contracts.

### `ProgressStore`

- Item states are returned as persisted envelopes containing the engine `ItemState`; the logical upsert key is `(profileId, ItemKey)`. `saveItemStates` compares envelope `updatedAt` values, and an older update never replaces a newer value. Stored timestamps are UTC ISO strings with fixed-width components so lexical ordering is chronological.
- A level result is unique per `(profileId, levelId)`. More stars wins; ties use higher accuracy; exact ties keep the existing best. Every committed completion increments `attempts`, even when the best score remains unchanged.
- `getWallet` returns a zero-valued wallet if none has been stored yet. Wallet deltas are non-negative.
- `unlockAchievement` is idempotent for `(profileId, achievementId)`.
- `commitLevelCompletion(profileId, {levelResult, itemStates, walletDelta})` is one transaction. It applies item-state upserts, the best-result/attempt update, and wallet changes together or not at all. XP is awarded for every successful completion. Coins are awarded only for the first result for a level; the adapter rechecks this inside the transaction to avoid duplicate first-completion coins under concurrent calls.
- `mergeBackupProgress` is a backup-specific atomic merge primitive. It applies item-state LWW, best-result selection, max wallet values, and achievement union without awarding rewards. It does not replace or alter an existing profile.

The memory adapter serializes writes and stages map changes before replacing live state. Dexie uses a single read-write transaction over all participating tables. Contract tests inject a failure after the staged/transactional level-result write and verify that item states, results, and wallet remain unchanged.

## Corrupt records and storage availability

Every record returned from IndexedDB is parsed through its table's Zod schema. Invalid records are omitted and, when supplied, reported to `onCorruptRecord(table, value, error)`. A reporting callback that itself throws is contained so it cannot turn a read into an application exception. No silent coercion or field repair is performed.

The current Dexie database schema is version 2. Its tested v1→v2 migration adds `pinAttempts: { failures: 0, lockedUntil: null }` to existing profiles and bumps their profile `schemaVersion` to 2; other tables keep their own record version. Record `schemaVersion` values remain separate from Dexie's database version.

`createLocalStores()` is asynchronous and must be called client-side from a composition root, never at module import time or during SSR. It explicitly tests IndexedDB availability/opening. If `indexedDB` is absent or opening fails (including private-mode restrictions), it returns the in-memory adapter with `persistent: false`; otherwise it returns the Dexie stores with `persistent: true`. No UI warning is implemented here.

## Level completion use case and rewards

`completeLevel` receives the profile/level IDs, engine `LevelResult`, `ProgressStore`, and injected `Clock`. It forwards engine item-state updates and derives the wallet XP delta from the engine result. `STORAGE_USE_CASE_CONFIG.coinsPerStar` is the single F-05 setting (default `5`); first-time level completion receives `stars × 5` coins, while the store enforces first-completion semantics atomically. `getDueItems` loads stored envelopes and delegates selection/sorting to the engine's `dueItems` function.

## Backup format and merge rules

`BackupV1` is strict Zod-validated JSON with `version: 1`, a profile without `pin`, persisted item states, best level results and attempts, wallet, achievement unlocks, and `exportedAt`. Cross-profile records, duplicate item keys/level IDs/achievement IDs, unknown fields, invalid timestamps, and malformed entity values are rejected.

- `exportBackup(profileId)` returns the JSON string. `exportBackupCode(profileId)` encodes the same UTF-8 JSON as unpadded base64url.
- `importBackup`/`importBackupCode` validate the entire payload and size before performing any write. The JSON payload limit is **256 KiB**; the encoded code is subject to the corresponding base64url ceiling. Compression is out of scope.
- Base64url is transport encoding only: the backup is not encrypted or cryptographically signed. Validation detects malformed/tampered content that no longer satisfies JSON/schema constraints; it is not an authenticity guarantee.
- A new profile is restored with the same ID and timestamps, and `pin: null`. PIN material is never imported. When the profile ID already exists, local profile fields and PIN are preserved.
- Item states merge by newer ISO `updatedAt`; results merge by the best-result rule and use the maximum attempts count (re-importing the same backup does not double-count attempts); wallet values use `max(local, imported)` independently for XP and coins; achievements are unioned by achievement ID.
- Invalid, hostile, oversized, or PIN-bearing backups are rejected before creating a profile or writing progress. Valid progress merges use one adapter transaction.

The backup code is intended for manual transfer, not secure transport. Handle the JSON/code as user data and do not send it to analytics or a third party.

## Future database adapter (mapping notes only)

A later Postgres/Drizzle adapter should preserve these port semantics without moving persistence rules into the domain:

- Use profile-keyed tables for profiles, item states, level results, wallets, and achievement unlocks. Add foreign keys from all progress tables to profiles with cascading deletion.
- Enforce unique `(profile_id, entity_id, skill)` and `(profile_id, level_id)` keys. Keep the engine item state as validated JSON or explicit columns, with its envelope update timestamp and schema version represented separately.
- Implement item-state upsert with a conditional update only when incoming `updated_at >= stored.updated_at`. Serialize level completion in one database transaction; lock/read the level-result and wallet rows so best-result attempts and first-completion coins remain race-safe.
- Apply backup imports in a transaction; use the same LWW, best-result, max-wallet, and achievement-union rules. Validate the full backup before beginning database writes.
- Run the shared profile/progress/backup contracts against the future adapter before selecting it at a composition root. No Drizzle code or database server is part of GC-P2-002.

## Future ports (not implemented)

- `LeaderboardStore` — only after the product and privacy decisions authorize leaderboard scope and fields.
- `SyncStore` — only when cross-device/server synchronization is planned, with an owner-approved conflict and deletion policy.
- A future content port may be needed for sourced static geography facts, but it is outside this storage task.
