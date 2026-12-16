import { z } from "zod";
import type { Clock, IdGenerator } from "@/domain/ports";
import {
  achievementUnlockSchema,
  levelResultSchema,
  profileSchema,
  PROFILE_SCHEMA_VERSION,
  EMPTY_PIN_ATTEMPTS,
  storedItemStateSchema,
  storedProfileStatsSchema,
  walletSchema,
  type AchievementUnlock,
  type LevelResult,
  type LevelResultInput,
  type Profile,
  type ProfileCreate,
  type StoredItemState,
  type StoredProfileStats,
  type Wallet,
} from "@/domain/storage/records";
import {
  itemKeyId,
  itemStateSchema,
  type ItemState,
} from "@/domain/game/model";

export type StorageTable =
  | "profiles"
  | "itemStates"
  | "levelResults"
  | "wallets"
  | "achievements"
  | "stats";

export type CorruptRecordHandler = (
  table: StorageTable,
  value: unknown,
  error: z.ZodError,
) => void;

export function parseStatsRecord(
  value: unknown,
  profileId: string,
  onCorruptRecord?: CorruptRecordHandler,
): StoredProfileStats | null {
  const parsed = storedProfileStatsSchema.safeParse(value);
  if (parsed.success && parsed.data.profileId === profileId) return parsed.data;
  const error = parsed.success
    ? new z.ZodError([
        {
          code: "custom",
          path: ["profileId"],
          message: "Stored stats profile mismatch.",
        },
      ])
    : parsed.error;
  onCorruptRecord?.("stats", value, error);
  return null;
}

export type CommitStage =
  "after-item-states" | "after-level-result" | "after-wallet" | "after-rewards";
export type CommitStageHook = (stage: CommitStage) => void;

export interface StorageDependencies {
  clock: Clock;
  idGenerator: IdGenerator;
  onCorruptRecord?: CorruptRecordHandler;
  onCommitStage?: CommitStageHook;
}

export const systemClock: Clock = { now: () => Date.now() };
export const uuidGenerator: IdGenerator = {
  generate: () => globalThis.crypto.randomUUID(),
};

export function timestampFromClock(clock: Clock): string {
  const value = clock.now();
  if (!Number.isFinite(value) || value < 0 || value > 8.64e15) {
    throw new Error("Clock returned an invalid epoch timestamp.");
  }
  return new Date(value).toISOString();
}

export function safeParseRecord<T>(
  schema: z.ZodType<T>,
  table: StorageTable,
  value: unknown,
  callback?: CorruptRecordHandler,
): T | null {
  const parsed = schema.safeParse(value);
  if (parsed.success) return parsed.data;
  try {
    callback?.(table, value, parsed.error);
  } catch {
    // Corruption reporting is best-effort and must not escape a read operation.
  }
  return null;
}

export function parseProfile(value: unknown, callback?: CorruptRecordHandler) {
  return safeParseRecord(profileSchema, "profiles", value, callback);
}

export function parseItemRecord(
  value: unknown,
  callback?: CorruptRecordHandler,
) {
  return safeParseRecord(storedItemStateSchema, "itemStates", value, callback);
}

export function parseLevelResult(
  value: unknown,
  callback?: CorruptRecordHandler,
) {
  return safeParseRecord(levelResultSchema, "levelResults", value, callback);
}

export function parseWallet(value: unknown, callback?: CorruptRecordHandler) {
  return safeParseRecord(walletSchema, "wallets", value, callback);
}

export function parseAchievement(
  value: unknown,
  callback?: CorruptRecordHandler,
) {
  return safeParseRecord(
    achievementUnlockSchema,
    "achievements",
    value,
    callback,
  );
}

export function parseCreateProfile(
  input: ProfileCreate,
): Pick<Profile, "nickname" | "avatarId" | "tier" | "pin" | "pinAttempts"> &
  Partial<Pick<Profile, "id" | "createdAt" | "updatedAt">> {
  return z
    .strictObject({
      id: profileSchema.shape.id.optional(),
      nickname: profileSchema.shape.nickname,
      avatarId: profileSchema.shape.avatarId,
      tier: profileSchema.shape.tier,
      pin: profileSchema.shape.pin.default(null),
      pinAttempts: profileSchema.shape.pinAttempts.default(EMPTY_PIN_ATTEMPTS),
      createdAt: profileSchema.shape.createdAt.optional(),
      updatedAt: profileSchema.shape.updatedAt.optional(),
    })
    .parse(input);
}

export function makeProfile(
  input: ProfileCreate,
  deps: StorageDependencies,
): Profile {
  const parsed = parseCreateProfile(input);
  const now = timestampFromClock(deps.clock);
  return profileSchema.parse({
    id: parsed.id ?? deps.idGenerator.generate(),
    nickname: parsed.nickname,
    avatarId: parsed.avatarId,
    tier: parsed.tier,
    pin: parsed.pin,
    pinAttempts: parsed.pinAttempts,
    createdAt: parsed.createdAt ?? now,
    updatedAt: parsed.updatedAt ?? now,
    schemaVersion: PROFILE_SCHEMA_VERSION,
  });
}

export function makeItemRecord(
  profileId: string,
  state: ItemState,
  existing: StoredItemState | null,
  deps: StorageDependencies,
): StoredItemState {
  const parsedState = itemStateSchema.parse(state);
  const updatedAtMs = parsedState.updatedAt;
  if (updatedAtMs > 8.64e15)
    throw new Error("Item state timestamp is out of range.");
  const updatedAt = new Date(updatedAtMs).toISOString();
  return storedItemStateSchema.parse({
    id: existing?.id ?? deps.idGenerator.generate(),
    profileId,
    itemKeyId: itemKeyId(parsedState.key),
    state: parsedState,
    createdAt: existing?.createdAt ?? updatedAt,
    updatedAt,
    schemaVersion: 1,
  });
}

export function isNewerOrEqual(incoming: string, existing: string): boolean {
  // ISO timestamps are validated as UTC Z timestamps with fixed-width components.
  return incoming >= existing;
}

export function chooseBestLevelResult(
  existing: LevelResult | null,
  incoming: LevelResultInput,
  profileId: string,
  deps: StorageDependencies,
  attempts: number,
): LevelResult {
  const now = timestampFromClock(deps.clock);
  const incomingWins =
    existing === null ||
    incoming.stars > existing.stars ||
    (incoming.stars === existing.stars &&
      incoming.accuracy > existing.accuracy);
  const selected = existing && !incomingWins ? existing : incoming;
  return levelResultSchema.parse({
    id: existing?.id ?? deps.idGenerator.generate(),
    profileId,
    levelId: incoming.levelId,
    stars: selected.stars,
    xp: selected.xp,
    accuracy: selected.accuracy,
    hintsUsed: selected.hintsUsed,
    mistakes: selected.mistakes,
    completedAt: selected.completedAt,
    attempts,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
    schemaVersion: 1,
  });
}

export function makeWallet(
  profileId: string,
  deps: StorageDependencies,
  previous?: Wallet | null,
): Wallet {
  const now = timestampFromClock(deps.clock);
  return walletSchema.parse({
    id: previous?.id ?? deps.idGenerator.generate(),
    profileId,
    xp: previous?.xp ?? 0,
    coins: previous?.coins ?? 0,
    createdAt: previous?.createdAt ?? now,
    updatedAt: now,
    schemaVersion: 1,
  });
}

export function makeAchievement(
  profileId: string,
  achievementId: string,
  unlockedAt: string,
  deps: StorageDependencies,
): AchievementUnlock {
  const now = timestampFromClock(deps.clock);
  return achievementUnlockSchema.parse({
    id: deps.idGenerator.generate(),
    profileId,
    achievementId,
    unlockedAt,
    createdAt: now,
    updatedAt: now,
    schemaVersion: 1,
  });
}
