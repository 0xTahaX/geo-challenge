import type { PinHasher, PinHashRecord } from "@/domain/ports/pin-hasher";
import { normalizePin } from "@/domain/auth/pin-policy";

export const DEFAULT_PIN_HASH_ITERATIONS = 600_000;

function encodeBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary)
    .replace(/=/gu, "")
    .replace(/\+/gu, "-")
    .replace(/\//gu, "_");
}

function decodeBase64Url(value: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]+$/u.test(value)) return null;
  try {
    const base64 = value.replace(/-/gu, "+").replace(/_/gu, "/");
    const binary = atob(base64 + "=".repeat((4 - (base64.length % 4)) % 4));
    return Uint8Array.from(binary, (character) => character.charCodeAt(0));
  } catch {
    return null;
  }
}

function constantTimeEqual(left: Uint8Array, right: Uint8Array): boolean {
  let difference = left.length ^ right.length;
  const length = Math.max(left.length, right.length);
  for (let index = 0; index < length; index += 1) {
    difference |= (left[index] ?? 0) ^ (right[index] ?? 0);
  }
  return difference === 0;
}

async function derive(pin: string, salt: Uint8Array, iterations: number) {
  const password = new Uint8Array(new TextEncoder().encode(pin));
  const saltCopy = new Uint8Array(salt.length);
  saltCopy.set(salt);
  const key = await crypto.subtle.importKey(
    "raw",
    password.buffer,
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: saltCopy.buffer, iterations },
    key,
    256,
  );
  return new Uint8Array(bits);
}

export function createPinHasher(
  options: { iterations?: number } = {},
): PinHasher {
  const iterations = options.iterations ?? DEFAULT_PIN_HASH_ITERATIONS;
  if (!Number.isSafeInteger(iterations) || iterations < 1) {
    throw new Error("PBKDF2 iteration count must be a positive safe integer.");
  }

  return {
    async hash(input: string): Promise<PinHashRecord> {
      const pin = normalizePin(input);
      if (pin === null)
        throw new Error("PIN must contain exactly four digits.");
      const salt = crypto.getRandomValues(new Uint8Array(16));
      return {
        salt: encodeBase64Url(salt),
        hash: encodeBase64Url(await derive(pin, salt, iterations)),
        iterations,
        algorithm: "PBKDF2-HMAC-SHA-256",
      };
    },

    async verify(input: string, record: PinHashRecord): Promise<boolean> {
      const pin = normalizePin(input);
      if (
        pin === null ||
        record.algorithm !== "PBKDF2-HMAC-SHA-256" ||
        !Number.isSafeInteger(record.iterations) ||
        record.iterations < 1 ||
        record.iterations > 10_000_000
      ) {
        return false;
      }
      const salt = decodeBase64Url(record.salt);
      const expected = decodeBase64Url(record.hash);
      if (!salt || salt.length !== 16 || !expected || expected.length !== 32)
        return false;
      const actual = await derive(pin, salt, record.iterations);
      return constantTimeEqual(actual, expected);
    },
  };
}
