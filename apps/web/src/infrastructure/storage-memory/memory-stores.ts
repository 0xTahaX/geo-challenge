import { z } from "zod";
import {
  itemKeyId,
  itemKeySchema,
  itemStateSchema,
  type ItemState,
} from "@/domain/game/model";
import type { ProfileStore } from "@/domain/ports/profile-store";
import type {
  LevelCompletionCommit,
  ProgressMergeInput,
  ProgressStore,
} from "@/domain/ports/progress-store";
import {
  achievementUnlockSchema,
  levelResultInputSchema,
  levelResultSchema,
  profileCreateSchema,
  profileSchema,
  profileUpdateSchema,
  storedItemStateSchema,
  walletDeltaSchema,
  storedProfileStatsSchema,
  type AchievementUnlock,
  type LevelResult,
  type Profile,
  type ProfileCreate,
  type ProfileUpdate,
  type StoredItemState,
  type StoredProfileStats,
  type Wallet,
} from "@/domain/storage/records";
import { createDefaultProfileStats } from "@/domain/rewards/profile-stats";
import {
  chooseBestLevelResult,
  isNewerOrEqual,
  makeAchievement,
  makeItemRecord,
  makeProfile,
  makeWallet,
  parseAchievement,
  parseItemRecord,
  parseLevelResult,
  parseProfile,
  parseStatsRecord,
  parseWallet,
  systemClock,
  uuidGenerator,
  type StorageDependencies,
  type StorageTable,
} from "@/infrastructure/storage-shared/adapter-utils";

export type MemoryStoreOptions = Partial<StorageDependencies>;
export interface MemoryStores {
  stores: { profiles: ProfileStore; progress: ProgressStore };
  persistent: false;
  close(): Promise<void>;
  /** Test-only hook for verifying corrupt-record handling. */
  injectCorruptRecord(table: StorageTable, value: unknown): void;
}

interface RawData {
  profiles: Map<string, unknown>;
  itemStates: Map<string, unknown>;
  levelResults: Map<string, unknown>;
  wallets: Map<string, unknown>;
  achievements: Map<string, unknown>;
  stats: Map<string, unknown>;
}

const newRawData = (): RawData => ({
  profiles: new Map(),
  itemStates: new Map(),
  levelResults: new Map(),
  wallets: new Map(),
  achievements: new Map(),
  stats: new Map(),
});

function mergeStats(
  left: StoredProfileStats,
  incoming: StoredProfileStats,
): StoredProfileStats {
  const right = incoming;
  const latest =
    (right.lastActiveDay ?? "").localeCompare(left.lastActiveDay ?? "") >= 0
      ? right
      : left;
  return storedProfileStatsSchema.parse({
    ...latest,
    completedLevels: Math.max(left.completedLevels, right.completedLevels),
    answersTotal: Math.max(left.answersTotal, right.answersTotal),
    answersCorrect: Math.max(left.answersCorrect, right.answersCorrect),
    bestCorrectRun: Math.max(left.bestCorrectRun, right.bestCorrectRun),
    correctRunCurrent: Math.max(
      left.correctRunCurrent,
      right.correctRunCurrent,
    ),
    noHintLevels: Math.max(left.noHintLevels, right.noHintLevels),
    successfulDueReviews: Math.max(
      left.successfulDueReviews,
      right.successfulDueReviews,
    ),
    streakBest: Math.max(left.streakBest, right.streakBest),
    streakCurrent: latest.streakCurrent,
  });
}

const compoundKey = (profileId: string, key: string) =>
  JSON.stringify([profileId, key]);
const objectField = (value: unknown, field: string): unknown =>
  typeof value === "object" && value !== null && field in value
    ? (value as Record<string, unknown>)[field]
    : undefined;

class MemoryAdapters implements ProfileStore, ProgressStore {
  private data = newRawData();
  private tail: Promise<void> = Promise.resolve();
  private readonly deps: StorageDependencies;

  constructor(options: MemoryStoreOptions) {
    this.deps = {
      clock: options.clock ?? systemClock,
      idGenerator: options.idGenerator ?? uuidGenerator,
      onCorruptRecord: options.onCorruptRecord,
      onCommitStage: options.onCommitStage,
    };
  }

  private exclusive<T>(operation: () => T | Promise<T>): Promise<T> {
    const result = this.tail.then(operation);
    this.tail = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  }

  private requireProfile(data: RawData, profileId: string): Profile {
    const profile = parseProfile(
      data.profiles.get(profileId),
      this.deps.onCorruptRecord,
    );
    if (!profile) throw new Error(`Profile not found: ${profileId}`);
    return profile;
  }

  private safeItem(data: RawData, key: string): StoredItemState | null {
    return parseItemRecord(data.itemStates.get(key), this.deps.onCorruptRecord);
  }

  private safeLevel(data: RawData, key: string): LevelResult | null {
    return parseLevelResult(
      data.levelResults.get(key),
      this.deps.onCorruptRecord,
    );
  }

  private safeWallet(data: RawData, profileId: string): Wallet | null {
    return parseWallet(data.wallets.get(profileId), this.deps.onCorruptRecord);
  }

  private safeAchievement(
    data: RawData,
    key: string,
  ): AchievementUnlock | null {
    return parseAchievement(
      data.achievements.get(key),
      this.deps.onCorruptRecord,
    );
  }

  async list(): Promise<Profile[]> {
    return this.exclusive(() =>
      [...this.data.profiles.values()]
        .map((record) => parseProfile(record, this.deps.onCorruptRecord))
        .filter((record): record is Profile => record !== null)
        .sort(
          (left, right) =>
            left.createdAt.localeCompare(right.createdAt) ||
            left.id.localeCompare(right.id),
        ),
    );
  }

  async get(profileId: string): Promise<Profile | null> {
    const id = z.string().min(1).max(128).parse(profileId);
    return this.exclusive(() =>
      parseProfile(this.data.profiles.get(id), this.deps.onCorruptRecord),
    );
  }

  async create(input: ProfileCreate): Promise<Profile> {
    const parsed = profileCreateSchema.parse(input);
    return this.exclusive(() => {
      const profile = makeProfile(parsed, this.deps);
      if (this.data.profiles.has(profile.id))
        throw new Error(`Profile already exists: ${profile.id}`);
      this.data.profiles.set(profile.id, profileSchema.parse(profile));
      return profileSchema.parse(profile);
    });
  }

  async update(
    profileId: string,
    patch: ProfileUpdate,
  ): Promise<Profile | null> {
    const id = z.string().min(1).max(128).parse(profileId);
    const parsedPatch = profileUpdateSchema.parse(patch);
    return this.exclusive(() => {
      const current = parseProfile(
        this.data.profiles.get(id),
        this.deps.onCorruptRecord,
      );
      if (!current) return null;
      const updated = profileSchema.parse({
        ...current,
        ...parsedPatch,
        updatedAt: new Date(this.deps.clock.now()).toISOString(),
      });
      this.data.profiles.set(id, updated);
      return updated;
    });
  }

  async delete(profileId: string): Promise<boolean> {
    const id = z.string().min(1).max(128).parse(profileId);
    return this.exclusive(() => {
      if (!this.data.profiles.has(id)) return false;
      const next = { ...this.data, profiles: new Map(this.data.profiles) };
      next.profiles.delete(id);
      for (const table of [
        "itemStates",
        "levelResults",
        "wallets",
        "achievements",
        "stats",
      ] as const) {
        const records = new Map(this.data[table]);
        for (const [key, value] of records) {
          if (objectField(value, "profileId") === id) records.delete(key);
        }
        next[table] = records;
      }
      this.data = next;
      return true;
    });
  }

  async getItemState(
    profileId: string,
    key: Parameters<ProgressStore["getItemState"]>[1],
  ): Promise<StoredItemState | null> {
    const parsedKey = itemKeySchema.parse(key);
    return this.exclusive(() => {
      this.requireProfile(this.data, profileId);
      return this.safeItem(
        this.data,
        compoundKey(profileId, itemKeyId(parsedKey)),
      );
    });
  }

  async getItemStates(profileId: string): Promise<StoredItemState[]> {
    return this.exclusive(() => {
      this.requireProfile(this.data, profileId);
      return [...this.data.itemStates.values()]
        .map((record) => parseItemRecord(record, this.deps.onCorruptRecord))
        .filter(
          (record): record is StoredItemState =>
            record !== null && record.profileId === profileId,
        )
        .sort(
          (left, right) =>
            left.updatedAt.localeCompare(right.updatedAt) ||
            left.itemKeyId.localeCompare(right.itemKeyId),
        );
    });
  }

  async saveItemStates(
    profileId: string,
    states: readonly ItemState[],
  ): Promise<void> {
    const parsedStates = z.array(itemStateSchema).parse(states);
    return this.exclusive(() => {
      this.requireProfile(this.data, profileId);
      const nextItems = new Map(this.data.itemStates);
      for (const state of parsedStates) {
        const key = compoundKey(profileId, itemKeyId(state.key));
        const existing = this.safeItem(this.data, key);
        const candidate = makeItemRecord(profileId, state, existing, this.deps);
        if (
          !existing ||
          isNewerOrEqual(candidate.updatedAt, existing.updatedAt)
        )
          nextItems.set(key, candidate);
      }
      this.data = { ...this.data, itemStates: nextItems };
    });
  }

  async getLevelResult(
    profileId: string,
    levelId: string,
  ): Promise<LevelResult | null> {
    const parsedLevelId = z.string().min(1).max(128).parse(levelId);
    return this.exclusive(() => {
      this.requireProfile(this.data, profileId);
      return this.safeLevel(this.data, compoundKey(profileId, parsedLevelId));
    });
  }

  async getLevelResults(profileId: string): Promise<LevelResult[]> {
    return this.exclusive(() => {
      this.requireProfile(this.data, profileId);
      return [...this.data.levelResults.values()]
        .map((record) => parseLevelResult(record, this.deps.onCorruptRecord))
        .filter(
          (record): record is LevelResult =>
            record !== null && record.profileId === profileId,
        )
        .sort((left, right) => left.levelId.localeCompare(right.levelId));
    });
  }

  async getStats(profileId: string) {
    return this.exclusive(() => {
      this.requireProfile(this.data, profileId);
      const raw = this.data.stats.get(profileId);
      if (raw === undefined)
        return createDefaultProfileStats(
          profileId,
          new Date(this.deps.clock.now()).toISOString(),
        );
      return (
        parseStatsRecord(raw, profileId, this.deps.onCorruptRecord) ??
        createDefaultProfileStats(
          profileId,
          new Date(this.deps.clock.now()).toISOString(),
        )
      );
    });
  }

  async getWallet(profileId: string): Promise<Wallet> {
    return this.exclusive(() => {
      this.requireProfile(this.data, profileId);
      const existing = this.safeWallet(this.data, profileId);
      if (existing) return existing;
      const wallet = makeWallet(profileId, this.deps);
      this.data.wallets.set(profileId, wallet);
      return wallet;
    });
  }

  async getUnlockedAchievements(
    profileId: string,
  ): Promise<AchievementUnlock[]> {
    return this.exclusive(() => {
      this.requireProfile(this.data, profileId);
      return [...this.data.achievements.values()]
        .map((record) => parseAchievement(record, this.deps.onCorruptRecord))
        .filter(
          (record): record is AchievementUnlock =>
            record !== null && record.profileId === profileId,
        )
        .sort(
          (left, right) =>
            left.unlockedAt.localeCompare(right.unlockedAt) ||
            left.achievementId.localeCompare(right.achievementId),
        );
    });
  }

  async unlockAchievement(
    profileId: string,
    achievementId: string,
    unlockedAt: string,
  ): Promise<AchievementUnlock> {
    const achievement = z.string().min(1).max(128).parse(achievementId);
    const time = z.iso.datetime().parse(unlockedAt);
    return this.exclusive(() => {
      this.requireProfile(this.data, profileId);
      const key = compoundKey(profileId, achievement);
      const existing = this.safeAchievement(this.data, key);
      if (existing) return existing;
      const unlock = makeAchievement(profileId, achievement, time, this.deps);
      this.data.achievements.set(key, unlock);
      return unlock;
    });
  }

  async commitLevelCompletion(
    profileId: string,
    input: LevelCompletionCommit,
  ): Promise<{
    levelResult: LevelResult;
    wallet: Wallet;
    stats: StoredProfileStats;
  }> {
    const parsed = {
      levelResult: levelResultInputSchema.parse(input.levelResult),
      itemStates: z.array(itemStateSchema).parse(input.itemStates),
      walletDelta: walletDeltaSchema.parse(input.walletDelta),
      achievementCoins: z
        .number()
        .int()
        .nonnegative()
        .parse(input.achievementCoins ?? 0),
      stats: storedProfileStatsSchema.parse(
        input.stats ??
          createDefaultProfileStats(
            profileId,
            new Date(this.deps.clock.now()).toISOString(),
          ),
      ),
      newAchievements: z
        .array(z.string().min(1).max(128))
        .parse(input.newAchievements ?? []),
    };
    return this.exclusive(() => {
      this.requireProfile(this.data, profileId);
      if (parsed.stats.profileId !== profileId)
        throw new Error("Stats profile mismatch.");
      const nextItems = new Map(this.data.itemStates);
      for (const state of parsed.itemStates) {
        const key = compoundKey(profileId, itemKeyId(state.key));
        const existing = this.safeItem(this.data, key);
        const candidate = makeItemRecord(profileId, state, existing, this.deps);
        if (
          !existing ||
          isNewerOrEqual(candidate.updatedAt, existing.updatedAt)
        )
          nextItems.set(key, candidate);
      }
      this.deps.onCommitStage?.("after-item-states");

      const levelKey = compoundKey(profileId, parsed.levelResult.levelId);
      const existingLevel = this.safeLevel(this.data, levelKey);
      const result = chooseBestLevelResult(
        existingLevel,
        parsed.levelResult,
        profileId,
        this.deps,
        (existingLevel?.attempts ?? 0) + 1,
      );
      const nextLevels = new Map(this.data.levelResults);
      nextLevels.set(levelKey, result);
      this.deps.onCommitStage?.("after-level-result");

      const newlyInsertedAchievementIds = parsed.newAchievements.filter(
        (achievementId) =>
          !this.safeAchievement(
            this.data,
            compoundKey(profileId, achievementId),
          ),
      );
      const achievementCoinValue = parsed.newAchievements.length
        ? parsed.achievementCoins / parsed.newAchievements.length
        : 0;
      const earnedAchievementCoins =
        achievementCoinValue * newlyInsertedAchievementIds.length;
      const currentWallet = this.safeWallet(this.data, profileId);
      const wallet = makeWallet(profileId, this.deps, {
        ...(currentWallet ?? makeWallet(profileId, this.deps)),
        xp: (currentWallet?.xp ?? 0) + parsed.walletDelta.xp,
        coins:
          (currentWallet?.coins ?? 0) +
          (existingLevel ? 0 : parsed.walletDelta.coins) +
          earnedAchievementCoins,
      });
      const nextWallets = new Map(this.data.wallets);
      nextWallets.set(profileId, wallet);
      this.deps.onCommitStage?.("after-wallet");
      const nextStats = new Map(this.data.stats).set(profileId, parsed.stats);
      const nextAchievements = new Map(this.data.achievements);
      for (const achievementId of newlyInsertedAchievementIds) {
        const key = compoundKey(profileId, achievementId);
        if (!this.safeAchievement(this.data, key))
          nextAchievements.set(
            key,
            makeAchievement(
              profileId,
              achievementId,
              parsed.levelResult.completedAt,
              this.deps,
            ),
          );
      }
      this.deps.onCommitStage?.("after-rewards");

      this.data = {
        ...this.data,
        itemStates: nextItems,
        levelResults: nextLevels,
        wallets: nextWallets,
        stats: nextStats,
        achievements: nextAchievements,
      };
      return { levelResult: result, wallet, stats: parsed.stats };
    });
  }

  async mergeBackupProgress(
    profileId: string,
    input: ProgressMergeInput,
  ): Promise<void> {
    const parsed = {
      itemStates: z.array(storedItemStateSchema).parse(input.itemStates),
      levelResults: z.array(levelResultSchema).parse(input.levelResults),
      wallet: z
        .strictObject({
          xp: z.number().int().nonnegative(),
          coins: z.number().int().nonnegative(),
        })
        .parse(input.wallet),
      achievements: z.array(achievementUnlockSchema).parse(input.achievements),
      stats: storedProfileStatsSchema.parse(
        input.stats ??
          createDefaultProfileStats(
            profileId,
            new Date(this.deps.clock.now()).toISOString(),
          ),
      ),
    };
    return this.exclusive(() => {
      this.requireProfile(this.data, profileId);
      if (parsed.stats.profileId !== profileId)
        throw new Error("Backup stats profile mismatch.");
      const items = new Map(this.data.itemStates);
      for (const incoming of parsed.itemStates) {
        if (incoming.profileId !== profileId)
          throw new Error("Backup item state profile mismatch.");
        const key = compoundKey(profileId, incoming.itemKeyId);
        const existing = this.safeItem(this.data, key);
        if (!existing || isNewerOrEqual(incoming.updatedAt, existing.updatedAt))
          items.set(key, incoming);
      }

      const levels = new Map(this.data.levelResults);
      for (const incoming of parsed.levelResults) {
        if (incoming.profileId !== profileId)
          throw new Error("Backup level result profile mismatch.");
        const key = compoundKey(profileId, incoming.levelId);
        const existing = this.safeLevel(this.data, key);
        const incomingWins =
          !existing ||
          incoming.stars > existing.stars ||
          (incoming.stars === existing.stars &&
            incoming.accuracy > existing.accuracy);
        levels.set(
          key,
          levelResultSchema.parse({
            ...(incomingWins ? incoming : existing),
            id: existing?.id ?? incoming.id,
            profileId,
            levelId: incoming.levelId,
            attempts: Math.max(existing?.attempts ?? 0, incoming.attempts),
            createdAt: existing?.createdAt ?? incoming.createdAt,
            updatedAt: isNewerOrEqual(
              incoming.updatedAt,
              existing?.updatedAt ?? incoming.updatedAt,
            )
              ? incoming.updatedAt
              : existing?.updatedAt,
            schemaVersion: 1,
          }),
        );
      }

      const currentWallet = this.safeWallet(this.data, profileId);
      const wallet = makeWallet(profileId, this.deps, {
        ...(currentWallet ?? makeWallet(profileId, this.deps)),
        xp: Math.max(currentWallet?.xp ?? 0, parsed.wallet.xp),
        coins: Math.max(currentWallet?.coins ?? 0, parsed.wallet.coins),
      });
      const achievements = new Map(this.data.achievements);
      for (const incoming of parsed.achievements) {
        if (incoming.profileId !== profileId)
          throw new Error("Backup achievement profile mismatch.");
        const key = compoundKey(profileId, incoming.achievementId);
        if (!this.safeAchievement(this.data, key))
          achievements.set(key, incoming);
      }

      const nextStats = new Map(this.data.stats);
      const rawStats = this.data.stats.get(profileId);
      if (rawStats === undefined) nextStats.set(profileId, parsed.stats);
      else {
        const existingStats = parseStatsRecord(
          rawStats,
          profileId,
          this.deps.onCorruptRecord,
        );
        if (existingStats)
          nextStats.set(profileId, mergeStats(existingStats, parsed.stats));
      }
      this.data = {
        ...this.data,
        itemStates: items,
        levelResults: levels,
        wallets: new Map(this.data.wallets).set(profileId, wallet),
        achievements,
        stats: nextStats,
      };
    });
  }

  injectCorruptRecord(table: StorageTable, value: unknown): void {
    const key = String(
      objectField(
        value,
        table === "wallets" || table === "stats" ? "profileId" : "id",
      ) ?? `bad-${this.deps.idGenerator.generate()}`,
    );
    if (table === "profiles") this.data.profiles.set(key, value);
    else if (table === "wallets") this.data.wallets.set(key, value);
    else if (table === "itemStates") this.data.itemStates.set(key, value);
    else if (table === "levelResults") this.data.levelResults.set(key, value);
    else if (table === "stats") this.data.stats.set(key, value);
    else this.data.achievements.set(key, value);
  }
}

export function createMemoryStores(
  options: MemoryStoreOptions = {},
): MemoryStores {
  const adapters = new MemoryAdapters(options);
  return {
    stores: { profiles: adapters, progress: adapters },
    persistent: false,
    close: async () => undefined,
    injectCorruptRecord: (table, value) =>
      adapters.injectCorruptRecord(table, value),
  };
}
