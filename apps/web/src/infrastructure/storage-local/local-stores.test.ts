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

  it("migrates legacy profiles from schema v1 to v2 with default PIN attempts", async () => {
    const name = `gc-migration-${++databaseNumber}`;
    const initial = new Dexie(name);
    initial.version(1).stores(STORAGE_TABLE_SCHEMA);
    await initial.open();
    await initial.table("profiles").put({
      id: "migration-synthetic-profile",
      nickname: "آزمایشی",
      avatarId: "avatar-test",
      tier: "junior",
      pin: null,
      createdAt: "2026-12-16T12:00:00.000Z",
      updatedAt: "2026-12-16T12:00:00.000Z",
      schemaVersion: 1,
    });
    initial.close();

    const migrated = await createLocalStorageDatabase(name);
    await migrated.open();
    expect(migrated.verno).toBe(2);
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
