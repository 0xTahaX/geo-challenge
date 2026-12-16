import { z } from "zod";

export const profileStatsSchema = z
  .strictObject({
    profileId: z.string().min(1).max(128),
    schemaVersion: z.literal(1),
    updatedAt: z.iso.datetime(),
    completedLevels: z.number().int().nonnegative(),
    answersTotal: z.number().int().nonnegative(),
    answersCorrect: z.number().int().nonnegative(),
    bestCorrectRun: z.number().int().nonnegative(),
    correctRunCurrent: z.number().int().nonnegative(),
    noHintLevels: z.number().int().nonnegative(),
    successfulDueReviews: z.number().int().nonnegative(),
    streakCurrent: z.number().int().nonnegative(),
    streakBest: z.number().int().nonnegative(),
    lastActiveDay: z.iso.date().nullable(),
  })
  .superRefine((stats, context) => {
    if (stats.answersCorrect > stats.answersTotal)
      context.addIssue({
        code: "custom",
        path: ["answersCorrect"],
        message: "Correct answers cannot exceed total answers.",
      });
    if (stats.streakCurrent > stats.streakBest)
      context.addIssue({
        code: "custom",
        path: ["streakCurrent"],
        message: "Current streak cannot exceed best streak.",
      });
  });
export type ProfileStats = z.infer<typeof profileStatsSchema>;

export function createDefaultProfileStats(
  profileId: string,
  updatedAt: string,
): ProfileStats {
  return profileStatsSchema.parse({
    profileId,
    schemaVersion: 1,
    updatedAt,
    completedLevels: 0,
    answersTotal: 0,
    answersCorrect: 0,
    bestCorrectRun: 0,
    correctRunCurrent: 0,
    noHintLevels: 0,
    successfulDueReviews: 0,
    streakCurrent: 0,
    streakBest: 0,
    lastActiveDay: null,
  });
}

/** Uses device-local calendar dates (not elapsed 24-hour durations). */
export function localDayAt(epochMs: number): string {
  const date = new Date(epochMs);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function previousCalendarDay(day: string): string {
  const [year, month, date] = day.split("-").map(Number);
  return localDayAt(new Date(year, month - 1, date - 1, 12).getTime());
}

/** Same day is idempotent; yesterday increments; any older/gapped or null history resets. */
export function advanceStreak(
  current: number,
  best: number,
  lastDay: string | null,
  today: string,
): Pick<ProfileStats, "streakCurrent" | "streakBest" | "lastActiveDay"> {
  const parsed = z.iso.date().parse(today);
  const streakCurrent =
    lastDay === parsed
      ? current
      : lastDay === previousCalendarDay(parsed)
        ? current + 1
        : 1;
  return {
    streakCurrent,
    streakBest: Math.max(best, streakCurrent),
    lastActiveDay: parsed,
  };
}

export function updateStatsForLevel(
  stats: ProfileStats,
  input: {
    updatedAt: string;
    today: string;
    answerCount?: number;
    correctAnswers?: number;
    bestCorrectRun?: number;
    correctRunPrefix?: number;
    correctRunSuffix?: number;
    hintsUsed: number;
    dueReviewsSucceeded?: number;
  },
): ProfileStats {
  const streak = advanceStreak(
    stats.streakCurrent,
    stats.streakBest,
    stats.lastActiveDay,
    input.today,
  );
  const answerCount = input.answerCount ?? 0;
  const correctAnswers = input.correctAnswers ?? 0;
  return profileStatsSchema.parse({
    ...stats,
    ...streak,
    updatedAt: input.updatedAt,
    completedLevels: stats.completedLevels + 1,
    answersTotal: stats.answersTotal + answerCount,
    answersCorrect: stats.answersCorrect + correctAnswers,
    bestCorrectRun: Math.max(
      stats.bestCorrectRun,
      input.bestCorrectRun ?? 0,
      stats.correctRunCurrent + (input.correctRunPrefix ?? 0),
    ),
    correctRunCurrent: input.correctRunSuffix ?? 0,
    noHintLevels: stats.noHintLevels + (input.hintsUsed === 0 ? 1 : 0),
    successfulDueReviews:
      stats.successfulDueReviews + (input.dueReviewsSucceeded ?? 0),
  });
}
