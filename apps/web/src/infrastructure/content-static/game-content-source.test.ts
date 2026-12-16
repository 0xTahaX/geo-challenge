import { describe, expect, it } from "vitest";
import {
  fixtureContent,
  emptyVerifiedContent,
} from "@/infrastructure/content-static/fixture-content";
import {
  gameContentSchema,
  resolveContentMode,
  resolveGameContent,
} from "@/domain/ports/game-content-source";

describe("content mode resolution", () => {
  it("defaults production to empty verified content and development to fixture", () => {
    expect(resolveContentMode({ production: true })).toBe("verified");
    expect(resolveContentMode({ production: false })).toBe("fixture");
  });
  it("accepts explicit modes and rejects unknown values", () => {
    expect(
      resolveContentMode({ configuredMode: "fixture", production: true }),
    ).toBe("verified");
    expect(
      resolveContentMode({
        configuredMode: "fixture",
        production: true,
        preview: true,
      }),
    ).toBe("fixture");
    expect(
      resolveContentMode({ configuredMode: "verified", production: false }),
    ).toBe("verified");
    expect(() =>
      resolveContentMode({
        configuredMode: "anything-else",
        production: false,
      }),
    ).toThrow();
  });
  it("rejects regions that reference a missing world", () => {
    expect(() =>
      gameContentSchema.parse({
        ...fixtureContent,
        regions: fixtureContent.regions.map((region, index) =>
          index === 0 ? { ...region, worldId: "missing-world" } : region,
        ),
      }),
    ).toThrow();
  });
  it("keeps verified empty and fixture-only material out of verified resolution", () => {
    expect(
      resolveGameContent({
        mode: "verified",
        fixture: fixtureContent,
        verified: emptyVerifiedContent,
      }),
    ).toEqual({ entities: [], worlds: [], regions: [], levels: [] });
    expect(fixtureContent.entities).toHaveLength(12);
    expect(fixtureContent.regions).toHaveLength(3);
    expect(
      fixtureContent.levels.every(
        (level) => level.entityIds.length >= 6 && level.entityIds.length <= 8,
      ),
    ).toBe(true);
  });
});
