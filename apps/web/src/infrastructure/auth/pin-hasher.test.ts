import { describe, expect, it } from "vitest";
import { createPinHasher, DEFAULT_PIN_HASH_ITERATIONS } from "./pin-hasher";

describe("WebCrypto PIN hasher", () => {
  it("hashes and verifies normalized PIN input with a random salt", async () => {
    const hasher = createPinHasher({ iterations: 1000 });
    const first = await hasher.hash("۱۲٣۴");
    const second = await hasher.hash("1234");
    expect(first).toMatchObject({
      iterations: 1000,
      algorithm: "PBKDF2-HMAC-SHA-256",
    });
    expect(first.salt).not.toBe(second.salt);
    expect(await hasher.verify("١٢۳۴", first)).toBe(true);
    expect(await hasher.verify("1235", first)).toBe(false);
    expect(await hasher.verify("1234", { ...first, hash: second.hash })).toBe(
      false,
    );
    expect(await hasher.verify("1234", { ...first, salt: second.salt })).toBe(
      false,
    );
    expect(await hasher.verify("1234", { ...first, iterations: 1001 })).toBe(
      false,
    );
  });

  it("rejects unsupported or malformed records", async () => {
    const hasher = createPinHasher({ iterations: 1000 });
    const record = await hasher.hash("9876");
    expect(await hasher.verify("9876", { ...record, salt: "!" })).toBe(false);
    expect(
      await hasher.verify("9876", { ...record, algorithm: "unknown" as never }),
    ).toBe(false);
  });

  it("uses the ADR-documented production work factor by default", () => {
    expect(DEFAULT_PIN_HASH_ITERATIONS).toBe(600_000);
  });
});
