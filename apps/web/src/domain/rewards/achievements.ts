import type { ProfileStats } from "./profile-stats";

export const ACHIEVEMENTS = [
  {
    id: "first-level",
    title: "گام نخست",
    description: "نخستین مرحله را به پایان برسان.",
    category: "پیشرفت",
    secret: false,
  },
  {
    id: "streak-3",
    title: "پیوسته",
    description: "سه روز پیاپی فعال باش.",
    category: "پیوستگی",
    secret: false,
  },
  {
    id: "streak-7",
    title: "یک هفتهٔ پرتلاش",
    description: "هفت روز پیاپی فعال باش.",
    category: "پیوستگی",
    secret: false,
  },
  {
    id: "streak-30",
    title: "ماه پرتلاش",
    description: "سی روز پیاپی فعال باش.",
    category: "پیوستگی",
    secret: false,
  },
  {
    id: "flawless",
    title: "بی‌نقص",
    description: "مرحله‌ای را با سه ستاره و بدون خطا یا راهنما تمام کن.",
    category: "مهارت",
    secret: false,
  },
  {
    id: "sharpshooter",
    title: "تمرکز درخشان",
    description: "به اجرای پاسخ درست پیاپی دست‌کم ده برس.",
    category: "مهارت",
    secret: false,
  },
  {
    id: "no-hints-5",
    title: "متکی به دانسته‌ها",
    description: "پنج مرحله را بدون راهنما کامل کن.",
    category: "مهارت",
    secret: false,
  },
  {
    id: "iron-memory",
    title: "حافظهٔ استوار",
    description: "صد مرور سررسیدشده را با موفقیت انجام بده.",
    category: "مرور",
    secret: false,
  },
  {
    id: "night-owl",
    title: "شب‌زنده‌دار",
    description: "مرحله‌ای را از ساعت نه شب به بعد تمام کن.",
    category: "رازآلود",
    secret: true,
  },
] as const;
export type AchievementId = (typeof ACHIEVEMENTS)[number]["id"];
export interface AchievementEvaluationInput {
  before: ProfileStats;
  after: ProfileStats;
  levelResult: { stars: number; mistakes: number; hintsUsed: number };
  finishedAt: string;
  alreadyUnlocked: readonly string[];
}
/** Pure, idempotent evaluator. Local time is derived from the supplied finish timestamp. */
export function evaluateAchievements(
  input: AchievementEvaluationInput,
): AchievementId[] {
  const { before, after, levelResult } = input;
  const hour = new Date(input.finishedAt).getHours();
  const checks: Record<AchievementId, boolean> = {
    "first-level": before.completedLevels === 0 && after.completedLevels >= 1,
    "streak-3": after.streakCurrent >= 3,
    "streak-7": after.streakCurrent >= 7,
    "streak-30": after.streakCurrent >= 30,
    flawless:
      levelResult.stars === 3 &&
      levelResult.mistakes === 0 &&
      levelResult.hintsUsed === 0,
    sharpshooter: after.bestCorrectRun >= 10,
    "no-hints-5": after.noHintLevels >= 5,
    "iron-memory": after.successfulDueReviews >= 100,
    "night-owl": hour >= 21,
  };
  return ACHIEVEMENTS.filter(
    ({ id }) => checks[id] && !input.alreadyUnlocked.includes(id),
  ).map(({ id }) => id);
}
