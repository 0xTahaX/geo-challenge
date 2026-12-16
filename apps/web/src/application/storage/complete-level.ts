import { z } from "zod";
import type { Clock } from "@/domain/ports";
import type { ProgressStore } from "@/domain/ports/progress-store";
import { levelResultSchema, type LevelResult } from "@/domain/game/session";
import { levelMetricsSchema } from "@/domain/storage/records";
import { STORAGE_USE_CASE_CONFIG } from "./config";
import {
  evaluateAchievements,
  localDayAt,
  titleFor,
  updateStatsForLevel,
} from "@/domain/rewards";

const inputSchema = z.strictObject({
  profileId: z.string().min(1).max(128),
  levelId: z.string().min(1).max(128),
  result: levelResultSchema,
});

export interface CompleteLevelDependencies {
  progressStore: ProgressStore;
  clock: Clock;
  localDayProvider?: (epochMs: number) => string;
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
  const now = dependencies.clock.now();
  const completedAt = new Date(now).toISOString();
  const beforeStats = await dependencies.progressStore.getStats(
    parsed.profileId,
  );
  const today = (dependencies.localDayProvider ?? localDayAt)(now);
  const afterStats = updateStatsForLevel(beforeStats, {
    updatedAt: completedAt,
    today,
    hintsUsed: parsed.result.hintsUsed,
    answerCount: parsed.result.answerCount,
    correctAnswers: parsed.result.correctAnswers,
    bestCorrectRun: parsed.result.bestCorrectRun,
    correctRunPrefix: parsed.result.correctRunPrefix,
    correctRunSuffix: parsed.result.correctRunSuffix,
    dueReviewsSucceeded: parsed.result.dueReviewsSucceeded,
  });
  const unlocked = await dependencies.progressStore.getUnlockedAchievements(
    parsed.profileId,
  );
  const newAchievements = evaluateAchievements({
    before: beforeStats,
    after: afterStats,
    levelResult: metrics,
    finishedAt: completedAt,
    alreadyUnlocked: unlocked.map(({ achievementId }) => achievementId),
  });
  const walletBefore = await dependencies.progressStore.getWallet(
    parsed.profileId,
  );
  const committed = await dependencies.progressStore.commitLevelCompletion(
    parsed.profileId,
    {
      levelResult: { levelId: parsed.levelId, ...metrics, completedAt },
      itemStates: parsed.result.itemStateUpdates,
      stats: afterStats,
      newAchievements,
      walletDelta: {
        xp: parsed.result.xp,
        coins:
          parsed.result.stars * STORAGE_USE_CASE_CONFIG.rewards.coinsPerStar,
      },
      achievementCoins:
        newAchievements.length *
        STORAGE_USE_CASE_CONFIG.rewards.achievementCoinBonus,
    },
  );
  return {
    ...committed,
    newAchievements,
    titleBefore: titleFor(walletBefore.xp),
    titleAfter: titleFor(walletBefore.xp + parsed.result.xp),
    streak: { current: afterStats.streakCurrent, best: afterStats.streakBest },
    xpEarned: parsed.result.xp,
    coinsEarned:
      (previous
        ? 0
        : parsed.result.stars * STORAGE_USE_CASE_CONFIG.rewards.coinsPerStar) +
      newAchievements.length *
        STORAGE_USE_CASE_CONFIG.rewards.achievementCoinBonus,
  };
}
