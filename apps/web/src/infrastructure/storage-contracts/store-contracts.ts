import { describe, expect, it, vi } from "vitest";
import type { Clock } from "@/domain/ports";
import type { ProfileStore } from "@/domain/ports/profile-store";
import type { ProgressStore } from "@/domain/ports/progress-store";
import type { ProfileCreate } from "@/domain/storage/records";
import type {
  MemoryStoreOptions,
  MemoryStores,
} from "@/infrastructure/storage-memory/memory-stores";
import {
  exportBackup,
  exportBackupCode,
  importBackup,
  importBackupCode,
  BackupImportError,
} from "@/application/storage/backup";
import { STORAGE_USE_CASE_CONFIG } from "@/application/storage/config";
import { createDefaultProfileStats } from "@/domain/rewards/profile-stats";
import { completeLevel } from "@/application/storage/complete-level";
import { getDueItems } from "@/application/storage/get-due-items";
import {
  makeEngineSyntheticResult,
  makeSyntheticLevelResult,
  makeSyntheticItemState,
} from "./test-fixtures";

export type ContractOptions = MemoryStoreOptions;
export interface ContractStoreBundle {
  stores: { profiles: ProfileStore; progress: ProgressStore };
  persistent: boolean;
  close(): Promise<void>;
  injectCorruptRecord(
    table: Parameters<MemoryStores["injectCorruptRecord"]>[0],
    value: unknown,
  ): void | Promise<void>;
}
export type ContractFactory = (
  options?: ContractOptions,
) => Promise<ContractStoreBundle> | ContractStoreBundle;

const BASE_TIME = Date.UTC(2026, 11, 16, 12, 0, 0);
const fixedClock = (value = BASE_TIME): Clock => ({ now: () => value });
const defaultProfile: ProfileCreate = {
  id: "profile-synthetic-a",
  nickname: "آزمایشی ۱",
  avatarId: "avatar-test",
  tier: "junior",
  pin: null,
};
const asNewer = () => makeSyntheticItemState(BASE_TIME + 60_000);

async function addProfile(
  bundle: ContractStoreBundle,
  input: ProfileCreate = defaultProfile,
) {
  return bundle.stores.profiles.create(input);
}

export function runProfileStoreContract(
  name: string,
  factory: ContractFactory,
): void {
  describe(`${name} ProfileStore contract`, () => {
    it("supports list/get/create/update and cascades delete to all profile data", async () => {
      const bundle = await factory({ clock: fixedClock() });
      try {
        const created = await addProfile(bundle);
        expect(await bundle.stores.profiles.get(created.id)).toEqual(created);
        expect(await bundle.stores.profiles.list()).toHaveLength(1);
        const updated = await bundle.stores.profiles.update(created.id, {
          nickname: "بازی آزمایشی",
        });
        expect(updated?.nickname).toBe("بازی آزمایشی");

        await bundle.stores.progress.commitLevelCompletion(created.id, {
          levelResult: makeSyntheticLevelResult("level-synthetic-a", 2, 0.8),
          itemStates: [asNewer()],
          walletDelta: { xp: 20, coins: 10 },
        });
        await bundle.stores.progress.unlockAchievement(
          created.id,
          "achievement-test",
          new Date(BASE_TIME).toISOString(),
        );
        expect(await bundle.stores.profiles.delete(created.id)).toBe(true);
        expect(await bundle.stores.profiles.get(created.id)).toBeNull();
        expect(await bundle.stores.profiles.list()).toHaveLength(0);
        expect(await bundle.stores.profiles.delete(created.id)).toBe(false);

        await addProfile(bundle, { ...defaultProfile, id: created.id });
        expect(await bundle.stores.progress.getItemStates(created.id)).toEqual(
          [],
        );
        expect(
          await bundle.stores.progress.getLevelResults(created.id),
        ).toEqual([]);
        expect(
          await bundle.stores.progress.getUnlockedAchievements(created.id),
        ).toEqual([]);
        expect((await bundle.stores.progress.getWallet(created.id)).xp).toBe(0);
      } finally {
        await bundle.close();
      }
    });

    it("accepts only Persian-safe nicknames and stores PIN material opaquely", async () => {
      const bundle = await factory({ clock: fixedClock() });
      try {
        await expect(
          bundle.stores.profiles.create({
            ...defaultProfile,
            id: "email-profile",
            nickname: "test@example.com",
          }),
        ).rejects.toThrow();
        await expect(
          bundle.stores.profiles.create({
            ...defaultProfile,
            id: "url-profile",
            nickname: "https://example.invalid",
          }),
        ).rejects.toThrow();
        await expect(
          bundle.stores.profiles.create({
            ...defaultProfile,
            id: "phone-profile",
            nickname: "۱۲۳ ۴۵۶۷",
          }),
        ).rejects.toThrow();
        const profile = await bundle.stores.profiles.create({
          ...defaultProfile,
          id: "opaque-pin-profile",
          nickname: "آزمایشی‌ ۲",
          pin: { salt: "opaque-salt", hash: "opaque-hash", iterations: 5000 },
        });
        expect(profile.pin).toEqual({
          salt: "opaque-salt",
          hash: "opaque-hash",
          iterations: 5000,
        });
      } finally {
        await bundle.close();
      }
    });

    it("skips an invalid stored profile and reports the corrupt record", async () => {
      const onCorruptRecord = vi.fn();
      const bundle = await factory({ clock: fixedClock(), onCorruptRecord });
      try {
        await bundle.injectCorruptRecord("profiles", {
          id: "broken-profile",
          nickname: "not valid!",
        });
        expect(await bundle.stores.profiles.list()).toEqual([]);
        expect(onCorruptRecord).toHaveBeenCalledWith(
          "profiles",
          expect.anything(),
          expect.anything(),
        );
      } finally {
        await bundle.close();
      }
    });
  });
}

export function runProgressStoreContract(
  name: string,
  factory: ContractFactory,
): void {
  describe(`${name} ProgressStore contract`, () => {
    it("upserts by ItemKey and rejects stale writes while isolating profiles", async () => {
      const bundle = await factory({ clock: fixedClock() });
      try {
        const first = await addProfile(bundle);
        const second = await addProfile(bundle, {
          ...defaultProfile,
          id: "profile-synthetic-b",
        });
        const fresh = makeSyntheticItemState(BASE_TIME + 60_000);
        const stale = makeSyntheticItemState(BASE_TIME);
        await bundle.stores.progress.saveItemStates(first.id, [fresh]);
        await bundle.stores.progress.saveItemStates(first.id, [stale]);
        expect(
          await bundle.stores.progress.getItemStates(first.id),
        ).toHaveLength(1);
        expect(
          (await bundle.stores.progress.getItemState(first.id, fresh.key))
            ?.state.updatedAt,
        ).toBe(fresh.updatedAt);
        expect(await bundle.stores.progress.getItemStates(second.id)).toEqual(
          [],
        );
      } finally {
        await bundle.close();
      }
    });

    it("keeps the best result, breaks star ties by accuracy, and counts every attempt", async () => {
      const bundle = await factory({ clock: fixedClock() });
      try {
        const profile = await addProfile(bundle);
        const commit = (stars: number, accuracy: number) =>
          bundle.stores.progress.commitLevelCompletion(profile.id, {
            levelResult: makeSyntheticLevelResult(
              "level-synthetic-best",
              stars,
              accuracy,
            ),
            itemStates: [],
            walletDelta: { xp: 10, coins: stars * 5 },
          });
        await commit(2, 0.95);
        await commit(3, 0.7);
        await commit(3, 0.88);
        await commit(2, 0.99);
        const best = await bundle.stores.progress.getLevelResult(
          profile.id,
          "level-synthetic-best",
        );
        expect(best).toMatchObject({ stars: 3, accuracy: 0.88, attempts: 4 });
        const wallet = await bundle.stores.progress.getWallet(profile.id);
        expect(wallet).toMatchObject({ xp: 40, coins: 10 });
      } finally {
        await bundle.close();
      }
    });

    it("makes achievement unlock idempotent", async () => {
      const bundle = await factory({ clock: fixedClock() });
      try {
        const profile = await addProfile(bundle);
        const first = await bundle.stores.progress.unlockAchievement(
          profile.id,
          "achievement-one",
          new Date(BASE_TIME).toISOString(),
        );
        const second = await bundle.stores.progress.unlockAchievement(
          profile.id,
          "achievement-one",
          new Date(BASE_TIME + 1000).toISOString(),
        );
        expect(second).toEqual(first);
        expect(
          await bundle.stores.progress.getUnlockedAchievements(profile.id),
        ).toHaveLength(1);
      } finally {
        await bundle.close();
      }
    });

    it("commits level result, item states and wallet atomically on injected mid-commit failure", async () => {
      const onCommitStage = (stage: string) => {
        if (stage === "after-rewards")
          throw new Error("injected commit failure");
      };
      const bundle = await factory({
        clock: fixedClock(),
        onCommitStage: onCommitStage as MemoryStoreOptions["onCommitStage"],
      });
      try {
        const profile = await addProfile(bundle);
        await expect(
          bundle.stores.progress.commitLevelCompletion(profile.id, {
            levelResult: makeSyntheticLevelResult("level-atomic", 3, 0.95),
            itemStates: [asNewer()],
            walletDelta: { xp: 100, coins: 15 },
            achievementCoins: 10,
            stats: {
              ...(await bundle.stores.progress.getStats(profile.id)),
              completedLevels: 1,
              streakCurrent: 1,
              streakBest: 1,
              lastActiveDay: "2026-12-16",
            },
            newAchievements: ["atomic-achievement"],
          }),
        ).rejects.toThrow("injected commit failure");
        expect(await bundle.stores.progress.getItemStates(profile.id)).toEqual(
          [],
        );
        expect(
          await bundle.stores.progress.getLevelResult(
            profile.id,
            "level-atomic",
          ),
        ).toBeNull();
        expect(
          await bundle.stores.progress.getWallet(profile.id),
        ).toMatchObject({ xp: 0, coins: 0 });
        expect(
          (await bundle.stores.progress.getStats(profile.id)).completedLevels,
        ).toBe(0);
        expect(
          await bundle.stores.progress.getUnlockedAchievements(profile.id),
        ).toEqual([]);
      } finally {
        await bundle.close();
      }
    });

    it("skips an invalid stored item record and reports it", async () => {
      const onCorruptRecord = vi.fn();
      const bundle = await factory({ clock: fixedClock(), onCorruptRecord });
      try {
        const profile = await addProfile(bundle);
        await bundle.injectCorruptRecord("itemStates", {
          id: "corrupt-item",
          profileId: profile.id,
          itemKeyId: '["fictional-entity-001","identify"]',
          state: { box: -1 },
          createdAt: new Date(BASE_TIME).toISOString(),
          updatedAt: new Date(BASE_TIME).toISOString(),
          schemaVersion: 99,
        });
        expect(await bundle.stores.progress.getItemStates(profile.id)).toEqual(
          [],
        );
        expect(onCorruptRecord).toHaveBeenCalledWith(
          "itemStates",
          expect.anything(),
          expect.anything(),
        );
      } finally {
        await bundle.close();
      }
    });

    it("does not double-award achievement coins when an unlock is repeated", async () => {
      const bundle = await factory({ clock: fixedClock() });
      try {
        const profile = await addProfile(bundle);
        const input = {
          levelResult: makeSyntheticLevelResult(
            "level-achievement-coins",
            0,
            0,
          ),
          itemStates: [],
          walletDelta: { xp: 0, coins: 0 },
          achievementCoins: 10,
          newAchievements: ["achievement-coins-test"],
        };
        await bundle.stores.progress.commitLevelCompletion(profile.id, input);
        await bundle.stores.progress.commitLevelCompletion(profile.id, input);
        expect((await bundle.stores.progress.getWallet(profile.id)).coins).toBe(
          10,
        );
        expect(
          await bundle.stores.progress.getUnlockedAchievements(profile.id),
        ).toHaveLength(1);
      } finally {
        await bundle.close();
      }
    });

    it("skips invalid stats records, reports them, and keeps defaults in memory only", async () => {
      const onCorruptRecord = vi.fn();
      const bundle = await factory({ clock: fixedClock(), onCorruptRecord });
      try {
        const profile = await addProfile(bundle);
        await bundle.injectCorruptRecord("stats", {
          profileId: profile.id,
          schemaVersion: 99,
        });
        expect(
          (await bundle.stores.progress.getStats(profile.id)).completedLevels,
        ).toBe(0);
        expect(
          (await bundle.stores.progress.getStats(profile.id)).completedLevels,
        ).toBe(0);
        expect(onCorruptRecord).toHaveBeenCalledTimes(2);
        expect(onCorruptRecord).toHaveBeenCalledWith(
          "stats",
          expect.anything(),
          expect.anything(),
        );
      } finally {
        await bundle.close();
      }
    });

    it("awards engine XP on each completion and coins only on first completion", async () => {
      const bundle = await factory({ clock: fixedClock() });
      try {
        const profile = await addProfile(bundle);
        const result = makeEngineSyntheticResult(BASE_TIME);
        await completeLevel(
          { profileId: profile.id, levelId: "level-reward", result },
          {
            progressStore: bundle.stores.progress,
            clock: fixedClock(),
          },
        );
        await completeLevel(
          { profileId: profile.id, levelId: "level-reward", result },
          {
            progressStore: bundle.stores.progress,
            clock: fixedClock(),
          },
        );
        expect(
          await bundle.stores.progress.getWallet(profile.id),
        ).toMatchObject({ xp: result.xp * 2, coins: 45 });
      } finally {
        await bundle.close();
      }
    });

    it("selects due engine states through the application use case", async () => {
      const bundle = await factory({ clock: fixedClock(BASE_TIME + 1000) });
      try {
        const profile = await addProfile(bundle);
        const due = makeSyntheticItemState(BASE_TIME, 1);
        await bundle.stores.progress.saveItemStates(profile.id, [due]);
        expect(
          await getDueItems(profile.id, {
            progressStore: bundle.stores.progress,
            clock: fixedClock(BASE_TIME + 1000),
          }),
        ).toHaveLength(1);
      } finally {
        await bundle.close();
      }
    });
  });
}

export function runBackupContract(
  name: string,
  factory: ContractFactory,
): void {
  describe(`${name} backup use-case contract`, () => {
    it("round-trips JSON and backup code without importing PIN material", async () => {
      const source = await factory({ clock: fixedClock() });
      const destination = await factory({ clock: fixedClock() });
      try {
        const profile = await source.stores.profiles.create({
          ...defaultProfile,
          pin: { salt: "opaque-salt", hash: "opaque-hash", iterations: 5000 },
        });
        await source.stores.progress.commitLevelCompletion(profile.id, {
          levelResult: makeSyntheticLevelResult("level-backup", 3, 0.95),
          itemStates: [asNewer()],
          walletDelta: { xp: 42, coins: 15 },
        });
        await source.stores.progress.unlockAchievement(
          profile.id,
          "achievement-backup",
          new Date(BASE_TIME).toISOString(),
        );
        const json = await exportBackup(profile.id, {
          profileStore: source.stores.profiles,
          progressStore: source.stores.progress,
          clock: fixedClock(),
        });
        expect(JSON.parse(json).profile).not.toHaveProperty("pin");
        await importBackup(json, {
          profileStore: destination.stores.profiles,
          progressStore: destination.stores.progress,
          clock: fixedClock(),
        });
        const imported = await destination.stores.profiles.get(profile.id);
        expect(imported?.pin).toBeNull();
        expect(
          await destination.stores.progress.getLevelResult(
            profile.id,
            "level-backup",
          ),
        ).toMatchObject({ stars: 3, attempts: 1 });
        expect(
          await destination.stores.progress.getWallet(profile.id),
        ).toMatchObject({ xp: 42, coins: 15 });
        expect(
          await destination.stores.progress.getUnlockedAchievements(profile.id),
        ).toHaveLength(1);

        const code = await exportBackupCode(profile.id, {
          profileStore: source.stores.profiles,
          progressStore: source.stores.progress,
          clock: fixedClock(),
        });
        const codeDestination = await factory({ clock: fixedClock() });
        try {
          await importBackupCode(code, {
            profileStore: codeDestination.stores.profiles,
            progressStore: codeDestination.stores.progress,
            clock: fixedClock(),
          });
          expect(
            await codeDestination.stores.progress.getWallet(profile.id),
          ).toMatchObject({ xp: 42, coins: 15 });
        } finally {
          await codeDestination.close();
        }
      } finally {
        await source.close();
        await destination.close();
      }
    });

    it("merges by newer item timestamp, best level result, max wallet, and achievement union", async () => {
      const source = await factory({ clock: fixedClock() });
      const destination = await factory({ clock: fixedClock() });
      try {
        const profile = await source.stores.profiles.create(defaultProfile);
        await source.stores.progress.commitLevelCompletion(profile.id, {
          levelResult: makeSyntheticLevelResult("level-merge", 3, 0.9),
          itemStates: [makeSyntheticItemState(BASE_TIME + 2000)],
          walletDelta: { xp: 70, coins: 15 },
        });
        await source.stores.progress.unlockAchievement(
          profile.id,
          "achievement-source",
          new Date(BASE_TIME).toISOString(),
        );

        await destination.stores.profiles.create({
          ...defaultProfile,
          pin: { salt: "local", hash: "keep-me", iterations: 10 },
        });
        await destination.stores.progress.commitLevelCompletion(profile.id, {
          levelResult: makeSyntheticLevelResult("level-merge", 2, 0.99),
          itemStates: [makeSyntheticItemState(BASE_TIME + 1000)],
          walletDelta: { xp: 100, coins: 0 },
        });
        await destination.stores.progress.unlockAchievement(
          profile.id,
          "achievement-local",
          new Date(BASE_TIME + 1000).toISOString(),
        );
        const json = await exportBackup(profile.id, {
          profileStore: source.stores.profiles,
          progressStore: source.stores.progress,
          clock: fixedClock(),
        });
        await importBackup(json, {
          profileStore: destination.stores.profiles,
          progressStore: destination.stores.progress,
          clock: fixedClock(),
        });

        expect(
          (await destination.stores.profiles.get(profile.id))?.pin?.hash,
        ).toBe("keep-me");
        expect(
          await destination.stores.progress.getLevelResult(
            profile.id,
            "level-merge",
          ),
        ).toMatchObject({ stars: 3, accuracy: 0.9, attempts: 1 });
        expect(
          await destination.stores.progress.getWallet(profile.id),
        ).toMatchObject({ xp: 100, coins: 15 });
        expect(
          await destination.stores.progress.getUnlockedAchievements(profile.id),
        ).toHaveLength(2);
        expect(
          (await destination.stores.progress.getItemStates(profile.id))[0]
            ?.state.updatedAt,
        ).toBe(BASE_TIME + 2000);
      } finally {
        await source.close();
        await destination.close();
      }
    });

    it("imports V1 backups as default V2 stats without importing PIN material", async () => {
      const source = await factory({ clock: fixedClock() });
      const destination = await factory({ clock: fixedClock() });
      try {
        const profile = await source.stores.profiles.create({
          ...defaultProfile,
          pin: { salt: "opaque-salt", hash: "opaque-hash", iterations: 5000 },
        });
        const backup = JSON.parse(
          await exportBackup(profile.id, {
            profileStore: source.stores.profiles,
            progressStore: source.stores.progress,
            clock: fixedClock(),
          }),
        ) as Record<string, unknown>;
        delete backup.stats;
        backup.version = 1;
        await importBackup(JSON.stringify(backup), {
          profileStore: destination.stores.profiles,
          progressStore: destination.stores.progress,
          clock: fixedClock(),
        });
        expect(
          (await destination.stores.profiles.get(profile.id))?.pin,
        ).toBeNull();
        expect(
          await destination.stores.progress.getStats(profile.id),
        ).toMatchObject({
          completedLevels: 0,
          lastActiveDay: null,
          profileId: profile.id,
        });
      } finally {
        await source.close();
        await destination.close();
      }
    });

    it("merges stats counters by max and active streak by latest local day", async () => {
      const source = await factory({ clock: fixedClock() });
      const destination = await factory({ clock: fixedClock() });
      try {
        const profile = await source.stores.profiles.create(defaultProfile);
        const base = createDefaultProfileStats(
          profile.id,
          new Date(BASE_TIME).toISOString(),
        );
        await source.stores.progress.commitLevelCompletion(profile.id, {
          levelResult: makeSyntheticLevelResult("level-stats-merge", 1, 0.5),
          itemStates: [],
          walletDelta: { xp: 0, coins: 0 },
          stats: {
            ...base,
            completedLevels: 5,
            answersTotal: 30,
            answersCorrect: 25,
            bestCorrectRun: 10,
            correctRunCurrent: 4,
            noHintLevels: 7,
            successfulDueReviews: 100,
            streakCurrent: 2,
            streakBest: 10,
            lastActiveDay: "2026-12-18",
          },
          newAchievements: [],
        });
        await destination.stores.profiles.create(defaultProfile);
        const current = {
          ...base,
          completedLevels: 8,
          answersTotal: 20,
          answersCorrect: 15,
          bestCorrectRun: 6,
          correctRunCurrent: 3,
          noHintLevels: 3,
          successfulDueReviews: 40,
          streakCurrent: 4,
          streakBest: 6,
          lastActiveDay: "2026-12-17",
        };
        await destination.stores.progress.commitLevelCompletion(profile.id, {
          levelResult: makeSyntheticLevelResult("level-local-stats", 1, 0.5),
          itemStates: [],
          walletDelta: { xp: 0, coins: 0 },
          stats: current,
          newAchievements: [],
        });
        await importBackup(
          await exportBackup(profile.id, {
            profileStore: source.stores.profiles,
            progressStore: source.stores.progress,
            clock: fixedClock(),
          }),
          {
            profileStore: destination.stores.profiles,
            progressStore: destination.stores.progress,
            clock: fixedClock(),
          },
        );
        expect(
          await destination.stores.progress.getStats(profile.id),
        ).toMatchObject({
          completedLevels: 8,
          answersTotal: 30,
          answersCorrect: 25,
          bestCorrectRun: 10,
          noHintLevels: 7,
          successfulDueReviews: 100,
          lastActiveDay: "2026-12-18",
          streakCurrent: 2,
          streakBest: 10,
        });
      } finally {
        await source.close();
        await destination.close();
      }
    });

    it("rejects oversized, tampered, invalid, or PIN-bearing backups before any write", async () => {
      const destination = await factory({ clock: fixedClock() });
      try {
        const deps = {
          profileStore: destination.stores.profiles,
          progressStore: destination.stores.progress,
          clock: fixedClock(),
        };
        const profileId = "hostile-profile";
        const hostile = {
          version: 1,
          profile: {
            id: profileId,
            nickname: "آزمایشی ۲",
            avatarId: "avatar-test",
            tier: "junior",
            createdAt: new Date(BASE_TIME).toISOString(),
            updatedAt: new Date(BASE_TIME).toISOString(),
            schemaVersion: 1,
            pin: { salt: "secret", hash: "hash", iterations: 1 },
          },
          itemStates: [],
          levelResults: [],
          wallet: {
            id: profileId,
            profileId,
            xp: 0,
            coins: 0,
            createdAt: new Date(BASE_TIME).toISOString(),
            updatedAt: new Date(BASE_TIME).toISOString(),
            schemaVersion: 1,
          },
          achievements: [],
          exportedAt: new Date(BASE_TIME).toISOString(),
        };
        await expect(
          importBackup(JSON.stringify(hostile), deps),
        ).rejects.toBeInstanceOf(BackupImportError);
        await expect(
          importBackup(
            "x".repeat(STORAGE_USE_CASE_CONFIG.maxBackupJsonBytes + 1),
            deps,
          ),
        ).rejects.toBeInstanceOf(BackupImportError);
        const source = await factory({ clock: fixedClock() });
        try {
          const safeProfile = await addProfile(source, {
            ...defaultProfile,
            id: "tamper-source-profile",
          });
          const validCode = await exportBackupCode(safeProfile.id, {
            profileStore: source.stores.profiles,
            progressStore: source.stores.progress,
            clock: fixedClock(),
          });
          const tamperedCode = `${validCode.startsWith("A") ? "B" : "A"}${validCode.slice(1)}`;
          await expect(
            importBackupCode(tamperedCode, deps),
          ).rejects.toBeInstanceOf(BackupImportError);
        } finally {
          await source.close();
        }
        const invalid = {
          ...hostile,
          profile: { ...hostile.profile, pin: undefined, tier: "unknown" },
        };
        await expect(
          importBackup(JSON.stringify(invalid), deps),
        ).rejects.toBeInstanceOf(BackupImportError);
        await expect(
          importBackupCode("not*base64url", deps),
        ).rejects.toBeInstanceOf(BackupImportError);
        expect(await destination.stores.profiles.list()).toEqual([]);
      } finally {
        await destination.close();
      }
    });
  });
}
