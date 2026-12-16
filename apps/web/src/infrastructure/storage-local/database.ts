import Dexie, { type Table } from "dexie";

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
    this.version(1).stores(STORAGE_TABLE_SCHEMA);
  }
}

/** Helper used by the migration test and future upgrades; production currently opens v1. */
export function registerNoopVersion2Migration(database: Dexie): void {
  database.version(1).stores(STORAGE_TABLE_SCHEMA);
  database
    .version(2)
    .stores(STORAGE_TABLE_SCHEMA)
    .upgrade(async () => {
      // No persisted shape changes yet. Add explicit transforms here for schema v2.
    });
}
