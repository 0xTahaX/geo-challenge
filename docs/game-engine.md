# Pure game engine (GC-P2-001)

The game engine is a headless TypeScript domain module under `apps/web/src/domain/game/`. It depends on Zod and other pure domain modules only. It has no UI, network, storage, database, or authentication code. Its tests use only fictional fixture entities (`کشور آزمایشی ...`).

## Public API

Import from `@/domain/game`:

- `createSeededRng(seed)` and `shuffle(values, rng)` — reproducible random stream and Fisher–Yates shuffle.
- `Clock`, `createGameContext(rng, clock)` — inject time at the composition boundary; contexts carry a validated `now` timestamp.
- `generateQuestions({ entities, seed, tier, itemStates, now, count? })` — makes six challenges by default; `count` can be 6–8. It selects due and new item keys, and mixes both pools when both are available.
- `answerModeFor(tier, box, skill)` — the tier/mastery policy below.
- `startSession(input, ctx)`, `currentQuestion(state)`, `submitAnswer(state, answer, ctx)`, `useHint(state, ctx)`, and `finish(state, ctx)` — immutable level session transitions. `finish` returns `LevelResult`; `transitionSession(state, action, ctx)` is the state-returning dispatcher and marks the session finished on its `finish` action.
- `createInitialItemState(key, now)`, `reviewItem(state, correct, now)`, `dueItems(states, now)`, and `masteryLabel(box)` — per-item Leitner helpers.
- `normalizePersianAnswer`, `matchesPersianAnswer`, `fuzzyEditThreshold` — shared comparison logic for canonical names, aliases, and option de-duplication.
- `calculateStars` and `xpForAnswer` — configured scoring rules.

`GameEntity` contains `id`, Persian `names.fa` and `aliasesFa`, optional Persian `capital` and aliases, nullable `region`, and difficulty 1–3. Skills are `locate`, `identify`, `capital-to-country`, and `country-to-capital`. Capital skills are generated only when the entity has capital data. Generated `GameQuestion` values contain the expected answer for engine evaluation; a future presentation adapter must not expose that field to a player.

`ItemKey` is `{ entityId, skill }`. Each `ItemState` carries `box` 0–5, `dueAt`, `correctStreak`, `lapses`, nullable `lastSeenAt`, `updatedAt`, and `schemaVersion: 1`.

## Answer modes

The engine uses choice modes for the explicitly specified novice/low-mastery cases. For middle/senior box 0, it uses a four-choice warm-up because the typed/map threshold begins at box 3/1 respectively. At higher mastery, `locate` maps to a map selection mode; other skills map to typed answers.

| Tier   | Mastery box | Mode                                                | Choices |
| ------ | ----------: | --------------------------------------------------- | ------: |
| Junior |         0–5 | Multiple choice                                     |       3 |
| Middle |         0–2 | Multiple choice                                     |       4 |
| Middle |         3–5 | `locate`: map-locate; other skills: typed           |       — |
| Senior |           0 | Multiple choice warm-up                             |       4 |
| Senior |         1–5 | `locate`: unlabeled-map locate; other skills: typed |       — |

No timer or wall-clock policy is part of the engine. For choice questions, distractors are deterministically shuffled, same-region options are preferred, and options with duplicate normalized labels or the correct answer are omitted.

## Persian answer matching

All typed answers use `normalizePersianAnswer` and `matchesPersianAnswer`. Normalization folds Arabic/Persian yeh and kaf, converts Persian and Arabic-Indic digits to Latin digits, treats ZWNJ as whitespace, removes tatweel and diacritics, collapses whitespace, trims, and lowercases Latin characters. Aliases are compared through the same function.

Edit distance is measured in Unicode code points against each normalized accepted answer. The tolerance is `min(3, floor(answer length / 5))`:

| Accepted-answer length | Maximum edits |
| ---------------------: | ------------: |
|                    1–4 |             0 |
|                    5–9 |             1 |
|                  10–14 |             2 |
|                    15+ |             3 |

An empty typed response is invalid. Choice and map answers use exact option/entity identifiers instead of fuzzy matching.

## Spaced repetition and mastery

A correct first-attempt review advances one box, capped at 5, increments the streak, and schedules the interval for the new box. A wrong answer resets to box 1, clears the streak, increments lapses, and schedules one day later. `dueItems` returns learned items with `dueAt <= now`; box 0 is not a due review.

| Resulting box after correct answer | Next interval |
| ---------------------------------: | ------------: |
|                                  1 |         1 day |
|                                  2 |        3 days |
|                                  3 |        7 days |
|                                  4 |       16 days |
|                                  5 |       35 days |

| Box | Mastery label |
| --: | ------------- |
| 0–1 | weak          |
| 2–3 | learning      |
| 4–5 | mastered      |

A first wrong answer is queued once at the end of the level. A wrong retry is not queued again. SRS updates are based on the first answer for each item, so a correct retry does not erase a first-try lapse.

## Stars and XP defaults (F-05)

All tunable scoring values live in `GAME_CONFIG` in `src/domain/game/config.ts`.

- 3 stars: first-try accuracy ≥ 90% and zero hints.
- 2 stars: first-try accuracy ≥ 75%.
- 1 star: first-try accuracy ≥ 50%.
- Otherwise: 0 stars.
- At most two hints are counted per question. A choice hint removes one wrong option; a typed hint reveals a prefix; a map hint returns a region clue when available.
- New-item first-try correct XP by difficulty: 1 → 10, 2 → 15, 3 → 20. Correct repetition or retry: 2 XP. Incorrect answer: 0 XP.

These XP values preserve the legacy `server/game.mjs` rule exactly (new learning 10/15/20, repetition 2, wrong 0). The differences are that the new engine uses the entity's explicit difficulty, tracks new/due state by `(entityId, skill)`, and treats a retry as repetition; the legacy server gets its level from a stored question and decides repetition from prior correct answers in the database.

The legacy `server/mastery.mjs` calculates a recency-weighted topic score from up to 20 stored answers and adjusts a topic level. This engine does not copy that formula: it uses independent per-item, per-skill Leitner boxes and explicit due dates. Legacy missions allowed 4–8 questions; the new level creates 6–8 initial challenges and may append one retry for each initially missed item.

## Determinism and input boundaries

- Seeded `mulberry32` is the only RNG implementation; use the same seed and same inputs/context to reproduce questions and results.
- The engine does not call `Math.random()` or `Date.now()`. The composition root supplies a `Clock`; `createGameContext` captures its validated timestamp and an injected RNG.
- Public data boundaries parse entities, item states, tiers, seeds, timestamps, answers, and generated results with Zod. Duplicate entity IDs and item keys are rejected.
- `eslint.config.mjs` restricts framework, application, infrastructure, UI, Node I/O imports and browser globals in `src/domain/**/*.ts`. The config is included in the normal `npm run lint` CI step.

## Geography mapper and provenance

`apps/web/src/application/game/to-game-entities.ts` maps only records whose ISO numeric identifier is in `allowedIds` (the inclusion list). It also withholds an entity unless its Persian name is approved; unapproved optional capital/region facts are omitted. The current legacy records remain unverified and are not promoted into engine entities. The geography mapper is the only intended adapter between geography records and engine entities; engine tests remain synthetic and include no real geographic facts.

## Tuning

Adjust `GAME_CONFIG` for the level size, hint cap, interval days, star thresholds, and XP. Keep the tables and tests synchronized. The project marks these thresholds as F-05, so they can be tuned without changing the domain API. Changes to skills, stored item-state shape, or layer boundaries require a separate review and tests.
