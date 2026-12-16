import { describe, expect, it } from "vitest";
import { EMPTY_PIN_ATTEMPTS } from "../storage/records";
import {
  isPinLocked,
  normalizePin,
  pinLockRemainingMs,
  recordWrongPin,
  resetPinAttempts,
} from "./pin-policy";

describe("PIN policy", () => {
  it("accepts Latin, Persian, and Arabic digits and normalizes to Latin", () => {
    expect(normalizePin("1234")).toBe("1234");
    expect(normalizePin("۱۲۳۴")).toBe("1234");
    expect(normalizePin("١٢٣٤")).toBe("1234");
    expect(normalizePin("1۲٣4")).toBe("1234");
  });

  it("requires exactly four digits", () => {
    for (const value of ["", "123", "12345", "12a4", " 123"]) {
      expect(normalizePin(value)).toBeNull();
    }
  });

  it("locks after each group of five wrong attempts with exponential capped duration", () => {
    let attempts = EMPTY_PIN_ATTEMPTS;
    const durations: number[] = [];
    for (let failure = 1; failure <= 40; failure += 1) {
      attempts = recordWrongPin(attempts, 1_000_000 + failure);
      if (failure % 5 === 0) {
        durations.push(
          Date.parse(attempts.lockedUntil ?? "") - (1_000_000 + failure),
        );
      }
    }
    expect(durations).toEqual([
      30_000, 60_000, 120_000, 240_000, 480_000, 600_000, 600_000, 600_000,
    ]);
  });

  it("reports a countdown until lock expiry and resets on success", () => {
    const locked = recordWrongPin({ failures: 4, lockedUntil: null }, 10_000);
    expect(isPinLocked(locked, 20_000)).toBe(true);
    expect(pinLockRemainingMs(locked, 20_000)).toBe(20_000);
    expect(isPinLocked(locked, 40_000)).toBe(false);
    expect(resetPinAttempts()).toEqual(EMPTY_PIN_ATTEMPTS);
  });
});
