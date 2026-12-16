export const TRAVELER_TITLE_THRESHOLDS = {
  تازه‌وارد: 0,
  کاوشگر: 100,
  ناخدا: 300,
  نقشه‌خوان: 700,
  جهان‌گرد: 1500,
} as const;
export type TravelerTitle = keyof typeof TRAVELER_TITLE_THRESHOLDS;
const tiers = Object.entries(TRAVELER_TITLE_THRESHOLDS) as [
  TravelerTitle,
  number,
][];
export function titleFor(xp: number): TravelerTitle {
  if (!Number.isInteger(xp) || xp < 0)
    throw new RangeError("XP must be a non-negative integer.");
  return [...tiers].reverse().find(([, threshold]) => xp >= threshold)![0];
}
export function progressToNextTitle(xp: number): {
  current: TravelerTitle;
  next: TravelerTitle | null;
  currentXp: number;
  nextXp: number | null;
  progress: number;
} {
  const index = tiers.findIndex(([title]) => title === titleFor(xp));
  const currentXp = tiers[index]![1];
  const next = tiers[index + 1];
  return {
    current: tiers[index]![0],
    next: next?.[0] ?? null,
    currentXp,
    nextXp: next?.[1] ?? null,
    progress: next ? (xp - currentXp) / (next[1] - currentXp) : 1,
  };
}
