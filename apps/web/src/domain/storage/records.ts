import { z } from "zod";
import {
  profileStatsSchema,
  type ProfileStats,
} from "../rewards/profile-stats";
import {
  itemKeyId,
  itemStateSchema,
  tierSchema,
  type ItemKey,
  type ItemState,
  type Tier,
} from "../game/model";

export const RECORD_SCHEMA_VERSION = 1 as const;
export const PROFILE_SCHEMA_VERSION = 2 as const;
export const isoTimestampSchema = z.iso.datetime();

export const pinAttemptsSchema = z.strictObject({
  failures: z.number().int().nonnegative(),
  lockedUntil: isoTimestampSchema.nullable(),
});
export type PinAttempts = z.infer<typeof pinAttemptsSchema>;
export const EMPTY_PIN_ATTEMPTS: PinAttempts = {
  failures: 0,
  lockedUntil: null,
};

const persianNicknameCharacters =
  /^[\u0621-\u063A\u0641-\u064A\u067E\u0686\u0698\u06A9\u06AF\u06CC\u06BE\u06C0\u06C1\u06F0-\u06F9\u0660-\u0669 \u200c]+$/u;
export const nicknameSchema = z
  .string()
  .refine(
    (value) =>
      Array.from(value).length >= 1 &&
      Array.from(value).length <= 24 &&
      value.trim().length > 0,
    {
      message: "Nickname must contain 1 to 24 characters.",
    },
  )
  .refine((value) => persianNicknameCharacters.test(value), {
    message:
      "Nickname may contain only Persian letters, digits, spaces, and ZWNJ.",
  })
  .refine(
    (value) =>
      !/[\u06F0-\u06F9\u0660-\u0669]{7,}/u.test(
        value.replace(/[ \u200c]/gu, ""),
      ),
    {
      message: "Nickname must not contain phone-like digit runs.",
    },
  );

export const opaquePinSchema = z.strictObject({
  salt: z.string().min(1).max(256),
  hash: z.string().min(1).max(512),
  iterations: z.number().int().positive().max(10_000_000),
  /** Optional only for GC-P2-002 opaque legacy records; new hashes always include it. */
  algorithm: z.literal("PBKDF2-HMAC-SHA-256").optional(),
});
export type OpaquePin = z.infer<typeof opaquePinSchema>;

export const profileSchema = z.strictObject({
  id: z.string().min(1).max(128),
  nickname: nicknameSchema,
  avatarId: z.string().min(1).max(128),
  tier: tierSchema,
  pin: opaquePinSchema.nullable(),
  pinAttempts: pinAttemptsSchema,
  createdAt: isoTimestampSchema,
  updatedAt: isoTimestampSchema,
  schemaVersion: z.literal(PROFILE_SCHEMA_VERSION),
});
export type Profile = z.infer<typeof profileSchema>;

export const profileCreateSchema = z.strictObject({
  id: z.string().min(1).max(128).optional(),
  nickname: nicknameSchema,
  avatarId: z.string().min(1).max(128),
  tier: tierSchema,
  pin: opaquePinSchema.nullable().default(null),
  pinAttempts: pinAttemptsSchema.default(EMPTY_PIN_ATTEMPTS),
  createdAt: isoTimestampSchema.optional(),
  updatedAt: isoTimestampSchema.optional(),
});
export type ProfileCreate = z.input<typeof profileCreateSchema>;

export const profileUpdateSchema = z
  .strictObject({
    nickname: nicknameSchema.optional(),
    avatarId: z.string().min(1).max(128).optional(),
    tier: tierSchema.optional(),
    pin: opaquePinSchema.nullable().optional(),
    pinAttempts: pinAttemptsSchema.optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: "At least one profile field must be updated.",
  });
export type ProfileUpdate = z.infer<typeof profileUpdateSchema>;

export const storedItemStateSchema = z
  .strictObject({
    id: z.string().min(1).max(128),
    profileId: z.string().min(1).max(128),
    itemKeyId: z.string().min(1).max(256),
    state: itemStateSchema,
    createdAt: isoTimestampSchema,
    updatedAt: isoTimestampSchema,
    schemaVersion: z.literal(RECORD_SCHEMA_VERSION),
  })
  .superRefine((record, context) => {
    if (record.itemKeyId !== itemKeyId(record.state.key)) {
      context.addIssue({
        code: "custom",
        path: ["itemKeyId"],
        message: "Stored item key does not match the engine item key.",
      });
    }
  });
export type StoredItemState = z.infer<typeof storedItemStateSchema>;

export const levelMetricsSchema = z.strictObject({
  stars: z.number().int().min(0).max(3),
  xp: z.number().int().nonnegative(),
  accuracy: z.number().finite().min(0).max(1),
  hintsUsed: z.number().int().nonnegative(),
  mistakes: z.number().int().nonnegative(),
});
export type LevelMetrics = z.infer<typeof levelMetricsSchema>;

export const levelResultSchema = z.strictObject({
  id: z.string().min(1).max(128),
  profileId: z.string().min(1).max(128),
  levelId: z.string().min(1).max(128),
  ...levelMetricsSchema.shape,
  completedAt: isoTimestampSchema,
  attempts: z.number().int().positive(),
  createdAt: isoTimestampSchema,
  updatedAt: isoTimestampSchema,
  schemaVersion: z.literal(RECORD_SCHEMA_VERSION),
});
export type LevelResult = z.infer<typeof levelResultSchema>;

export const levelResultInputSchema = z.strictObject({
  levelId: z.string().min(1).max(128),
  ...levelMetricsSchema.shape,
  completedAt: isoTimestampSchema,
});
export type LevelResultInput = z.infer<typeof levelResultInputSchema>;

export const walletSchema = z.strictObject({
  id: z.string().min(1).max(128),
  profileId: z.string().min(1).max(128),
  xp: z.number().int().nonnegative(),
  coins: z.number().int().nonnegative(),
  createdAt: isoTimestampSchema,
  updatedAt: isoTimestampSchema,
  schemaVersion: z.literal(RECORD_SCHEMA_VERSION),
});
export type Wallet = z.infer<typeof walletSchema>;

export const walletDeltaSchema = z.strictObject({
  xp: z.number().int().nonnegative(),
  coins: z.number().int().nonnegative(),
});
export type WalletDelta = z.infer<typeof walletDeltaSchema>;

export const achievementUnlockSchema = z.strictObject({
  id: z.string().min(1).max(128),
  profileId: z.string().min(1).max(128),
  achievementId: z.string().min(1).max(128),
  unlockedAt: isoTimestampSchema,
  createdAt: isoTimestampSchema,
  updatedAt: isoTimestampSchema,
  schemaVersion: z.literal(RECORD_SCHEMA_VERSION),
});
export type AchievementUnlock = z.infer<typeof achievementUnlockSchema>;

export const profileBackupSchema = profileSchema.omit({ pin: true });
export const storedProfileStatsSchema = profileStatsSchema;
export type StoredProfileStats = ProfileStats;
export type ProfileBackup = z.infer<typeof profileBackupSchema>;

export const backupV1Schema = z
  .strictObject({
    version: z.literal(1),
    profile: profileBackupSchema,
    itemStates: z.array(storedItemStateSchema).max(20_000),
    levelResults: z.array(levelResultSchema).max(10_000),
    wallet: walletSchema,
    achievements: z.array(achievementUnlockSchema).max(10_000),
    exportedAt: isoTimestampSchema,
  })
  .superRefine((backup, context) => {
    const profileId = backup.profile.id;
    if (backup.wallet.profileId !== profileId) {
      context.addIssue({
        code: "custom",
        path: ["wallet"],
        message: "Wallet profile mismatch.",
      });
    }
    for (const [field, records] of [
      ["itemStates", backup.itemStates],
      ["levelResults", backup.levelResults],
      ["achievements", backup.achievements],
    ] as const) {
      records.forEach((record, index) => {
        if (record.profileId !== profileId) {
          context.addIssue({
            code: "custom",
            path: [field, index, "profileId"],
            message: "Backup record profile mismatch.",
          });
        }
      });
    }
    const itemKeys = backup.itemStates.map(({ itemKeyId: key }) => key);
    if (new Set(itemKeys).size !== itemKeys.length) {
      context.addIssue({
        code: "custom",
        path: ["itemStates"],
        message: "Duplicate item keys.",
      });
    }
    const levels = backup.levelResults.map(({ levelId }) => levelId);
    if (new Set(levels).size !== levels.length) {
      context.addIssue({
        code: "custom",
        path: ["levelResults"],
        message: "Duplicate level results.",
      });
    }
    const achievements = backup.achievements.map(
      ({ achievementId }) => achievementId,
    );
    if (new Set(achievements).size !== achievements.length) {
      context.addIssue({
        code: "custom",
        path: ["achievements"],
        message: "Duplicate achievements.",
      });
    }
  });
export type BackupV1 = z.infer<typeof backupV1Schema>;
export const backupV2Schema = z
  .strictObject({
    ...backupV1Schema.shape,
    version: z.literal(2),
    stats: storedProfileStatsSchema,
  })
  .superRefine((backup, context) => {
    if (backup.stats.profileId !== backup.profile.id)
      context.addIssue({
        code: "custom",
        path: ["stats", "profileId"],
        message: "Stats profile mismatch.",
      });
  });
export type BackupV2 = z.infer<typeof backupV2Schema>;

export type StoredItemKey = ItemKey;
export type StoredEngineItemState = ItemState;
export type StoredTier = Tier;
