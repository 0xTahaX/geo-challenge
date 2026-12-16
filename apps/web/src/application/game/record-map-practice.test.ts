import { describe, expect, it, vi } from "vitest";
import {
  answerMapPractice,
  continueMapPractice,
  currentMapPracticeTarget,
  startMapPractice,
  createSeededRng,
  type ItemState,
  type MapPracticeSession,
} from "@/domain/game";
import { recordMapPracticeProgress } from "./record-map-practice";

function completedSession(): MapPracticeSession {
  const items = [
    { id: "fixture-entity-1", label: "یک" },
    { id: "fixture-entity-2", label: "دو" },
  ];
  let session = startMapPractice(items, createSeededRng(21), 2);
  const secondTarget = session.targetIds[1];
  if (!secondTarget) throw new Error("Expected a second target.");
  while (session.status !== "complete") {
    const target = currentMapPracticeTarget(session);
    if (!target) throw new Error("Expected a current target.");
    const selected =
      target === secondTarget
        ? items.find(({ id }) => id !== target)?.id
        : target;
    if (!selected) throw new Error("Expected a practice board item.");
    session = answerMapPractice(session, selected);
    session = continueMapPractice(session);
  }
  return session;
}

describe("record map practice progress", () => {
  it("saves each answered fictional location as a locate review", async () => {
    let saved: readonly ItemState[] = [];
    const saveItemStates = vi.fn(
      async (_profileId: string, states: readonly ItemState[]) => {
        saved = states;
      },
    );
    const states = await recordMapPracticeProgress(
      "profile-a",
      completedSession(),
      {
        progressStore: {
          getItemStates: async () => [],
          saveItemStates,
        },
        clock: { now: () => 1_700_000_000_000 },
      },
    );
    expect(saveItemStates).toHaveBeenCalledOnce();
    expect(saved).toHaveLength(2);
    expect(states).toHaveLength(2);
    expect(states.every(({ key }) => key.skill === "locate")).toBe(true);
    expect(states.map(({ lapses }) => lapses).sort()).toEqual([0, 1]);
    expect(states.every(({ box }) => box === 1)).toBe(true);
  });

  it("does not write an incomplete practice round", async () => {
    const saveItemStates = vi.fn(async () => undefined);
    const items = [
      { id: "fixture-entity-1", label: "یک" },
      { id: "fixture-entity-2", label: "دو" },
    ];
    const session = startMapPractice(items, createSeededRng(1), 2);
    await expect(
      recordMapPracticeProgress("profile-a", session, {
        progressStore: {
          getItemStates: async () => [],
          saveItemStates,
        },
        clock: { now: () => 1_700_000_000_000 },
      }),
    ).rejects.toThrow("Only completed map practice rounds can be saved.");
    expect(saveItemStates).not.toHaveBeenCalled();
  });
});
