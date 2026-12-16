import { describe, expect, it } from "vitest";
import { GAME_CONFIG } from "./config";
import {
  calculateStars,
  currentQuestion,
  finish,
  startSession,
  submitAnswer,
  transitionSession,
  useHint,
  xpForAnswer,
} from "./session";
import { createGameContext, createSeededRng } from "./rng";
import { syntheticEntities } from "./test-fixtures";

const NOW = 50_000_000;
const entities = syntheticEntities();

function context(seed: number) {
  return createGameContext(createSeededRng(seed), { now: () => NOW });
}

function finishPerfectRun(seed: number) {
  let state = startSession({ entities, tier: "junior" }, context(seed));
  while (currentQuestion(state)) {
    const question = currentQuestion(state);
    if (!question) break;
    state = submitAnswer(state, question.expectedAnswer, context(seed));
  }
  return finish(state, context(seed));
}

describe("level session state machine", () => {
  it("produces identical questions and results from the same seeded inputs", () => {
    expect(finishPerfectRun(287)).toEqual(finishPerfectRun(287));
  });

  it("requeues a first-try mistake once, caps hints at two per question, and returns a result", () => {
    let state = startSession({ entities, tier: "junior" }, context(93));
    const first = currentQuestion(state);
    expect(first).not.toBeNull();
    if (!first) return;

    state = useHint(state, context(93));
    state = useHint(state, context(93));
    const afterTwoHints = state;
    state = useHint(state, context(93));
    expect(state).toEqual(afterTwoHints);
    expect(state.totalHintsUsed).toBe(2);
    expect(state.hints.removedChoiceValues).toHaveLength(2);
    state = submitAnswer(state, first.expectedAnswer, context(93));

    const second = currentQuestion(state);
    expect(second).not.toBeNull();
    if (!second) return;
    const wrongChoice = second.choices.find(
      ({ value }) => value !== second.expectedAnswer,
    );
    expect(wrongChoice).toBeDefined();
    if (!wrongChoice) return;
    state = submitAnswer(state, wrongChoice.value, context(93));

    while (state.cursor < state.initialQuestions.length) {
      const question = currentQuestion(state);
      if (!question) break;
      state = submitAnswer(state, question.expectedAnswer, context(93));
    }
    const retry = currentQuestion(state);
    expect(retry?.key).toEqual(second.key);
    expect(retry?.retry).toBe(true);
    state = submitAnswer(state, retry?.expectedAnswer ?? "", context(93));
    expect(state.status).toBe("ready-to-finish");

    const outcome = finish(state, context(93));
    const finishedState = transitionSession(
      state,
      { type: "finish" },
      context(93),
    );
    expect(finishedState.status).toBe("finished");
    expect(finishedState.result).toEqual(outcome);
    expect(outcome).toEqual({
      stars: 2,
      xp: expect.any(Number),
      accuracy: 5 / 6,
      hintsUsed: 2,
      mistakes: 1,
      answerCount: expect.any(Number),
      correctAnswers: expect.any(Number),
      bestCorrectRun: expect.any(Number),
      correctRunPrefix: expect.any(Number),
      correctRunSuffix: expect.any(Number),
      dueReviewsSucceeded: 0,
      itemStateUpdates: expect.any(Array),
    });
    expect(outcome.itemStateUpdates).toHaveLength(6);
    const missedItem = outcome.itemStateUpdates.find(
      ({ key }) =>
        key.entityId === second.entityId && key.skill === second.skill,
    );
    expect(missedItem?.box).toBe(1);
    expect(missedItem?.lapses).toBe(1);
    expect(outcome.xp).toBeGreaterThan(GAME_CONFIG.xp.repetition);
  });

  it("dispatches validated actions through the pure session reducer", () => {
    const state = startSession({ entities, tier: "junior" }, context(6));
    const hinted = transitionSession(state, { type: "use-hint" }, context(6));
    expect(hinted.totalHintsUsed).toBe(1);
    const question = currentQuestion(hinted);
    expect(question).not.toBeNull();
    if (!question) return;
    const answered = transitionSession(
      hinted,
      { type: "submit-answer", answer: question.expectedAnswer },
      context(6),
    );
    expect(answered.cursor).toBe(1);
  });

  it("requires every initial and requeued question before finishing", () => {
    const state = startSession({ entities, tier: "junior" }, context(2));
    expect(() => finish(state, context(2))).toThrow(/only after all/);
  });
});

describe("score and XP boundaries", () => {
  it.each([
    [0.49, 0, 0],
    [0.5, 0, 1],
    [0.74, 0, 1],
    [0.75, 0, 2],
    [0.9, 0, 3],
    [0.99, 1, 2],
  ])(
    "awards %i stars at accuracy %i with %i hints",
    (accuracy, hints, stars) => {
      expect(calculateStars(accuracy, hints)).toBe(stars);
    },
  );

  it.each([
    [1, 10],
    [2, 15],
    [3, 20],
  ])(
    "awards configured first-learning XP for difficulty %i",
    (difficulty, xp) => {
      expect(
        xpForAnswer({ correct: true, firstTry: true, isNew: true, difficulty }),
      ).toBe(xp);
    },
  );

  it("awards repetition XP for retries and prior items, and no XP for wrong answers", () => {
    expect(
      xpForAnswer({
        correct: true,
        firstTry: false,
        isNew: true,
        difficulty: 3,
      }),
    ).toBe(2);
    expect(
      xpForAnswer({
        correct: true,
        firstTry: true,
        isNew: false,
        difficulty: 3,
      }),
    ).toBe(2);
    expect(
      xpForAnswer({
        correct: false,
        firstTry: true,
        isNew: true,
        difficulty: 3,
      }),
    ).toBe(0);
  });
});
