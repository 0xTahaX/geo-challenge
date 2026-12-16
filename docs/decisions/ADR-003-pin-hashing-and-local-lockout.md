# ADR-003: Local PIN hashing and UX lockout

- **Status:** Accepted for GC-P2-003.
- **Date:** 2026-12-15.
- **Scope:** Four-digit local student PINs and persisted attempt lockout.
- **Rule:** L-01/L-04 and plan §6.2.

## Decision

Use the browser's Web Crypto API for PBKDF2-HMAC-SHA-256, with a cryptographically random 16-byte salt and a stored iteration count. The selected default is **600,000 iterations**. The official OWASP Password Storage Cheat Sheet currently lists PBKDF2-HMAC-SHA-256 at 600,000 iterations as its recommended work factor when PBKDF2 is selected for FIPS-140 requirements; it otherwise prefers Argon2id (or scrypt where appropriate). GC-P2-003 specifically requires WebCrypto PBKDF2, so this implementation follows that PBKDF2 work factor and does not imply FIPS certification.

The choice is a balance for mobile: use the browser's native WebCrypto implementation, perform the derivation only at profile creation or an actual PIN attempt (never per keystroke), and keep salt/hash/iteration metadata per record. This workspace has no representative low-end-phone benchmark; 600,000 is the documented baseline, and slow-device timing remains a deployment/device check. Because the PIN is only four digits, hashing and lockout do not make it strong authentication.

Lockout is a local UX friction measure: after each group of five consecutive wrong attempts, lock for 30 seconds, doubling each lock up to ten minutes; successful verification resets the state. A person controlling the browser can alter/reset local IndexedDB, so this is not a security control.

Profile schema v2 adds `{ failures, lockedUntil }`. Dexie's tested v1→v2 migration supplies the empty state to existing profiles. Legacy opaque PIN hashes that lack an algorithm tag remain readable as opaque data but are not treated as current PBKDF2 records for verification.

## Source

- OWASP, Password Storage Cheat Sheet, PBKDF2 section: https://github.com/OWASP/CheatSheetSeries/blob/master/cheatsheets/Password_Storage_Cheat_Sheet.md
