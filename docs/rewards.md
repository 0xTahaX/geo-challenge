# Rewards, streaks, and passport

GC-P3-001 adds a local, profile-scoped rewards model. Reward rules are pure domain functions; storage adapters persist their results through `ProgressStore`. All example identifiers and fixtures are synthetic. This feature makes no verified-content claim and introduces no geographic facts.

## Profile statistics

`ProfileStats` is keyed by `profileId`, carries schema version `1` and an ISO update timestamp, and stores completed levels, answer totals/correct answers, the best and current correct run, no-hint level runs, successful due reviews, current/best daily streak, and the latest local calendar day. A profile without a stored record receives a default value on read. Malformed records are reported to `onCorruptRecord`, skipped, and defaulted in memory; the read path never writes a repair.

The device-local day is `YYYY-MM-DD` in the browser's current timezone. Completing twice on one local day leaves the streak unchanged; completing the immediately preceding calendar day increments it; a missing or older day starts a streak at one. This uses calendar dates rather than elapsed 24-hour windows. There is no streak shield.

## Traveler titles

The single default threshold object in `domain/rewards/titles.ts` is:

| Title | XP threshold |
| --- | ---: |
| تازه‌وارد | 0 |
| کاوشگر | 100 |
| ناخدا | 300 |
| نقشه‌خوان | 700 |
| جهان‌گرد | 1500 |

`titleFor(xp)` selects the highest reached threshold. `progressToNextTitle(xp)` reports the current and next title and fractional progress; the final title reports complete progress. The thresholds are tuning defaults, not user-verified facts.

## Achievement catalog

The catalog has exactly nine stable IDs: `first-level`, `streak-3`, `streak-7`, `streak-30`, `flawless`, `sharpshooter`, `no-hints-5`, `iron-memory`, and `night-owl`. Conditions are evaluated from prior/updated stats, a level result, the supplied finish time, and prior unlocks; the evaluator is pure and excludes already-unlocked IDs.

- First completion; current streak thresholds of 3, 7, and 30 days.
- A three-star level with zero mistakes and zero hints.
- Best consecutive correct-answer run of at least 10.
- Five level runs completed without hints.
- One hundred successful reviews of items that were due.
- `night-owl` is secret until unlocked and is earned by finishing at or after 21:00 in device-local time.

Persian user-facing achievement text is centralized in `ui/messages.ts`; locked secret tiles show only «؟» and a generic hint.

## Rewards and atomic completion

The `STORAGE_USE_CASE_CONFIG.rewards` object contains both reward knobs: five coins per star on a level's first completion, and ten coins for each newly unlocked achievement. XP follows the existing engine result on every completion. `completeLevel` reads current stats/unlocks/wallet, computes local-day stats and new achievement IDs, and submits those plus the level result, item updates, XP, and both coin components in one `commitLevelCompletion`. Memory and Dexie adapters persist the whole operation atomically.

## Backup and migration

Backup export uses version 2 and includes stats. Import continues to accept version 1 and supplies default stats. PIN material is excluded. Progress merges keep the maximum for counters, select `lastActiveDay` from the record with the latest day and take its `streakCurrent`, and union achievement unlocks. An invalid whole backup is rejected before writes. Dexie schema version 3 adds the stats table; profiles are initialized lazily rather than during migration.

## Accessibility and formatting

The passport is a protected student route. Home and result surfaces expose title/streak/reward information using keyboard-operable controls, logical CSS, Persian number formatting, and original inline SVG only. Unlocked dates use `Intl.DateTimeFormat("fa-IR-u-ca-persian")`. No animation package, sound, timer, analytics, or third-party tracking is used.
