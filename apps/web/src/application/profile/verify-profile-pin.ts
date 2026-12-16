import type { Clock, PinHasher } from "@/domain/ports";
import type { ProfileStore } from "@/domain/ports/profile-store";
import {
  EMPTY_PIN_ATTEMPTS,
  type PinAttempts,
  type Profile,
} from "@/domain/storage/records";
import {
  normalizePin,
  pinLockRemainingMs,
  recordWrongPin,
  resetPinAttempts,
} from "@/domain/auth/pin-policy";

export type PinVerification =
  | { status: "verified"; profile: Profile }
  | { status: "invalid"; profile: Profile }
  | { status: "locked"; profile: Profile; remainingMs: number }
  | { status: "not-required"; profile: Profile }
  | { status: "missing" };

export interface VerifyProfilePinDependencies {
  profileStore: ProfileStore;
  pinHasher: PinHasher;
  clock: Clock;
}

function attemptsOf(profile: Profile): PinAttempts {
  return profile.pinAttempts ?? EMPTY_PIN_ATTEMPTS;
}

export async function verifyProfilePin(
  profileId: string,
  input: string,
  dependencies: VerifyProfilePinDependencies,
): Promise<PinVerification> {
  const profile = await dependencies.profileStore.get(profileId);
  if (!profile) return { status: "missing" };
  if (profile.pin === null) return { status: "not-required", profile };

  const now = dependencies.clock.now();
  const attempts = attemptsOf(profile);
  const remainingMs = pinLockRemainingMs(attempts, now);
  if (remainingMs > 0) return { status: "locked", profile, remainingMs };

  const normalized = normalizePin(input);
  const pinRecord = profile.pin;
  const isValidRecord = pinRecord.algorithm === "PBKDF2-HMAC-SHA-256";
  const verified =
    normalized !== null &&
    isValidRecord &&
    (await dependencies.pinHasher.verify(normalized, {
      ...pinRecord,
      algorithm: "PBKDF2-HMAC-SHA-256",
    }));

  const updatedAttempts = verified
    ? resetPinAttempts()
    : recordWrongPin(attempts, now);
  const updated = await dependencies.profileStore.update(profile.id, {
    pinAttempts: updatedAttempts,
  });
  const nextProfile = updated ?? profile;
  if (verified) return { status: "verified", profile: nextProfile };
  const nextRemaining = pinLockRemainingMs(updatedAttempts, now);
  if (nextRemaining > 0)
    return {
      status: "locked",
      profile: nextProfile,
      remainingMs: nextRemaining,
    };
  return { status: "invalid", profile: nextProfile };
}
