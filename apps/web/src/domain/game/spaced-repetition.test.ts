import { describe, expect, it } from "vitest";
import { DAY_IN_MILLISECONDS, GAME_CONFIG } from "./config";
import {
  createInitialItemState,
  dueItems,
  masteryLabel,
  reviewItem,
} from "./spaced-repetition";

const NOW = 12 * DAY_IN_MILLISECONDS;
const key = { entityId: "synthetic-item-1", skill: "identify" as const };

describe("Leitner item transitions", () => {
  it.each([
    [0, 1, 1],
    [1, 2, 3],
    [2, 3, 7],
    [3, 4, 16],
    [4, 5, 35],
    [5, 5, 35],
  ])("moves box %i to %i for an interval of %i days", (box, nextBox, days) => {
    const start = {
      ...createInitialItemState(key, NOW),
      box,
      correctStreak: 2,
      lapses: 1,
    };
    const result = reviewItem(start, true, NOW);
    expect(result.box).toBe(nextBox);
    expect(result.dueAt).toBe(NOW + days * DAY_IN_MILLISECONDS);
    expect(result.correctStreak).toBe(3);
    expect(result.lapses).toBe(1);
  });

  it("resets a wrong answer to box 1, records a lapse, and schedules one day", () => {
    const start = {
      ...createInitialItemState(key, NOW),
      box: 4 as const,
      correctStreak: 5,
    };
    const result = reviewItem(start, false, NOW);
    expect(result.box).toBe(1);
    expect(result.correctStreak).toBe(0);
    expect(result.lapses).toBe(1);
    expect(result.dueAt).toBe(
      NOW + GAME_CONFIG.srs.intervalDays[0] * DAY_IN_MILLISECONDS,
    );
    expect(result.lastSeenAt).toBe(NOW);
    expect(result.updatedAt).toBe(NOW);
  });
});

describe("due items and mastery labels", () => {
  it("returns only due learned items in stable due-date order", () => {
    const older = reviewItem(
      createInitialItemState(
        { ...key, entityId: "fixture-b" },
        NOW - 5 * DAY_IN_MILLISECONDS,
      ),
      true,
      NOW - 5 * DAY_IN_MILLISECONDS,
    );
    const newer = reviewItem(
      createInitialItemState(
        { ...key, entityId: "fixture-a" },
        NOW - 2 * DAY_IN_MILLISECONDS,
      ),
      true,
      NOW - 2 * DAY_IN_MILLISECONDS,
    );
    const notDue = {
      ...newer,
      key: { ...newer.key, entityId: "fixture-future" },
      dueAt: NOW + DAY_IN_MILLISECONDS,
    };
    const newItem = createInitialItemState(
      { ...key, entityId: "fixture-new" },
      NOW - DAY_IN_MILLISECONDS,
    );
    expect(
      dueItems([notDue, newer, newItem, older], NOW).map(
        ({ key: itemKey }) => itemKey.entityId,
      ),
    ).toEqual(["fixture-b", "fixture-a"]);
  });

  it.each([
    [0, "weak"],
    [1, "weak"],
    [2, "learning"],
    [3, "learning"],
    [4, "mastered"],
    [5, "mastered"],
  ])("labels box %i as %s", (box, label) => {
    expect(masteryLabel(box)).toBe(label);
  });
});
