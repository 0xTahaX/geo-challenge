import type { GameQuestion, Choice } from "@/domain/game";
import type {
  GameContent,
  GameLevel,
  PlayableEntity,
} from "@/domain/ports/game-content-source";
import type { LevelResult as StoredLevelResult } from "@/domain/storage/records";

export function selectLevels(
  content: GameContent,
  results: readonly StoredLevelResult[],
) {
  return content.levels.map((level) => ({
    ...level,
    regionNameFa:
      content.regions.find((region) => region.id === level.regionId)?.nameFa ??
      "",
    bestStars: results
      .filter((result) => result.levelId === level.id)
      .reduce((best, result) => Math.max(best, result.stars), 0),
    attempts:
      results.find((result) => result.levelId === level.id)?.attempts ?? 0,
  }));
}

export function entitiesForLevel(
  content: GameContent,
  level: GameLevel,
): PlayableEntity[] {
  const byId = new Map(content.entities.map((entity) => [entity.id, entity]));
  return level.entityIds.flatMap((id) => {
    const entity = byId.get(id);
    return entity ? [entity] : [];
  });
}

export function presentQuestion(
  question: GameQuestion,
  entities: readonly PlayableEntity[],
) {
  if (
    question.mode !== "map-locate" &&
    question.mode !== "unlabeled-map-locate"
  ) {
    return { mode: question.mode, choices: question.choices };
  }
  const correct = entities.find((entity) => entity.id === question.entityId);
  const choices: Choice[] = [
    ...(correct ? [correct] : []),
    ...entities.filter((entity) => entity.id !== question.entityId).slice(0, 3),
  ].map((entity) => ({ value: entity.id, label: entity.names.fa }));
  return { mode: "multiple-choice" as const, choices };
}

export function entityForQuestion(
  question: GameQuestion,
  entities: readonly PlayableEntity[],
) {
  return entities.find(({ id }) => id === question.entityId) ?? null;
}

export function resultSummary(result: {
  stars: number;
  xp: number;
  accuracy: number;
  hintsUsed: number;
}) {
  return { ...result, accuracyPercent: Math.round(result.accuracy * 100) };
}
