import { z } from "zod";
import type { Clock } from "@/domain/ports";
import type { ProgressStore } from "@/domain/ports/progress-store";
import { levelResultSchema, type LevelResult } from "@/domain/game/session";
import { levelMetricsSchema } from "@/domain/storage/records";
import { STORAGE_USE_CASE_CONFIG } from "./config";

const inputSchema = z.strictObject({
  profileId: z.string().min(1).max(128),
  levelId: z.string().min(1).max(128),
  result: levelResultSchema,
});

export interface CompleteLevelDependencies {
  progressStore: ProgressStore;
  clock: Clock;
}

export async function completeLevel(
  input: { profileId: string; levelId: string; result: LevelResult },
  dependencies: CompleteLevelDependencies,
) {
  const parsed = inputSchema.parse(input);
  const metrics = levelMetricsSchema.parse({
    stars: parsed.result.stars,
    xp: parsed.result.xp,
    accuracy: parsed.result.accuracy,
    hintsUsed: parsed.result.hintsUsed,
    mistakes: parsed.result.mistakes,
  });
  const previous = await dependencies.progressStore.getLevelResult(
    parsed.profileId,
    parsed.levelId,
  );
  const completedAt = new Date(dependencies.clock.now()).toISOString();
  const committed = await dependencies.progressStore.commitLevelCompletion(
    parsed.profileId,
    {
      levelResult: { levelId: parsed.levelId, ...metrics, completedAt },
      itemStates: parsed.result.itemStateUpdates,
      walletDelta: {
        xp: parsed.result.xp,
        coins: previous
          ? 0
          : parsed.result.stars * STORAGE_USE_CASE_CONFIG.coinsPerStar,
      },
    },
  );
  return committed;
}
