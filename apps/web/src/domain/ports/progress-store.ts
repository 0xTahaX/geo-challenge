import type { ItemKey, ItemState } from "../game/model";
import type {
  AchievementUnlock,
  LevelResult,
  StoredProfileStats,
  LevelResultInput,
  StoredItemState,
  Wallet,
  WalletDelta,
} from "../storage/records";

export interface LevelCompletionCommit {
  levelResult: LevelResultInput;
  itemStates: readonly ItemState[];
  walletDelta: WalletDelta;
  /** Coins from newly unlocked achievements; level coins remain governed by the first-completion rule. */
  achievementCoins?: number;
  stats?: StoredProfileStats;
  newAchievements?: readonly string[];
}

/** Merge-only restore payload; the adapter applies each collection's documented merge rule. */
export interface ProgressMergeInput {
  itemStates: readonly StoredItemState[];
  levelResults: readonly LevelResult[];
  wallet: Pick<Wallet, "xp" | "coins">;
  stats?: StoredProfileStats;
  achievements: readonly AchievementUnlock[];
}

export interface ProgressStore {
  getItemState(
    profileId: string,
    key: ItemKey,
  ): Promise<StoredItemState | null>;
  getItemStates(profileId: string): Promise<StoredItemState[]>;
  saveItemStates(
    profileId: string,
    states: readonly ItemState[],
  ): Promise<void>;
  getLevelResult(
    profileId: string,
    levelId: string,
  ): Promise<LevelResult | null>;
  getLevelResults(profileId: string): Promise<LevelResult[]>;
  getWallet(profileId: string): Promise<Wallet>;
  getStats(profileId: string): Promise<StoredProfileStats>;
  getUnlockedAchievements(profileId: string): Promise<AchievementUnlock[]>;
  unlockAchievement(
    profileId: string,
    achievementId: string,
    unlockedAt: string,
  ): Promise<AchievementUnlock>;
  /** Applies a level result, item-state upserts and wallet rewards in one transaction. */
  commitLevelCompletion(
    profileId: string,
    input: LevelCompletionCommit,
  ): Promise<{
    levelResult: LevelResult;
    wallet: Wallet;
    stats: StoredProfileStats;
  }>;
  /** Atomically merges a fully validated backup snapshot without re-awarding XP or coins. */
  mergeBackupProgress(
    profileId: string,
    input: ProgressMergeInput,
  ): Promise<void>;
}
