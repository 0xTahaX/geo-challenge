/** Single tuning point for level size, spaced repetition, hints, stars, and XP. */
export const GAME_CONFIG = {
  level: { minQuestions: 6, defaultQuestions: 6, maxQuestions: 8 },
  hints: { maxPerQuestion: 2 },
  srs: { intervalDays: [1, 3, 7, 16, 35] },
  stars: {
    three: { minFirstTryAccuracy: 0.9, maxHints: 0 },
    two: { minFirstTryAccuracy: 0.75 },
    one: { minFirstTryAccuracy: 0.5 },
  },
  xp: {
    newLearningByDifficulty: { 1: 10, 2: 15, 3: 20 },
    repetition: 2,
    incorrect: 0,
  },
} as const;

export const DAY_IN_MILLISECONDS = 24 * 60 * 60 * 1000;
