import { z } from "zod";
import { epochMillisecondsSchema, seedSchema } from "./model";

export interface Rng {
  next(): number;
}

/** Time is supplied by the composition root; the game engine has no system-clock access. */
export interface Clock {
  now(): number;
}

export interface GameContext {
  rng: Rng;
  now: number;
}

export const gameContextSchema = z.strictObject({
  rng: z.custom<Rng>(
    (value) =>
      typeof value === "object" &&
      value !== null &&
      "next" in value &&
      typeof value.next === "function",
  ),
  now: epochMillisecondsSchema,
});

export function parseGameContext(context: GameContext): GameContext {
  return gameContextSchema.parse(context);
}

/** Captures a Zod-validated clock value in the context consumed by transitions. */
export function createGameContext(rng: Rng, clock: Clock): GameContext {
  return parseGameContext({ rng, now: clock.now() });
}

/** Mulberry32 produces a reproducible [0, 1) stream for an unsigned 32-bit seed. */
export function createSeededRng(seed: number): Rng {
  let state = seedSchema.parse(seed);

  return {
    next() {
      state = (state + 0x6d2b79f5) >>> 0;
      let value = state;
      value = Math.imul(value ^ (value >>> 15), value | 1);
      value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
      return ((value ^ (value >>> 14)) >>> 0) / 4_294_967_296;
    },
  };
}

const randomValueSchema = z
  .number()
  .finite()
  .min(0)
  .max(1 - Number.EPSILON);

const randomValue = (value: number): number => randomValueSchema.parse(value);

export function shuffle<T>(values: readonly T[], rng: Rng): T[] {
  const result = [...values];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(randomValue(rng.next()) * (index + 1));
    [result[index], result[swapIndex]] = [result[swapIndex], result[index]];
  }
  return result;
}
