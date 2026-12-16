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
} from "@/infrastructure/storage-shared/adapter-utils";
import {
  createMemoryStores,
  type MemoryStoreOptions,
} from "@/infrastructure/storage-memory/memory-stores";
import {
  createLocalStorageDatabase,
  type LocalStorageDatabase,
} from "./database";

export interface LocalStores extends MemoryStoreOptions {
  databaseName?: string;
}
export interface LocalStoreBundle {
  stores: { profiles: ProfileStore; progress: ProgressStore };
  persistent: boolean;
  close(): Promise<void>;
}

const compound = (left: string, right: string) =>
  [left, right] as [string, string];

class DexieAdapters implements ProfileStore, ProgressStore {
  private readonly deps: StorageDependencies;

  constructor(
    private readonly db: LocalStorageDatabase,
    options: LocalStores,
  ) {
    this.deps = {
      clock: options.clock ?? systemClock,
      idGenerator: options.idGenerator ?? uuidGenerator,
      onCorruptRecord: options.onCorruptRecord,
      onCommitStage: options.onCommitStage,
    };
  }

  private async requireProfile(profileId: string): Promise<Profile> {
    const profile = parseProfile(
      await this.db.profiles.get(profileId),
      this.deps.onCorruptRecord,
    );
    if (!profile) throw new Error(`Profile not found: ${profileId}`);
    return profile;
  }

  private async item(
    profileId: string,
    itemKeyId: string,
  ): Promise<StoredItemState | null> {
    return parseItemRecord(
      await this.db.itemStates
        .where("[profileId+itemKeyId]")
        .equals(compound(profileId, itemKeyId))
        .first(),
      this.deps.onCorruptRecord,
    );
  }

  private async level(
    profileId: string,
    levelId: string,
  ): Promise<LevelResult | null> {
    return parseLevelResult(
      await this.db.levelResults
        .where("[profileId+levelId]")
        .equals(compound(profileId, levelId))
        .first(),
      this.deps.onCorruptRecord,
    );
  }

  async list(): Promise<Profile[]> {
    const records = await this.db.profiles.toArray();
    return records
      .map((record) => parseProfile(record, this.deps.onCorruptRecord))
      .filter((record): record is Profile => record !== null)
      .sort(
        (left, right) =>
          left.createdAt.localeCompare(right.createdAt) ||
          left.id.localeCompare(right.id),
      );
  }

  async get(profileId: string): Promise<Profile | null> {
    const id = z.string().min(1).max(128).parse(profileId);
    return parseProfile(
      await this.db.profiles.get(id),
      this.deps.onCorruptRecord,
    );
  }

  async create(input: ProfileCreate): Promise<Profile> {
    const parsed = profileCreateSchema.parse(input);
    const profile = makeProfile(parsed, this.deps);
    await this.db.profiles.add(profile);
    return profileSchema.parse(profile);
  }

  async update(
    profileId: string,
    patch: ProfileUpdate,
  ): Promise<Profile | null> {
    const id = z.string().min(1).max(128).parse(profileId);
    const parsedPatch = profileUpdateSchema.parse(patch);
    return this.db.transaction("rw", this.db.profiles, async () => {
      const current = parseProfile(
        await this.db.profiles.get(id),
        this.deps.onCorruptRecord,
      );
      if (!current) return null;
      const updated = profileSchema.parse({
        ...current,
        ...parsedPatch,
        updatedAt: new Date(this.deps.clock.now()).toISOString(),
      });
      await this.db.profiles.put(updated);
      return updated;
    });
  }

  async delete(profileId: string): Promise<boolean> {
    const id = z.string().min(1).max(128).parse(profileId);
    return this.db.transaction(
      "rw",
      [
        this.db.profiles,
        this.db.itemStates,
        this.db.levelResults,
        this.db.wallets,
        this.db.achievements,
        this.db.stats,
      ],
      async () => {
        const exists = await this.db.profiles.get(id);
        if (exists === undefined) return false;
        await Promise.all([
          this.db.profiles.delete(id),
          this.db.itemStates.where("profileId").equals(id).delete(),
          this.db.levelResults.where("profileId").equals(id).delete(),
          this.db.wallets.where("profileId").equals(id).delete(),
          this.db.achievements.where("profileId").equals(id).delete(),
          this.db.stats.delete(id),
        ]);
        return true;
      },
    );
  }

  async getItemState(
    profileId: string,
    key: Parameters<ProgressStore["getItemState"]>[1],
  ): Promise<StoredItemState | null> {
    const parsedKey = itemKeySchema.parse(key);
    await this.requireProfile(profileId);
    return this.item(profileId, itemKeyId(parsedKey));
  }

  async getItemStates(profileId: string): Promise<StoredItemState[]> {
    await this.requireProfile(profileId);
    const records = await this.db.itemStates
      .where("profileId")
      .equals(profileId)
      .toArray();
    return records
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
  }

  async saveItemStates(
    profileId: string,
    states: readonly ItemState[],
  ): Promise<void> {
    const parsedStates = z.array(itemStateSchema).parse(states);
    await this.db.transaction(
      "rw",
      this.db.profiles,
      this.db.itemStates,
      async () => {
        await this.requireProfile(profileId);
        for (const state of parsedStates) {
          const keyId = itemKeyId(state.key);
          const existing = await this.item(profileId, keyId);
          const candidate = makeItemRecord(
            profileId,
            state,
            existing,
            this.deps,
          );
          if (
            !existing ||
            isNewerOrEqual(candidate.updatedAt, existing.updatedAt)
          ) {
            await this.db.itemStates.put(candidate);
          }
        }
      },
    );
  }

  async getLevelResult(
    profileId: string,
    levelId: string,
  ): Promise<LevelResult | null> {
    const id = z.string().min(1).max(128).parse(levelId);
    await this.requireProfile(profileId);
    return this.level(profileId, id);
  }

  async getLevelResults(profileId: string): Promise<LevelResult[]> {
    await this.requireProfile(profileId);
    const records = await this.db.levelResults
      .where("profileId")
      .equals(profileId)
      .toArray();
    return records
      .map((record) => parseLevelResult(record, this.deps.onCorruptRecord))
      .filter(
        (record): record is LevelResult =>
          record !== null && record.profileId === profileId,
      )
      .sort((left, right) => left.levelId.localeCompare(right.levelId));
  }

  async getStats(profileId: string) {
    await this.requireProfile(profileId);
    const raw = await this.db.stats.get(profileId);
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
  }

  async getWallet(profileId: string): Promise<Wallet> {
    return this.db.transaction(
      "rw",
      this.db.profiles,
      this.db.wallets,
      async () => {
        await this.requireProfile(profileId);
        const existing = parseWallet(
          await this.db.wallets.get(profileId),
          this.deps.onCorruptRecord,
        );
        if (existing) return existing;
        const wallet = makeWallet(profileId, this.deps);
        await this.db.wallets.put(wallet);
        return wallet;
      },
    );
  }

  async getUnlockedAchievements(
    profileId: string,
  ): Promise<AchievementUnlock[]> {
    await this.requireProfile(profileId);
    const records = await this.db.achievements
      .where("profileId")
      .equals(profileId)
      .toArray();
    return records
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
  }

  async unlockAchievement(
    profileId: string,
    achievementId: string,
    unlockedAt: string,
  ): Promise<AchievementUnlock> {
    const id = z.string().min(1).max(128).parse(achievementId);
    const time = z.iso.datetime().parse(unlockedAt);
    return this.db.transaction(
      "rw",
      this.db.profiles,
      this.db.achievements,
      async () => {
        await this.requireProfile(profileId);
        const existing = parseAchievement(
          await this.db.achievements
            .where("[profileId+achievementId]")
            .equals(compound(profileId, id))
            .first(),
          this.deps.onCorruptRecord,
        );
        if (existing) return existing;
        const record = makeAchievement(profileId, id, time, this.deps);
        await this.db.achievements.add(record);
        return record;
      },
    );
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
    return this.db.transaction(
      "rw",
      [
        this.db.profiles,
        this.db.itemStates,
        this.db.levelResults,
        this.db.wallets,
        this.db.stats,
        this.db.achievements,
      ],
      async () => {
        await this.requireProfile(profileId);
        if (parsed.stats.profileId !== profileId)
          throw new Error("Stats profile mismatch.");
        for (const state of parsed.itemStates) {
          const keyId = itemKeyId(state.key);
          const existing = await this.item(profileId, keyId);
          const candidate = makeItemRecord(
            profileId,
            state,
            existing,
            this.deps,
          );
          if (
            !existing ||
            isNewerOrEqual(candidate.updatedAt, existing.updatedAt)
          )
            await this.db.itemStates.put(candidate);
        }
        this.deps.onCommitStage?.("after-item-states");

        const existingLevel = await this.level(
          profileId,
          parsed.levelResult.levelId,
        );
        const result = chooseBestLevelResult(
          existingLevel,
          parsed.levelResult,
          profileId,
          this.deps,
          (existingLevel?.attempts ?? 0) + 1,
        );
        await this.db.levelResults.put(result);
        this.deps.onCommitStage?.("after-level-result");

        const newlyInsertedAchievementIds: string[] = [];
        for (const achievementId of parsed.newAchievements) {
          const raw = await this.db.achievements
            .where("[profileId+achievementId]")
            .equals(compound(profileId, achievementId))
            .first();
          if (!parseAchievement(raw, this.deps.onCorruptRecord))
            newlyInsertedAchievementIds.push(achievementId);
        }
        const achievementCoinValue = parsed.newAchievements.length
          ? parsed.achievementCoins / parsed.newAchievements.length
          : 0;
        const earnedAchievementCoins =
          achievementCoinValue * newlyInsertedAchievementIds.length;
        const currentWallet = parseWallet(
          await this.db.wallets.get(profileId),
          this.deps.onCorruptRecord,
        );
        const wallet = makeWallet(profileId, this.deps, {
          ...(currentWallet ?? makeWallet(profileId, this.deps)),
          xp: (currentWallet?.xp ?? 0) + parsed.walletDelta.xp,
          coins:
            (currentWallet?.coins ?? 0) +
            (existingLevel ? 0 : parsed.walletDelta.coins) +
            earnedAchievementCoins,
        });
        await this.db.wallets.put(wallet);
        this.deps.onCommitStage?.("after-wallet");
        await this.db.stats.put(parsed.stats);
        for (const achievementId of newlyInsertedAchievementIds) {
          const existingAchievement = await this.db.achievements
            .where("[profileId+achievementId]")
            .equals(compound(profileId, achievementId))
            .first();
          if (!existingAchievement)
            await this.db.achievements.add(
              makeAchievement(
                profileId,
                achievementId,
                parsed.levelResult.completedAt,
                this.deps,
              ),
            );
        }
        this.deps.onCommitStage?.("after-rewards");
        return { levelResult: result, wallet, stats: parsed.stats };
      },
    );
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
    await this.db.transaction(
      "rw",
      [
        this.db.profiles,
        this.db.itemStates,
        this.db.levelResults,
        this.db.wallets,
        this.db.achievements,
        this.db.stats,
      ],
      async () => {
        await this.requireProfile(profileId);
        if (parsed.stats.profileId !== profileId)
          throw new Error("Backup stats profile mismatch.");
        for (const incoming of parsed.itemStates) {
          if (incoming.profileId !== profileId)
            throw new Error("Backup item state profile mismatch.");
          const existing = await this.item(profileId, incoming.itemKeyId);
          if (
            !existing ||
            isNewerOrEqual(incoming.updatedAt, existing.updatedAt)
          ) {
            await this.db.itemStates.put({
              ...incoming,
              id: existing?.id ?? incoming.id,
              createdAt: existing?.createdAt ?? incoming.createdAt,
            });
          }
        }
        for (const incoming of parsed.levelResults) {
          if (incoming.profileId !== profileId)
            throw new Error("Backup level result profile mismatch.");
          const existing = await this.level(profileId, incoming.levelId);
          const incomingWins =
            !existing ||
            incoming.stars > existing.stars ||
            (incoming.stars === existing.stars &&
              incoming.accuracy > existing.accuracy);
          await this.db.levelResults.put(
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
        const currentWallet = parseWallet(
          await this.db.wallets.get(profileId),
          this.deps.onCorruptRecord,
        );
        const wallet = makeWallet(profileId, this.deps, {
          ...(currentWallet ?? makeWallet(profileId, this.deps)),
          xp: Math.max(currentWallet?.xp ?? 0, parsed.wallet.xp),
          coins: Math.max(currentWallet?.coins ?? 0, parsed.wallet.coins),
        });
        await this.db.wallets.put(wallet);
        for (const incoming of parsed.achievements) {
          if (incoming.profileId !== profileId)
            throw new Error("Backup achievement profile mismatch.");
          const existing = parseAchievement(
            await this.db.achievements
              .where("[profileId+achievementId]")
              .equals(compound(profileId, incoming.achievementId))
              .first(),
            this.deps.onCorruptRecord,
          );
          if (!existing) await this.db.achievements.put(incoming);
        }
        const rawStats = await this.db.stats.get(profileId);
        const existingStats = parseStatsRecord(
          rawStats,
          profileId,
          this.deps.onCorruptRecord,
        );
        const incomingStats = parsed.stats;
        if (rawStats === undefined) await this.db.stats.put(incomingStats);
        else if (existingStats) {
          const current = existingStats;
          const latest =
            (incomingStats.lastActiveDay ?? "").localeCompare(
              current.lastActiveDay ?? "",
            ) >= 0
              ? incomingStats
              : current;
          await this.db.stats.put(
            storedProfileStatsSchema.parse({
              ...latest,
              completedLevels: Math.max(
                current.completedLevels,
                incomingStats.completedLevels,
              ),
              answersTotal: Math.max(
                current.answersTotal,
                incomingStats.answersTotal,
              ),
              answersCorrect: Math.max(
                current.answersCorrect,
                incomingStats.answersCorrect,
              ),
              bestCorrectRun: Math.max(
                current.bestCorrectRun,
                incomingStats.bestCorrectRun,
              ),
              correctRunCurrent: Math.max(
                current.correctRunCurrent,
                incomingStats.correctRunCurrent,
              ),
              noHintLevels: Math.max(
                current.noHintLevels,
                incomingStats.noHintLevels,
              ),
              successfulDueReviews: Math.max(
                current.successfulDueReviews,
                incomingStats.successfulDueReviews,
              ),
              streakBest: Math.max(
                current.streakBest,
                incomingStats.streakBest,
              ),
              streakCurrent: latest.streakCurrent,
            }),
          );
        }
      },
    );
  }
}

function memoryFallback(options: LocalStores): LocalStoreBundle {
  const memory = createMemoryStores(options);
  return {
    stores: memory.stores,
    persistent: false,
    close: memory.close,
  };
}

export async function createLocalStores(
  options: LocalStores = {},
): Promise<LocalStoreBundle> {
  if (typeof indexedDB === "undefined") {
    return memoryFallback(options);
  }
  const name = options.databaseName ?? "geo-challenge-v1";
  const db = await createLocalStorageDatabase(name);
  try {
    await db.open();
    const adapters = new DexieAdapters(db, options);
    return {
      stores: { profiles: adapters, progress: adapters },
      persistent: true,
      close: async () => {
        db.close();
      },
    };
  } catch {
    db.close();
    try {
      const { default: DexieConstructor } = await import("dexie");
      await DexieConstructor.delete(name);
    } catch {
      // A blocked/private IndexedDB implementation may not permit cleanup.
    }
    return memoryFallback(options);
  }
}
