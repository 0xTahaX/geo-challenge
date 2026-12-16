import type { ItemKey, ItemState } from "../game/model";
import type {
  AchievementUnlock,
  LevelResult,
  LevelResultInput,
  StoredItemState,
  Wallet,
  WalletDelta,
} from "../storage/records";

export interface LevelCompletionCommit {
  levelResult: LevelResultInput;
  itemStates: readonly ItemState[];
  walletDelta: WalletDelta;
}

/** Merge-only restore payload; the adapter applies each collection's documented merge rule. */
export interface ProgressMergeInput {
  itemStates: readonly StoredItemState[];
  levelResults: readonly LevelResult[];
  wallet: Pick<Wallet, "xp" | "coins">;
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
  ): Promise<{ levelResult: LevelResult; wallet: Wallet }>;
  /** Atomically merges a fully validated backup snapshot without re-awarding XP or coins. */
  mergeBackupProgress(
    profileId: string,
    input: ProgressMergeInput,
  ): Promise<void>;
}
