import { describe, expect, it } from "vitest";
import { generateQuestions } from "@/domain/game";
import { fixtureContent } from "@/infrastructure/content-static/fixture-content";
import {
  entitiesForLevel,
  presentQuestion,
  resultSummary,
  selectJourney,
  selectLevels,
} from "./level-view";

describe("playable level views", () => {
  it("maps fictional level list and best-star summaries", () => {
    const level = fixtureContent.levels[0];
    expect(level).toBeDefined();
    const selected = selectLevels(fixtureContent, [
      {
        id: "result-a",
        profileId: "profile-a",
        levelId: level!.id,
        stars: 1,
        xp: 1,
        accuracy: 0.5,
        hintsUsed: 0,
        mistakes: 1,
        completedAt: "2026-01-01T00:00:00.000Z",
        attempts: 1,
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
        schemaVersion: 1,
      },
      {
        id: "result-b",
        profileId: "profile-a",
        levelId: level!.id,
        stars: 3,
        xp: 2,
        accuracy: 1,
        hintsUsed: 0,
        mistakes: 0,
        completedAt: "2026-01-02T00:00:00.000Z",
        attempts: 2,
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-02T00:00:00.000Z",
        schemaVersion: 1,
      },
    ]);
    expect(selected[0]).toMatchObject({
      id: level!.id,
      bestStars: 3,
      regionNameFa: "منطقهٔ خیالی ابرهای آبی",
    });
  });
  it("groups the fictional route in content order and locks later levels until one star", () => {
    const [firstLevel, secondLevel] = fixtureContent.levels;
    expect(firstLevel).toBeDefined();
    expect(secondLevel).toBeDefined();
    const worlds = selectJourney(fixtureContent, []);
    expect(worlds).toHaveLength(1);
    expect(worlds[0]?.titleFa).toBe("جهان داستان‌های خیالی");
    expect(worlds[0]?.regions.map(({ id }) => id)).toEqual([
      "region-cloud",
      "region-lantern",
    ]);
    expect(worlds[0]?.regions[0]?.levels[0]?.access).toBe("available");
    expect(worlds[0]?.regions[1]?.levels[0]?.access).toBe("locked");

    const zeroStarResult = {
      id: "result-zero",
      profileId: "profile-a",
      levelId: firstLevel!.id,
      stars: 0,
      xp: 0,
      accuracy: 0,
      hintsUsed: 0,
      mistakes: 1,
      completedAt: "2026-01-01T00:00:00.000Z",
      attempts: 1,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
      schemaVersion: 1 as const,
    };
    expect(
      selectJourney(fixtureContent, [zeroStarResult])[0]?.regions[1]?.levels[0]
        ?.access,
    ).toBe("locked");

    const oneStarResult = { ...zeroStarResult, stars: 1 };
    const clearedRoute = selectJourney(fixtureContent, [oneStarResult]);
    expect(clearedRoute[0]?.regions[0]?.levels[0]?.access).toBe("completed");
    expect(clearedRoute[0]?.regions[1]?.levels[0]?.access).toBe("available");
  });
  it("falls back from locate map modes to fictional choices", () => {
    const level = fixtureContent.levels[0];
    const entities = entitiesForLevel(fixtureContent, level!);
    const engineEntities = entities.map(
      ({ id, names, capital, region, difficulty }) => ({
        id,
        names,
        capital,
        region,
        difficulty,
      }),
    );
    const question = generateQuestions({
      entities: engineEntities,
      seed: 7,
      tier: "senior",
      now: 1_000,
      count: 6,
    }).find(({ skill }) => skill === "locate");
    expect(question).toBeDefined();
    const rendered = presentQuestion(question!, entities);
    expect(rendered.mode).toBe("multiple-choice");
    expect(rendered.choices).toHaveLength(4);
    expect(
      rendered.choices.some(({ value }) => value === question!.expectedAnswer),
    ).toBe(true);
  });
  it("summarizes a result without changing engine fields", () => {
    expect(
      resultSummary({ stars: 2, xp: 45, accuracy: 0.83, hintsUsed: 1 }),
    ).toMatchObject({ accuracyPercent: 83, stars: 2, xp: 45 });
  });
});
