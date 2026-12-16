import { describe, expect, it } from "vitest";
import {
  answerMapPractice,
  continueMapPractice,
  currentMapPracticeTarget,
  mapPracticeSessionSchema,
  startMapPractice,
} from "./map-practice";
import { createSeededRng } from "./rng";

const items = [
  { id: "fixture-entity-1", label: "سرزمین خیالی یک" },
  { id: "fixture-entity-2", label: "سرزمین خیالی دو" },
  { id: "fixture-entity-3", label: "سرزمین خیالی سه" },
  { id: "fixture-entity-4", label: "سرزمین خیالی چهار" },
  { id: "fixture-entity-5", label: "سرزمین خیالی پنج" },
  { id: "fixture-entity-6", label: "سرزمین خیالی شش" },
  { id: "fixture-entity-7", label: "سرزمین خیالی هفت" },
];

describe("fictional map practice", () => {
  it("creates a deterministic round of unique targets from the injected RNG", () => {
    const first = startMapPractice(items, createSeededRng(42), 6);
    const second = startMapPractice(items, createSeededRng(42), 6);
    expect(first).toEqual(second);
    expect(first.targetIds).toHaveLength(6);
    expect(new Set(first.targetIds).size).toBe(6);
    expect(first.itemIds).toEqual(items.map(({ id }) => id));
    expect(currentMapPracticeTarget(first)).toBe(first.targetIds[0]);
  });

  it("records correct and incorrect answers and only advances after feedback", () => {
    const first = startMapPractice(items, createSeededRng(7), 2);
    const target = currentMapPracticeTarget(first);
    if (!target) throw new Error("Expected a current target.");
    const incorrect = items.find(({ id }) => id !== target)?.id;
    if (!incorrect) throw new Error("Expected a different map item.");
    const answeredWrong = answerMapPractice(first, incorrect);
    expect(answeredWrong.status).toBe("feedback");
    expect(answeredWrong.answers[0]?.correct).toBe(false);
    expect(answeredWrong.correctCount).toBe(0);
    expect(() => answerMapPractice(answeredWrong, incorrect)).toThrow();

    const next = continueMapPractice(answeredWrong);
    const nextTarget = currentMapPracticeTarget(next);
    expect(next.status).toBe("answering");
    if (!nextTarget) throw new Error("Expected a next target.");
    const answeredCorrect = answerMapPractice(next, nextTarget);
    expect(answeredCorrect.correctCount).toBe(1);
    expect(continueMapPractice(answeredCorrect)).toMatchObject({
      status: "complete",
      currentIndex: 2,
      correctCount: 1,
      answers: [{ correct: false }, { correct: true }],
    });
  });

  it("rejects duplicate items, invalid round lengths, and tampered answers", () => {
    const firstItem = items[0];
    if (!firstItem) throw new Error("Expected a fixture item.");
    expect(() =>
      startMapPractice([firstItem, firstItem], createSeededRng(1), 1),
    ).toThrow("Map practice item IDs must be unique.");
    expect(() => startMapPractice(items, createSeededRng(1), 8)).toThrow(
      "Question count cannot exceed the map item count.",
    );
    const valid = startMapPractice(items, createSeededRng(1), 2);
    expect(
      mapPracticeSessionSchema.safeParse({
        ...valid,
        answers: [
          {
            targetId: valid.targetIds[0],
            selectedId: "not-on-board",
            correct: true,
          },
        ],
        status: "feedback",
      }).success,
    ).toBe(false);
  });
});
