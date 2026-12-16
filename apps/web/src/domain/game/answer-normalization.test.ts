import { describe, expect, it } from "vitest";
import {
  fuzzyEditThreshold,
  matchesPersianAnswer,
  normalizePersianAnswer,
} from "./answer-normalization";

describe("Persian answer normalization", () => {
  it.each([
    ["ي ك ۱۲۳", "ی ک 123"],
    ["١٢٣٤٥٦٧٨٩٠", "1234567890"],
    ["می‌روم", "می روم"],
    ["مُـدرِّس", "مدرس"],
    ["  واژه     آزمایشی  ", "واژه آزمایشی"],
  ])("normalizes %s to %s", (input, expected) => {
    expect(normalizePersianAnswer(input)).toBe(expected);
  });

  it("accepts aliases after normalization", () => {
    expect(
      matchesPersianAnswer("نامِ ساختگى", ["پاسخ درست", "نام ساختگی"]),
    ).toBe(true);
    expect(
      matchesPersianAnswer("پاسخ نادرست", ["پاسخ درست", "نام ساختگی"]),
    ).toBe(false);
  });
});

describe("length-scaled fuzzy tolerance", () => {
  it.each([
    [4, 0],
    [5, 1],
    [9, 1],
    [10, 2],
    [14, 2],
    [15, 3],
    [25, 3],
  ])(
    "uses the documented tolerance for normalized answer length %i",
    (length, expected) => {
      expect(fuzzyEditThreshold(length)).toBe(expected);
    },
  );

  it.each([
    ["ابجده", "ابجدا", true],
    ["ابجده", "ابپطث", false],
    ["آزمایشساختگی", "آزمایشساختگى", true],
  ])("compares %s with %s within its threshold", (expected, given, matches) => {
    expect(matchesPersianAnswer(given, [expected])).toBe(matches);
  });
});
