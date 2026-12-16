import type { IdGenerator, PinHasher } from "@/domain/ports";
import type { ProfileStore } from "@/domain/ports/profile-store";
import type { ProgressStore } from "@/domain/ports/progress-store";
import {
  EMPTY_PIN_ATTEMPTS,
  profileCreateSchema,
  type Profile,
} from "@/domain/storage/records";
import type { Tier } from "@/domain/game/model";
import { normalizePin } from "@/domain/auth/pin-policy";

export interface CreateProfileInput {
  nickname: string;
  avatarId: string;
  tier: Tier;
  pin?: string | null;
}

export interface CreateProfileDependencies {
  profileStore: ProfileStore;
  progressStore: ProgressStore;
  pinHasher: PinHasher;
  idGenerator: IdGenerator;
}

export async function createProfile(
  input: CreateProfileInput,
  dependencies: CreateProfileDependencies,
): Promise<Profile> {
  const parsed = profileCreateSchema.parse({
    nickname: input.nickname,
    avatarId: input.avatarId,
    tier: input.tier,
    pin: null,
    pinAttempts: EMPTY_PIN_ATTEMPTS,
  });
  let pin = null;
  if (input.pin !== undefined && input.pin !== null && input.pin !== "") {
    const normalized = normalizePin(input.pin);
    if (normalized === null) throw new Error("PIN_INVALID");
    pin = await dependencies.pinHasher.hash(normalized);
  }
  const profile = await dependencies.profileStore.create({
    id: dependencies.idGenerator.generate(),
    nickname: parsed.nickname,
    avatarId: parsed.avatarId,
    tier: parsed.tier,
    pin,
    pinAttempts: EMPTY_PIN_ATTEMPTS,
  });
  await dependencies.progressStore.getWallet(profile.id);
  return profile;
}
