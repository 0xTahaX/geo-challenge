import { describe, expect, it } from "vitest";
import { createMemoryStores } from "./memory-stores";
import {
  runProfileStoreContract,
  runProgressStoreContract,
  runBackupContract,
} from "../storage-contracts/store-contracts";

runProfileStoreContract("memory", async (options) =>
  createMemoryStores(options),
);
runProgressStoreContract("memory", async (options) =>
  createMemoryStores(options),
);
runBackupContract("memory", async (options) => createMemoryStores(options));

describe("memory storage factory", () => {
  it("identifies itself as non-persistent", async () => {
    const storage = createMemoryStores();
    expect(storage.persistent).toBe(false);
    await storage.close();
  });
});
