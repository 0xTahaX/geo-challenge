export const STORAGE_USE_CASE_CONFIG = {
  /** First completion earns five coins per star; every newly unlocked achievement adds ten coins. */
  rewards: { achievementCoinBonus: 10, coinsPerStar: 5 },
  maxBackupJsonBytes: 256 * 1024,
} as const;
