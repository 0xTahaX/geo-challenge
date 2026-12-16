# `apps/web` guidance addendum

The repository-root `AGENTS.md` is authoritative; follow its required reading, rules, report format, and PR process. This file adds only app-specific context.

- Keep new application code under `apps/web`; preserve the root legacy app and its data. Within this app, keep domain TypeScript pure and wire infrastructure at the composition root.
- Geography joins use ISO numeric IDs only. Follow the root content policy for inclusion lists, sourcing, verification, and sensitive or disputed geography; never infer missing facts or match by name.
- Keep Persian UI strings in `src/ui/messages.ts` and use CSS logical layout properties. Do not add student personal data, free-text chat, analytics, or third-party trackers.
- Local setup: from `apps/web`, run `npm ci`; use `npm run dev` for the app. Validate with `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm test`, `npx playwright install --with-deps chromium`, `npm run test:e2e`, and `npm run build`. The legacy root tests are `npm test` from the repository root.
- Map/content importer: `npm run data:import:legacy` (from `apps/web`). Review generated data diffs; do not modify imported facts or provenance unless explicitly authorized.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
