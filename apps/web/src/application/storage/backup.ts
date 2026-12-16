import { z } from "zod";
import type { Clock } from "@/domain/ports";
import type { ProfileStore } from "@/domain/ports/profile-store";
import type { ProgressStore } from "@/domain/ports/progress-store";
import {
  backupV1Schema,
  backupV2Schema,
  profileBackupSchema,
  type BackupV2,
} from "@/domain/storage/records";
import { STORAGE_USE_CASE_CONFIG } from "./config";
import { createDefaultProfileStats } from "@/domain/rewards/profile-stats";

export class BackupImportError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BackupImportError";
  }
}

export interface BackupDependencies {
  profileStore: ProfileStore;
  progressStore: ProgressStore;
  clock: Clock;
}

function assertJsonSize(json: string): void {
  if (
    new TextEncoder().encode(json).byteLength >
    STORAGE_USE_CASE_CONFIG.maxBackupJsonBytes
  ) {
    throw new BackupImportError("Backup exceeds the 256 KiB JSON size limit.");
  }
}

export async function exportBackup(
  profileId: string,
  dependencies: BackupDependencies,
): Promise<string> {
  const profile = await dependencies.profileStore.get(profileId);
  if (!profile) throw new Error(`Profile not found: ${profileId}`);
  const [itemStates, levelResults, wallet, achievements, stats] =
    await Promise.all([
      dependencies.progressStore.getItemStates(profileId),
      dependencies.progressStore.getLevelResults(profileId),
      dependencies.progressStore.getWallet(profileId),
      dependencies.progressStore.getUnlockedAchievements(profileId),
      dependencies.progressStore.getStats(profileId),
    ]);
  const backup: BackupV2 = backupV2Schema.parse({
    version: 2,
    profile: profileBackupSchema.parse({
      id: profile.id,
      nickname: profile.nickname,
      avatarId: profile.avatarId,
      tier: profile.tier,
      pinAttempts: profile.pinAttempts,
      createdAt: profile.createdAt,
      updatedAt: profile.updatedAt,
      schemaVersion: profile.schemaVersion,
    }),
    itemStates,
    levelResults,
    wallet,
    achievements,
    stats,
    exportedAt: new Date(dependencies.clock.now()).toISOString(),
  });
  const json = JSON.stringify(backup);
  assertJsonSize(json);
  return json;
}

function parseBackupJson(json: string): BackupV2 {
  assertJsonSize(json);
  let input: unknown;
  try {
    input = JSON.parse(json);
  } catch {
    throw new BackupImportError("Backup is not valid JSON.");
  }
  const current = backupV2Schema.safeParse(input);
  if (current.success) return current.data;
  const legacy = backupV1Schema.safeParse(input);
  if (!legacy.success)
    throw new BackupImportError("Backup failed schema validation.");
  return backupV2Schema.parse({
    ...legacy.data,
    version: 2,
    stats: createDefaultProfileStats(
      legacy.data.profile.id,
      legacy.data.exportedAt,
    ),
  });
}

export async function importBackup(
  json: string,
  dependencies: BackupDependencies,
): Promise<void> {
  if (typeof json !== "string")
    throw new BackupImportError("Backup must be a JSON string.");
  // Parse and validate the complete payload before making any port call that writes.
  const backup = parseBackupJson(json);
  const existing = await dependencies.profileStore.get(backup.profile.id);
  if (!existing) {
    await dependencies.profileStore.create({
      id: backup.profile.id,
      nickname: backup.profile.nickname,
      avatarId: backup.profile.avatarId,
      tier: backup.profile.tier,
      pin: null,
      pinAttempts: backup.profile.pinAttempts,
      createdAt: backup.profile.createdAt,
      updatedAt: backup.profile.updatedAt,
    });
  }
  await dependencies.progressStore.mergeBackupProgress(backup.profile.id, {
    itemStates: backup.itemStates,
    levelResults: backup.levelResults,
    wallet: { xp: backup.wallet.xp, coins: backup.wallet.coins },
    achievements: backup.achievements,
    stats: backup.stats,
  });
}

const BASE64URL =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

function encodeBase64Url(bytes: Uint8Array): string {
  let output = "";
  for (let index = 0; index < bytes.length; index += 3) {
    const first = bytes[index] ?? 0;
    const second = bytes[index + 1];
    const third = bytes[index + 2];
    const packed = (first << 16) | ((second ?? 0) << 8) | (third ?? 0);
    output += BASE64URL[(packed >>> 18) & 63];
    output += BASE64URL[(packed >>> 12) & 63];
    if (second !== undefined) output += BASE64URL[(packed >>> 6) & 63];
    if (third !== undefined) output += BASE64URL[packed & 63];
  }
  return output;
}

function decodeBase64Url(code: string): Uint8Array {
  if (!/^[A-Za-z0-9_-]+$/u.test(code) || code.length % 4 === 1) {
    throw new BackupImportError("Backup code has invalid base64url encoding.");
  }
  const bytes: number[] = [];
  let accumulator = 0;
  let bits = 0;
  for (const character of code) {
    const value = BASE64URL.indexOf(character);
    if (value < 0)
      throw new BackupImportError(
        "Backup code has invalid base64url encoding.",
      );
    accumulator = (accumulator << 6) | value;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((accumulator >>> bits) & 0xff);
      accumulator &= (1 << bits) - 1;
    }
  }
  if (accumulator !== 0)
    throw new BackupImportError("Backup code is not canonical base64url.");
  if (bytes.length > STORAGE_USE_CASE_CONFIG.maxBackupJsonBytes) {
    throw new BackupImportError("Backup exceeds the 256 KiB JSON size limit.");
  }
  return Uint8Array.from(bytes);
}

export async function exportBackupCode(
  profileId: string,
  dependencies: BackupDependencies,
): Promise<string> {
  const json = await exportBackup(profileId, dependencies);
  return encodeBase64Url(new TextEncoder().encode(json));
}

export async function importBackupCode(
  code: string,
  dependencies: BackupDependencies,
): Promise<void> {
  if (typeof code !== "string")
    throw new BackupImportError("Backup code must be a string.");
  const maximumEncodedLength = Math.ceil(
    (STORAGE_USE_CASE_CONFIG.maxBackupJsonBytes * 4) / 3,
  );
  if (code.length > maximumEncodedLength)
    throw new BackupImportError("Backup code exceeds the size limit.");
  let json: string;
  try {
    json = new TextDecoder("utf-8", { fatal: true }).decode(
      decodeBase64Url(code),
    );
  } catch (error) {
    if (error instanceof BackupImportError) throw error;
    throw new BackupImportError("Backup code is not valid UTF-8.");
  }
  await importBackup(json, dependencies);
}

export const backupFormatVersionSchema = z.literal(1);
