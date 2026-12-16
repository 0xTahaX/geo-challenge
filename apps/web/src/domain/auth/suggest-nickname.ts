import type { Rng } from "../game/rng";
import { nicknameSchema } from "../storage/records";
import { PERSIAN_ADJECTIVES, PERSIAN_ANIMALS } from "./nickname-words";

function chooseIndex(length: number, rng: Rng): number {
  const sample = rng.next();
  if (!Number.isFinite(sample) || sample < 0 || sample >= 1) {
    throw new Error("RNG must return a finite number in [0, 1).");
  }
  return Math.floor(sample * length);
}

export function suggestNickname(rng: Rng): string {
  const animal = PERSIAN_ANIMALS[chooseIndex(PERSIAN_ANIMALS.length, rng)];
  const adjective =
    PERSIAN_ADJECTIVES[chooseIndex(PERSIAN_ADJECTIVES.length, rng)];
  return nicknameSchema.parse(`${animal} ${adjective}`);
}
