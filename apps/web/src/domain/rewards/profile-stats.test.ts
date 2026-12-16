import { describe, expect, it, vi } from "vitest";
import {
  advanceStreak,
  createDefaultProfileStats,
  localDayAt,
} from "./profile-stats";
import { titleFor, progressToNextTitle } from "./titles";
import { ACHIEVEMENTS, evaluateAchievements } from "./achievements";

const stats = (patch: Record<string, unknown> = {}) => ({
  ...createDefaultProfileStats("p-fiction", "2026-12-15T12:00:00.000Z"),
  ...patch,
});
describe("rewards domain", () => {
  it("defines exactly nine stable, unique achievement identifiers", () => {
    expect(ACHIEVEMENTS).toHaveLength(9);
    expect(new Set(ACHIEVEMENTS.map(({ id }) => id)).size).toBe(9);
    expect(
      ACHIEVEMENTS.filter(({ secret }) => secret).map(({ id }) => id),
    ).toEqual(["night-owl"]);
  });
  it.each([
    ["same day", 2, 4, "2026-12-15", "2026-12-15", 2],
    ["yesterday", 2, 4, "2026-12-14", "2026-12-15", 3],
    ["gap", 8, 8, "2026-12-13", "2026-12-15", 1],
    ["no history", 0, 0, null, "2026-12-15", 1],
    ["month boundary", 2, 2, "2026-01-31", "2026-02-01", 3],
    ["year boundary", 2, 2, "2025-12-31", "2026-01-01", 3],
  ])("advances streak: %s", (_label, current, best, last, today, expected) => {
    expect(
      advanceStreak(
        current as number,
        best as number,
        last as string | null,
        today as string,
      ).streakCurrent,
    ).toBe(expected);
  });
  it("uses device-local day boundaries, including DST changes", () => {
    vi.stubEnv("TZ", "Europe/Berlin");
    try {
      expect(localDayAt(new Date("2026-03-29T00:30:00Z").getTime())).toBe(
        "2026-03-29",
      );
      expect(localDayAt(new Date("2026-03-29T22:30:00Z").getTime())).toBe(
        "2026-03-30",
      );
    } finally {
      vi.unstubAllEnvs();
    }
  });
  it.each([
    [0, "تازه‌وارد"],
    [100, "کاوشگر"],
    [300, "ناخدا"],
    [700, "نقشه‌خوان"],
    [1500, "جهان‌گرد"],
  ])("maps XP boundary %i", (xp, expected) =>
    expect(titleFor(xp)).toBe(expected),
  );
  it("computes next title progress", () =>
    expect(progressToNextTitle(150).progress).toBe(0.25));
  it.each([
    [
      "first-level",
      { completedLevels: 0 },
      { completedLevels: 1 },
      {},
      "2026-12-15T12:00:00.000Z",
      { before: { completedLevels: 1 } },
    ],
    [
      "streak-3",
      {},
      { streakCurrent: 3, streakBest: 3 },
      {},
      "2026-12-15T12:00:00.000Z",
      { after: { streakCurrent: 2, streakBest: 2 } },
    ],
    [
      "streak-7",
      {},
      { streakCurrent: 7, streakBest: 7 },
      {},
      "2026-12-15T12:00:00.000Z",
      { after: { streakCurrent: 6, streakBest: 6 } },
    ],
    [
      "streak-30",
      {},
      { streakCurrent: 30, streakBest: 30 },
      {},
      "2026-12-15T12:00:00.000Z",
      { after: { streakCurrent: 29, streakBest: 29 } },
    ],
    [
      "flawless",
      {},
      {},
      { stars: 3, mistakes: 0, hintsUsed: 0 },
      "2026-12-15T12:00:00.000Z",
      { result: { stars: 2, mistakes: 0, hintsUsed: 0 } },
    ],
    [
      "sharpshooter",
      {},
      { bestCorrectRun: 10 },
      {},
      "2026-12-15T12:00:00.000Z",
      { after: { bestCorrectRun: 9 } },
    ],
    [
      "no-hints-5",
      {},
      { noHintLevels: 5 },
      {},
      "2026-12-15T12:00:00.000Z",
      { after: { noHintLevels: 4 } },
    ],
    [
      "iron-memory",
      {},
      { successfulDueReviews: 100 },
      {},
      "2026-12-15T12:00:00.000Z",
      { after: { successfulDueReviews: 99 } },
    ],
    [
      "night-owl",
      {},
      {},
      {},
      "2026-12-15T21:00:00.000Z",
      { finishedAt: "2026-12-15T20:59:00.000Z" },
    ],
  ])(
    "achievement %s unlocks at boundary and not below",
    (id, beforePatch, afterPatch, resultPatch, finishedAt, below) => {
      const before = stats({ completedLevels: 1, ...(beforePatch as object) });
      const after = stats({ completedLevels: 1, ...(afterPatch as object) });
      const levelResult = {
        stars: 0,
        mistakes: 1,
        hintsUsed: 1,
        ...(resultPatch as object),
      };
      const finish = finishedAt as string;
      expect(
        evaluateAchievements({
          before,
          after,
          levelResult,
          finishedAt: finish,
          alreadyUnlocked: [],
        }),
      ).toContain(id);
      const weaker = below as {
        before?: object;
        after?: object;
        result?: object;
        finishedAt?: string;
      };
      expect(
        evaluateAchievements({
          before: stats({ completedLevels: 1, ...weaker.before }),
          after: stats({ completedLevels: 1, ...weaker.after }),
          levelResult: { ...levelResult, ...weaker.result },
          finishedAt: weaker.finishedAt ?? finish,
          alreadyUnlocked: [],
        }),
      ).not.toContain(id);
    },
  );

  it("evaluates boundaries and excludes already unlocked rewards", () => {
    const before = stats({ completedLevels: 0 });
    const after = stats({
      completedLevels: 1,
      streakCurrent: 30,
      bestCorrectRun: 10,
      noHintLevels: 5,
      successfulDueReviews: 100,
    });
    expect(
      evaluateAchievements({
        before,
        after,
        levelResult: { stars: 3, mistakes: 0, hintsUsed: 0 },
        finishedAt: "2026-12-15T21:00:00.000Z",
        alreadyUnlocked: [],
      }),
    ).toHaveLength(9);
    expect(
      evaluateAchievements({
        before,
        after,
        levelResult: { stars: 3, mistakes: 0, hintsUsed: 0 },
        finishedAt: "2026-12-15T20:59:59.000Z",
        alreadyUnlocked: ["first-level"],
      }),
    ).not.toContain("night-owl");
  });
});
