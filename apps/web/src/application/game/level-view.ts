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

export type JourneyLevelAccess = "available" | "completed" | "locked";

export interface JourneyLevelNode {
  id: string;
  titleFa: string;
  descriptionFa: string;
  bestStars: number;
  attempts: number;
  access: JourneyLevelAccess;
}

export interface JourneyRegionNode {
  id: string;
  nameFa: string;
  levels: JourneyLevelNode[];
}

export interface JourneyWorldNode {
  id: string;
  titleFa: string;
  descriptionFa: string;
  regions: JourneyRegionNode[];
}

/**
 * Builds an ordered journey path from content and saved best-star results.
 * The first level is open; each following level opens after its predecessor
 * earns at least one star. Replay access is retained for completed levels.
 */
export function selectJourney(
  content: GameContent,
  results: readonly StoredLevelResult[],
): JourneyWorldNode[] {
  let previousLevelCleared = true;
  const worlds = content.worlds.map((world) => ({
    id: world.id,
    titleFa: world.titleFa,
    descriptionFa: world.descriptionFa,
    regions: content.regions
      .filter((region) => region.worldId === world.id)
      .map((region) => ({
        id: region.id,
        nameFa: region.nameFa,
        levels: content.levels
          .filter((level) => level.regionId === region.id)
          .map((level) => {
            const matchingResults = results.filter(
              (result) => result.levelId === level.id,
            );
            const bestStars = matchingResults.reduce(
              (best, result) => Math.max(best, result.stars),
              0,
            );
            const node: JourneyLevelNode = {
              id: level.id,
              titleFa: level.titleFa,
              descriptionFa: level.descriptionFa,
              bestStars,
              attempts: matchingResults.reduce(
                (total, result) => total + result.attempts,
                0,
              ),
              access: !previousLevelCleared
                ? "locked"
                : bestStars > 0
                  ? "completed"
                  : "available",
            };
            previousLevelCleared = previousLevelCleared && bestStars >= 1;
            return node;
          }),
      }))
      .filter((region) => region.levels.length > 0),
  }));
  return worlds.filter((world) => world.regions.length > 0);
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
