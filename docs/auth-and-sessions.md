# Auth and sessions in phase 1

## What this does—and does not—secure

Phase 1 has no server-side student database. Profiles, nickname, avatar, tier, PIN hash, PIN-attempt lockout state, and progress live in this browser's IndexedDB. A browser profile can be removed or copied by someone with access to the device or browser storage. PIN lockout is a user-experience safeguard for a shared device, **not a security boundary**: a determined person with developer tools or direct storage access can bypass it, replace local data, or delete the hash. A four-digit PIN has low entropy and must not be presented as protection against a capable attacker.

The client verifies a PIN against a salted PBKDF2-HMAC-SHA-256 record before it requests a session. PIN text is never sent to a Route Handler, included in the session token, or logged. The session endpoint receives only a validated `profileId`. Since the server has no profile or student data to protect, the signed cookie is only a routing/role hint—not proof of a remotely authenticated student identity. Anyone able to call the endpoint can request a student routing cookie for a profile ID. Proxy's redirect is an optimistic navigation check, not authorization for private server data.

If `SESSION_SECRET` is missing or shorter than 32 UTF-8 bytes, session creation fails closed; there is no default or insecure fallback. Set it separately in Vercel Production and Preview. `.env.example` names the variable but deliberately contains no value. CI uses a clearly test-only dummy secret.

## PIN and local lockout

PINs are exactly four digits. Latin, Persian, and Arabic-Indic digits normalize to Latin before hashing. A fresh random 16-byte salt is generated for every PIN. The local hash record stores the algorithm and PBKDF2 iteration count so future changes can be versioned. Five consecutive failures trigger a 30-second lock; each further group of five doubles the lock up to ten minutes. A correct PIN resets the count. The attempt count and deadline are stored with the local profile and migrate with the profile schema.

This lockout is intentionally described as UX-only. It is not rate limiting on a trusted server and does not prevent resetting or editing IndexedDB.

## Session cookie

A successful local PIN check (or selecting a profile with no PIN) sends `POST /api/session` with only `{ profileId }`. The server signs an HS256 `jose` token with `pid`, `role: "student"`, `iat`, and `exp`; lifetime is seven days. The `gc_session` cookie is HttpOnly, SameSite=Lax, Path `/`, and Secure in production. `DELETE /api/session` clears it. `GET /api/session` returns only the validated profile ID and role for the client home shell; it never returns PIN material.

Next.js 16.5.2 uses the `proxy.ts` convention (the former Middleware convention is renamed). Proxy checks `/home` and descendants and redirects missing, invalid, expired, or wrong-role cookies to `/login`. The small route decision is separately unit-tested. Keep authorization checks next to any future server-side data access; do not treat Proxy as a full session-management or authorization layer.

## When a database arrives

The planned later flow is class code + nickname + PIN with server-side verification. At that point, move credential verification and lockout enforcement to a trusted server/data layer, protect stored secrets and rate-limit attempts there, define session revocation/rotation, and authorize every request against server-side ownership/role data. The phase-1 cookie is not a migration shortcut for that design. Follow the product plan and obtain owner review before introducing student data on the server.
