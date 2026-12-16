import { describe, expect, it } from "vitest";
import { createGameContext, createSeededRng, shuffle } from "./rng";

describe("seeded RNG", () => {
  it("repeats the same stream and shuffle for the same seed", () => {
    const first = createSeededRng(4_028_172_619);
    const second = createSeededRng(4_028_172_619);
    expect(Array.from({ length: 8 }, () => first.next())).toEqual(
      Array.from({ length: 8 }, () => second.next()),
    );
    expect(shuffle(["الف", "ب", "پ", "ت"], createSeededRng(42))).toEqual(
      shuffle(["الف", "ب", "پ", "ت"], createSeededRng(42)),
    );
  });

  it("captures a validated timestamp from the injected clock", () => {
    const ctx = createGameContext(createSeededRng(3), { now: () => 123_456 });
    expect(ctx.now).toBe(123_456);
    expect(() =>
      createGameContext(createSeededRng(3), { now: () => -1 }),
    ).toThrow();
  });

  it("rejects invalid seeds and invalid injected RNG output", () => {
    expect(() => createSeededRng(-1)).toThrow();
    expect(() => shuffle([1, 2], { next: () => 1 })).toThrow();
  });
});
