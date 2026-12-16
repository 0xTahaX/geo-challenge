import { describe, expect, it } from "vitest";
import { createMemoryStores } from "@/infrastructure/storage-memory/memory-stores";
import type { PinHasher } from "@/domain/ports/pin-hasher";
import { createProfile } from "./create-profile";
import { deleteProfile } from "./delete-profile";
import { listProfiles } from "./list-profiles";
import { verifyProfilePin } from "./verify-profile-pin";

const fakeHasher: PinHasher = {
  async hash(pin) {
    return {
      salt: "synthetic-salt",
      hash: `synthetic-${pin}`,
      iterations: 1,
      algorithm: "PBKDF2-HMAC-SHA-256",
    };
  },
  async verify(pin, record) {
    return record.hash === `synthetic-${pin}`;
  },
};

function dependencies() {
  let now = Date.UTC(2026, 11, 16, 12);
  const stores = createMemoryStores({ clock: { now: () => now } });
  return {
    stores,
    setNow(value: number) {
      now = value;
    },
    profileDependencies: {
      profileStore: stores.stores.profiles,
      progressStore: stores.stores.progress,
      pinHasher: fakeHasher,
      idGenerator: { generate: () => "profile-synthetic-auth" },
    },
    verifyDependencies: {
      profileStore: stores.stores.profiles,
      pinHasher: fakeHasher,
      clock: { now: () => now },
    },
  };
}

describe("profile use cases", () => {
  it("creates a hashed-PIN profile and its default wallet, lists and deletes it", async () => {
    const deps = dependencies();
    const profile = await createProfile(
      {
        nickname: "پلنگ کنجکاو",
        avatarId: "avatar-01",
        tier: "junior",
        pin: "۱۲۳۴",
      },
      deps.profileDependencies,
    );
    expect(profile.pin?.hash).toBe("synthetic-1234");
    expect(profile.pinAttempts).toEqual({ failures: 0, lockedUntil: null });
    expect(
      await deps.stores.stores.progress.getWallet(profile.id),
    ).toMatchObject({
      xp: 0,
      coins: 0,
    });
    expect(await listProfiles(deps.stores.stores.profiles)).toHaveLength(1);
    expect(await deleteProfile(profile.id, deps.stores.stores.profiles)).toBe(
      true,
    );
    await deps.stores.close();
  });

  it("persists five-failure lockout and resets attempts after a correct PIN", async () => {
    const deps = dependencies();
    const profile = await createProfile(
      {
        nickname: "روباه دانا",
        avatarId: "avatar-02",
        tier: "middle",
        pin: "4321",
      },
      deps.profileDependencies,
    );
    for (let count = 0; count < 4; count += 1) {
      expect(
        (await verifyProfilePin(profile.id, "0000", deps.verifyDependencies))
          .status,
      ).toBe("invalid");
    }
    const locked = await verifyProfilePin(
      profile.id,
      "0000",
      deps.verifyDependencies,
    );
    expect(locked.status).toBe("locked");
    if (locked.status === "locked") expect(locked.remainingMs).toBe(30_000);

    deps.setNow(Date.UTC(2026, 11, 16, 12) + 30_001);
    const verified = await verifyProfilePin(
      profile.id,
      "٤٣٢١",
      deps.verifyDependencies,
    );
    expect(verified.status).toBe("verified");
    if (verified.status === "verified")
      expect(verified.profile.pinAttempts).toEqual({
        failures: 0,
        lockedUntil: null,
      });
    await deps.stores.close();
  });
});
