import { describe, expect, it } from "vitest";
import { createSeededRng } from "../game/rng";
import { nicknameSchema } from "../storage/records";
import { PERSIAN_ADJECTIVES, PERSIAN_ANIMALS } from "./nickname-words";
import { suggestNickname } from "./suggest-nickname";

describe("Persian nickname suggestions", () => {
  it("is deterministic for the same injected RNG seed", () => {
    expect(suggestNickname(createSeededRng(42))).toBe(
      suggestNickname(createSeededRng(42)),
    );
  });

  it("validates every curated animal/adjective combination", () => {
    expect(PERSIAN_ADJECTIVES.length).toBeGreaterThanOrEqual(30);
    expect(PERSIAN_ANIMALS.length).toBeGreaterThanOrEqual(30);
    for (const animal of PERSIAN_ANIMALS) {
      for (const adjective of PERSIAN_ADJECTIVES) {
        expect(nicknameSchema.safeParse(`${animal} ${adjective}`).success).toBe(
          true,
        );
      }
    }
  });
});
