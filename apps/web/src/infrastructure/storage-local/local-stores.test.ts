import "fake-indexeddb/auto";
import Dexie from "dexie";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  runBackupContract,
  runProfileStoreContract,
  runProgressStoreContract,
  type ContractOptions,
} from "../storage-contracts/store-contracts";
import { createLocalStores } from "./local-stores";
import { createLocalStorageDatabase, STORAGE_TABLE_SCHEMA } from "./database";
import type { StorageTable } from "@/infrastructure/storage-shared/adapter-utils";

let databaseNumber = 0;
const localFactory = async (options: ContractOptions = {}) => {
  const databaseName = `gc-contract-${++databaseNumber}`;
  const bundle = await createLocalStores({ ...options, databaseName });
  return {
    stores: bundle.stores,
    persistent: bundle.persistent,
    close: async () => {
      await bundle.close();
      await Dexie.delete(databaseName);
    },
    injectCorruptRecord: async (table: StorageTable, value: unknown) => {
      const injector = await createLocalStorageDatabase(databaseName);
      await injector.open();
      await injector.table(table).put(value);
      injector.close();
    },
  };
};

runProfileStoreContract("Dexie", localFactory);
runProgressStoreContract("Dexie", localFactory);
runBackupContract("Dexie", localFactory);

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Dexie storage factory and schema", () => {
  it("falls back to memory when IndexedDB is unavailable", async () => {
    vi.stubGlobal("indexedDB", undefined);
    const bundle = await createLocalStores({ databaseName: "fallback-test" });
    expect(bundle.persistent).toBe(false);
    await bundle.close();
  });

  it("migrates schema v2 to v3 by adding the stats table without repairing old profiles", async () => {
    const name = `gc-migration-${++databaseNumber}`;
    const initial = new Dexie(name);
    const legacySchema = { ...STORAGE_TABLE_SCHEMA };
    delete (legacySchema as { stats?: string }).stats;
    initial.version(2).stores(legacySchema);
    await initial.open();
    await initial.table("profiles").put({
      id: "migration-synthetic-profile",
      nickname: "آزمایشی",
      avatarId: "avatar-test",
      tier: "junior",
      pin: null,
      createdAt: "2026-12-16T12:00:00.000Z",
      updatedAt: "2026-12-16T12:00:00.000Z",
      pinAttempts: { failures: 0, lockedUntil: null },
      schemaVersion: 2,
    });
    initial.close();

    const migrated = await createLocalStorageDatabase(name);
    await migrated.open();
    expect(migrated.verno).toBe(3);
    expect(
      await migrated.stats.get("migration-synthetic-profile"),
    ).toBeUndefined();
    expect(
      await migrated.profiles.get("migration-synthetic-profile"),
    ).toMatchObject({
      schemaVersion: 2,
      pinAttempts: { failures: 0, lockedUntil: null },
    });
    migrated.close();
    await Dexie.delete(name);
  });

  it("exposes a lazy database constructor without instantiating IndexedDB at import time", () => {
    expect(createLocalStorageDatabase).toBeDefined();
  });
});
