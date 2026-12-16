import Dexie, { type Table } from "dexie";
import {
  EMPTY_PIN_ATTEMPTS,
  PROFILE_SCHEMA_VERSION,
  type PinAttempts,
} from "@/domain/storage/records";

export const STORAGE_TABLE_SCHEMA = {
  profiles: "id, createdAt, updatedAt",
  itemStates: "id, profileId, itemKeyId, &[profileId+itemKeyId], updatedAt",
  levelResults: "id, profileId, levelId, &[profileId+levelId]",
  wallets: "profileId, id",
  achievements: "id, profileId, achievementId, &[profileId+achievementId]",
} as const;

export class LocalStorageDatabase extends Dexie {
  profiles!: Table<unknown, string>;
  itemStates!: Table<unknown, string>;
  levelResults!: Table<unknown, string>;
  wallets!: Table<unknown, string>;
  achievements!: Table<unknown, string>;

  constructor(name: string) {
    super(name);
    registerProfileVersion2Migration(this);
  }
}

/** Adds the v2 profile lockout state while leaving all progress tables unchanged. */
export function registerProfileVersion2Migration(database: Dexie): void {
  database.version(1).stores(STORAGE_TABLE_SCHEMA);
  database
    .version(2)
    .stores(STORAGE_TABLE_SCHEMA)
    .upgrade(async (transaction) => {
      await transaction
        .table("profiles")
        .toCollection()
        .modify((record: unknown) => {
          if (typeof record !== "object" || record === null) return;
          const profile = record as Record<string, unknown>;
          const attempts = profile.pinAttempts;
          const validAttempts =
            typeof attempts === "object" &&
            attempts !== null &&
            "failures" in attempts &&
            typeof attempts.failures === "number" &&
            "lockedUntil" in attempts &&
            (typeof attempts.lockedUntil === "string" ||
              attempts.lockedUntil === null);
          profile.pinAttempts = validAttempts
            ? (attempts as PinAttempts)
            : EMPTY_PIN_ATTEMPTS;
          profile.schemaVersion = PROFILE_SCHEMA_VERSION;
        });
    });
}
