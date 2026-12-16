# First playable level loop (GC-P2-004)

This slice connects the existing profile/session routes, pure game engine, profile/progress ports and local stores. All student-facing copy is Persian RTL. The content boundary is a Zod-validated `GameContentSource`; its contract and entity/region/level schemas live in `apps/web/src/domain/ports/game-content-source.ts`. Fixture storage and the content-mode composition root are under `src/infrastructure/content-static/` and `src/app/game-content-provider.tsx` respectively.

## Content modes and safeguards

- `NEXT_PUBLIC_CONTENT_MODE=fixture|verified` is parsed at startup. With no value, development/tests select `fixture` and production selects `verified`. Any other value fails validation rather than silently choosing a source.
- The current verified source intentionally contains no playable levels. The home and play routes display «به‌زودی» and never render fixture records in this mode.
- Fixture data consists only of synthetic entities, fictional regions, levels and story facts. The test suite checks the shape/counts and verifies that verified resolution is empty. Do not add geographic facts or examples before the content approval task is complete.
- In fixture mode every play screen permanently shows «نسخهٔ آزمایشی: محتوای ساختگی». This is distinct from the home level list.
- `fixture` is an optional **Vercel Preview-only owner setting** for trying the loop. Do not enable it for Production; Production defaults to `verified`. The owner may leave the setting unset in Preview and receive the verified empty state.

The current synthetic pack contains twelve entities, three fictional regions and two six-challenge levels. Each entity has a story-only fun fact. These names, regions and facts are fabricated for product testing and make no claim about the real world.

## Session composition and play

`/home` is protected and reads the active student session, profile, wallet and level results through the existing stores. It shows each level's best stars and a start link. `/play/[levelId]` is also protected by `proxy.ts` and checks the session/profile before constructing a session.

The play composition passes the profile tier and relevant persisted item states to `startSession`. It injects a fresh Web Crypto 32-bit seed and a clock at the UI/composition boundary; the engine remains pure. Tier/mastery question selection comes from the engine policy. Junior presentation changes only target spacing and uses the engine's three-choice mode; middle/senior continue to use the engine's choice/typed/map-locate mode selection. Because this level set has no map interaction, a map-locate question is presented as a four-choice question using the engine's entity identifier answer. The original engine state is unchanged, so answer evaluation remains the engine's responsibility.

The loop supports typed and choice submission, engine hints, first-answer feedback with the expected answer and a fictional story fact, retry questions, star/XP result display, and best-result summaries. Leaving an active level opens an in-page confirmation; confirming leaves without writing a session or progress. No unfinished-session save exists.

On finish, `completeLevel` sends the engine result through `ProgressStore.commitLevelCompletion`, whose adapter applies item-state changes, best result/attempt count and wallet deltas as one transaction. The UI offers a retry action if that call fails; it does not mark a failed commit as saved. XP follows the engine result; first-completion coins follow the existing storage use case and adapter contract. Reloading reads persisted results and wallet from the store.

## Accessibility and tests

The UI uses semantic forms, fieldsets/legends, visible keyboard focus, an alert dialog for leaving, live feedback/status text, large junior controls and reduced-motion styles already provided by the app. Playwright/axe coverage audits home, play, feedback/results and verifies a keyboard-operated profile-to-level answer path. Unit tests cover mode resolution, validated content counts, level/result mapping, best-star aggregation and map-locate fallback presentation.

Run in `apps/web`:

```sh
npm run lint
npm run typecheck
npm run test
npm run test:e2e
NEXT_PUBLIC_CONTENT_MODE=verified npx playwright test e2e/playable-loop.spec.ts --grep "verified mode"
npm run build
```

The GitHub workflow runs the standard fixture-mode Playwright suite and a second verified-mode check. E2E depends on the CI-installed Chromium browser.
