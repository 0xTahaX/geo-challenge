# ADR-004: Signed student routing sessions with jose

- **Status:** Accepted for GC-P2-003.
- **Date:** 2026-12-15.
- **Scope:** The phase-1 student-routing cookie only; not remote student authentication.
- **Rule:** L-01/L-04 and plan §6.2–§6.4.

## Decision

Use `jose@6.3.1` (MIT) as the only new runtime dependency. Version and license were checked against official npm package metadata on 2026-12-15 and are pinned in `apps/web/package.json` and the lockfile.

Sign and verify a seven-day HS256 token with claims `pid`, `role: "student"`, `iat`, and `exp`. The secret is read from `SESSION_SECRET`, measured as UTF-8 bytes, and must be at least 32 bytes. Missing/short secrets fail closed in all environments; no fallback key is provided. The API sets `gc_session` as HttpOnly, SameSite=Lax, Path `/`, Secure in production, with Max-Age equal to token lifetime. CI receives a non-production test-only value; `.env.example` contains only the empty variable name.

Next.js 16.5.2's official file convention is `proxy.ts`; its installed docs say Middleware was renamed to Proxy. Proxy is used only as an optimistic `/home` redirect check. It does not authorize future server data. In this phase the server has no student database, and the session API receives only a profile ID after the client has checked the local PIN. The cookie is therefore a routing/role hint, not authentication against a trusted server-side identity store.

## Sources

- npm package metadata: https://www.npmjs.com/package/jose
- Next.js v16.5.2 Proxy file convention: https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/03-file-conventions/proxy.mdx
