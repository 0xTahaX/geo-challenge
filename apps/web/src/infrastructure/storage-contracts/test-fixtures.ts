import {
  createGameContext,
  createSeededRng,
  currentQuestion,
  finish,
  startSession,
  submitAnswer,
  type GameEntity,
  type ItemState,
  type LevelResult,
} from "@/domain/game";
import type { LevelResultInput } from "@/domain/storage/records";

/** Deliberately fictional item key; tests do not embed geographic facts. */
export function makeSyntheticItemState(updatedAt: number, box = 1): ItemState {
  return {
    key: { entityId: "fictional-entity-001", skill: "identify" },
    box,
    dueAt: updatedAt,
    correctStreak: box,
    lapses: 0,
    lastSeenAt: updatedAt,
    updatedAt,
    schemaVersion: 1,
  };
}

export function makeEngineSyntheticResult(now: number): LevelResult {
  const entities: GameEntity[] = Array.from({ length: 8 }, (_, index) => ({
    id: `fictional-entity-${String(index + 1).padStart(3, "0")}`,
    names: { fa: `کشور آزمایشی ${index + 1}`, aliasesFa: [] },
    region: "ناحیهٔ ساختگی",
    difficulty: 1,
  }));
  const context = createGameContext(createSeededRng(90210), { now: () => now });
  let state = startSession({ entities, tier: "junior", count: 6 }, context);
  let question = currentQuestion(state);
  while (question) {
    state = submitAnswer(state, question.expectedAnswer, context);
    question = currentQuestion(state);
  }
  return finish(state, context);
}

export function makeSyntheticLevelResult(
  levelId: string,
  stars: number,
  accuracy: number,
): LevelResultInput {
  return {
    levelId,
    stars,
    xp: 10 + stars,
    accuracy,
    hintsUsed: 0,
    mistakes: Math.round((1 - accuracy) * 4),
    completedAt: new Date(Date.UTC(2026, 11, 16, 12)).toISOString(),
  };
}
