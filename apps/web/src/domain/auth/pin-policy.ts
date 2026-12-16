import type { PinAttempts } from "../storage/records";

const DIGIT_MAP: Readonly<Record<string, string>> = {
  "۰": "0",
  "۱": "1",
  "۲": "2",
  "۳": "3",
  "۴": "4",
  "۵": "5",
  "۶": "6",
  "۷": "7",
  "۸": "8",
  "۹": "9",
  "٠": "0",
  "١": "1",
  "٢": "2",
  "٣": "3",
  "٤": "4",
  "٥": "5",
  "٦": "6",
  "٧": "7",
  "٨": "8",
  "٩": "9",
};

export function normalizePin(input: string): string | null {
  const normalized = Array.from(
    input,
    (digit) => DIGIT_MAP[digit] ?? digit,
  ).join("");
  return /^\d{4}$/u.test(normalized) ? normalized : null;
}

export function isPinLocked(attempts: PinAttempts, now: number): boolean {
  return (
    attempts.lockedUntil !== null && Date.parse(attempts.lockedUntil) > now
  );
}

export function pinLockRemainingMs(attempts: PinAttempts, now: number): number {
  if (attempts.lockedUntil === null) return 0;
  return Math.max(0, Date.parse(attempts.lockedUntil) - now);
}

export function recordWrongPin(
  attempts: PinAttempts,
  now: number,
): PinAttempts {
  const failures = attempts.failures + 1;
  if (failures % 5 !== 0) return { failures, lockedUntil: null };

  const lockNumber = failures / 5 - 1;
  const duration = Math.min(30_000 * 2 ** lockNumber, 10 * 60_000);
  return {
    failures,
    lockedUntil: new Date(now + duration).toISOString(),
  };
}

export const resetPinAttempts = (): PinAttempts => ({
  failures: 0,
  lockedUntil: null,
});
