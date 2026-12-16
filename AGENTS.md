# AGENTS.md — Geo Challenge

> **Version 1.2 | 2026-12-16**
> **خلاصهٔ فارسی برای مالک:** قواعد کار ایجنت کدنویسی. به انگلیسی نوشته شده چون ایجنت‌ها با دستور انگلیسی دقیق‌تر عمل می‌کنند؛ متن‌های رابط بازی فارسی‌اند. نسبت به نسخهٔ ۱٫۰: مدیر بسته `npm` و ساختار `apps/web` پذیرفته شد، قاعدهٔ شاخه و PR اضافه شد، و تصمیم‌های مرز و نام (`docs/content-policy.md`) وارد شد. «برای کار روی چه چیزی»: پلن. «چگونه کار کنیم»: همین فایل.

---

## 1. Project in one paragraph

Geo Challenge is a Persian-language (RTL) geography learning game for all ages, with three tiers (junior, middle, senior). It combines a stage-based "journey" campaign, map practice, a daily puzzle, a detective mode, spaced-repetition review, and challenge links. It has XP, stars, coins (cosmetic only), streaks, collectible country cards, and achievements. It is deployed on Vercel. **Phase 1 has no database**: progress lives on the device, but all data access goes through ports so a database can be added later without touching game logic. A teacher portal comes later; the student login is built first and the teacher login is a "coming soon" placeholder.

## 2. Required reading (in this order, when the files exist)

1. This file.
2. `docs/geo-challenge-plan.md` — read the preface and Appendix A (rule register) first.
3. `docs/PROGRESS.md` — current state, decisions, open questions.
4. `docs/content-policy.md` — **binding** for any map, name, or country-list work.
5. `docs/decisions/` — ADRs.

If a file is missing, say so in your report and follow the condensed rules in this file.

## 3. Authority and conflicts

Order of authority: **locked rules (L-xx) > plan > `docs/content-policy.md` for content/map matters > this file > PROGRESS.md.**

- If a task asks you to break a locked rule: **stop and report**. Do not proceed.
- If a task conflicts with a guarded decision (G-xx): proceed only if the task explicitly says so; otherwise stop and report with a proposed change.
- **Never deviate silently.** If you must deviate, say so in your report and propose the change. Do not edit the plan or `docs/content-policy.md` yourself unless the task tells you to.
- When something is unclear, prefer one precise question. If you cannot ask, state the assumption explicitly and choose the most reversible option.

## 4. Non-negotiables (locked rules, short form)

1. **No personal data from students.** No real names, emails, locations. No free-text chat. No third-party trackers or analytics scripts.
2. **No unsourced geographic facts.** Every fact needs `sourceUrl` and `verifiedAt`. Your own knowledge is not a source. Never "fix" data by guessing; surface problems in the report.
3. **Disputed borders, territories, and sensitive names are the owner's decision.** Current decisions (see `docs/content-policy.md`):
   - Disputed/non-listed regions are **not displayed** on the map and not used in quizzes.
   - The Persian name **«خلیج فارس»** stays. No dataset may override it.
   - Geometries are never matched to countries by name guessing. Unmatched or ambiguous items are excluded and reported.
   - Anything the policy does not cover: stop and ask.
4. **Respect the layers.** The domain layer (pure TypeScript) has zero imports from React, Next.js, browser APIs, or infrastructure. All persistence and content access go through port interfaces. Wire implementations only at a composition root.
5. **Persian RTL UI.** User-facing strings live in the messages file, never inline in JSX. Use only CSS logical properties (`ms-`, `me-`, `ps-`, `pe-`, `start`, `end`); no `left/right` layout utilities.
6. **No lives, no harsh punishment, no real-money features.** Coins are cosmetic only.
7. **No destructive actions on user data** (deleting, schema changes without migration) without explicit owner approval.
8. **Security basics.** Session cookie `HttpOnly`, `Secure`, `SameSite=Lax`. PINs are hashed. No secrets in the repo.

## 5. Repository layout (as it actually is)

- The repo contains **legacy code at the root** (the original game) and the **new app in `apps/web`**. Do not modify legacy files or legacy data unless a task explicitly says so.
- New code lives under `apps/web`. Mirror the plan's layering inside `apps/web/src` where possible:

```
apps/web/src/
  domain/           pure TS: entities, engine, ports (interfaces)
  application/      use cases; depends only on domain
  infrastructure/   storage-local (Dexie), storage-db (later), content-static, auth
  features/         UI features: journey, practice, daily, detective, profile, shop
  ui/               shared components and design system
  app/              Next.js routes (or apps/web/app if that is how the app is set up)
content/ (or the existing content location)   typed content data with sources
docs/                                          plan, PROGRESS, content-policy, decisions/
```

- If the existing structure differs from this, **follow what exists** and report the mapping in your Task report. Do not restructure without being asked.
- Dependencies: `domain` ← `application` ← (`features`, `app`); `infrastructure` implements ports and is wired at the composition root only. Do not import `infrastructure` from `features` or `domain`.
- Game logic must be pure and deterministic: seeded randomness, no `Date.now()` / `Math.random()` inside the engine (inject clock and RNG).
- IDs are UUID/ULID, never auto-increment. Persisted records carry `updatedAt` and `schemaVersion`.
- Every port implementation must pass the shared contract tests.

## 6. Tech stack (guarded, see plan §7.1)

Next.js (App Router), TypeScript (`strict`, `noUncheckedIndexedAccess`), React, Tailwind CSS, Radix/shadcn UI, d3-geo + topojson-client + d3-zoom, Zustand, Zod, Dexie (IndexedDB), Drizzle + Postgres (later), Vazirmatn font, Vitest, Testing Library, Playwright, axe, Serwist (PWA), Vercel.

- **Package manager: `npm`** (owner decision 2026-12-16). Do not migrate to pnpm/yarn without an ADR and owner approval.
- **Do not assume library versions from memory.** Check the latest stable version from the official source when adding a dependency, and record the exact version.
- A new or large dependency needs a short ADR in `docs/decisions/` (template: plan Appendix T / «پیوست ت»). Prefer the platform and existing dependencies.
- Changing a guarded technology choice needs a documented reason and an explicit flag in your report.

## 7. Commands

Scripts live in `apps/web/package.json` (and the root `package.json` for legacy tests). **Read them first; do not assume names.** Expected scripts (report if missing or named differently):

```
cd apps/web
npm ci                  # install exactly from lockfile
npm run dev             # dev server
npm run lint
npm run format:check    # or the repo's formatting check
npm run typecheck
npm run test            # unit + contract tests
npm run test:e2e        # Playwright (browsers must be installed: npx playwright install --with-deps chromium)
npm run build
```

Content/map/importer scripts: list the real names in your first report that touches them, and record them in `docs/PROGRESS.md` via suggestion.

## 8. Git and pull-request workflow

- **The platform assigns the working branch name; do not ask for or invent a different one.**
- Make small, focused commits with imperative English messages (`feat:`, `fix:`, `docs:`, `test:`, `chore:`).
- Open a PR against `main` with: purpose, what changed, how verified, what could not be verified, and links to relevant docs.
- **Never merge a PR yourself.** The owner merges after review.
- Do not claim CI passed unless you saw it pass. Report the actual status.
- At the end of each task, update docs/PROGRESS.md in the same PR (status, checklist, last report, events, decisions the owner gave). Use `[x]` only for work already merged into main with green CI; otherwise `[~]` and the PR number. Never change decisions or answers to open questions on your own.

## 9. Coding conventions

- TypeScript: no `any`; no non-null `!` without a comment explaining why. Validate all external input (content files, storage reads, URL params, API bodies) with Zod.
- Small pure functions, explicit types. Code identifiers in English; user-facing text is Persian via the messages file.
- Server components by default; `"use client"` only when needed. Lazy-load the map and game-engine bundles.
- Accessibility: keyboard operable, visible focus, Persian `aria-label`s, respect `prefers-reduced-motion`, color-blind-safe palettes, large touch targets.
- Persian text handling: one shared normalization function (ی/ي, ک/ك, ZWNJ, Persian/Arabic/Latin digits, diacritics). No duplicates.
- Dates shown with the Persian calendar via `Intl`; streak days use the user's local day.
- Performance budget: initial JS for the login page ≈ under 150 KB compressed; map and engine lazy-loaded.

## 10. Content and map rules

- Content is typed data validated by Zod. Required per fact: `text`, `sourceUrl`, `verifiedAt`. IDs unique; referenced IDs must exist; neighbor relations must be reciprocal — **report violations, do not silently repair them.**
- **Map joins use ISO numeric identifiers only.** A geometry without an identifier, or not in the approved inclusion list (`docs/content-policy.md`), is **not rendered and not used in quizzes**. List such geometries in your report; never match by name.
- Country counts shown to users must match the approved inclusion list, not the raw map data.
- Images: only from sources with a recorded license and author (e.g., Wikimedia Commons). No Google Street View.
- Flags: an optimized open-source set; run SVGO; no oversized SVGs.
- Never commit build output.

## 11. Testing and Definition of Done

A task is **done** only when all are true:

- [ ] Meets the acceptance criteria written in the task.
- [ ] Lint, typecheck, tests, and (when relevant) build pass; CI status reported accurately.
- [ ] New logic has unit tests; ports have contract tests; user-visible flows have an E2E test when practical.
- [ ] Accessibility checked (axe or manual) for UI changes.
- [ ] No new `any`, no inline Persian strings in JSX, no `left/right` layout utilities.
- [ ] Docs updated if behavior or structure changed.
- [ ] Task report written (section 12).

If a check could not be run, say exactly which one and why. Never mark a task done on unrun or failing checks.

## 12. Task report (required at the end of every task)

The owner pastes this into the planning assistant to decide the next step. Keep it factual and compact.

```
## Task report
- Task: <title / id>
- Status: done | partially done | blocked
- What I changed: <bullets, with main file paths>
- How I verified: <commands run and results; what I could NOT verify>
- Deviations from plan/AGENTS.md: none | <list, with reason>
- Assumptions I made: <list>
- Unverified data or unsourced claims: none | <list>
- New dependencies: none | <name, version, why, ADR link>
- Open questions for the owner: <list, max 3>
- Suggested update for PROGRESS.md: <checkbox changes, new decisions, new blockers>
- Suggested plan changes (if any): <short; reference rule IDs like G-01>
```

## 13. What you must not do

- Do not rewrite or reformat files unrelated to the task.
- Do not add analytics, ads, trackers, or third-party scripts.
- Do not hardcode secrets or API keys.
- Do not invent geographic data, sources, license info, or test results.
- Do not decide disputed borders, territories, or sensitive names.
- Do not merge PRs, force-push over others' work, or delete branches.
- Do not expand scope. List worthwhile improvements in the report under "Suggested plan changes".

## 14. Flexibility note

The plan is a living document. You may propose changes, but proposals go through the owner via your Task report. The task text is the source of truth for scope, this file for how to work, and the plan for why.

---

### Change log
- **1.2 (2026-12-16):** Added the requirement to update `docs/PROGRESS.md` in each task PR and clarified checklist completion status.
- **1.1 (2026-12-16):** `npm` + `apps/web` adopted; repo layout section added; git/PR workflow added (platform-assigned branch, no self-merge); content-policy decisions (disputed regions not displayed; «خلیج فارس» kept) integrated; commands made repo-driven.
- **1.0 (2026-12-15):** initial version.
