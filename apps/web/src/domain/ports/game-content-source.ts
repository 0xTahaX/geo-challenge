import { z } from "zod";
import { gameEntitySchema } from "../game/model";

export const gameWorldSchema = z.strictObject({
  id: z.string().min(1).max(80),
  titleFa: z.string().min(1).max(120),
  descriptionFa: z.string().min(1).max(240),
});

export const fictionalRegionSchema = z.strictObject({
  id: z.string().min(1).max(80),
  worldId: z.string().min(1).max(80),
  nameFa: z.string().min(1).max(120),
});

export const fictionalFactSchema = z.strictObject({
  textFa: z.string().min(1).max(300),
});

export const playableEntitySchema = gameEntitySchema.extend({
  region: z.string().min(1),
  funFactFa: z.string().min(1).max(300),
});
export type PlayableEntity = z.infer<typeof playableEntitySchema>;

export const gameLevelSchema = z.strictObject({
  id: z.string().min(1).max(80),
  regionId: z.string().min(1).max(80),
  titleFa: z.string().min(1).max(120),
  descriptionFa: z.string().min(1).max(240),
  entityIds: z.array(z.string().min(1)).min(6).max(8),
});
export type GameLevel = z.infer<typeof gameLevelSchema>;

export const gameContentSchema = z
  .strictObject({
    entities: z.array(playableEntitySchema),
    worlds: z.array(gameWorldSchema),
    regions: z.array(fictionalRegionSchema),
    levels: z.array(gameLevelSchema),
  })
  .superRefine(({ entities, worlds, regions, levels }, ctx) => {
    const entityIds = new Set(entities.map(({ id }) => id));
    const worldIds = new Set(worlds.map(({ id }) => id));
    const regionIds = new Set(regions.map(({ id }) => id));
    if (entityIds.size !== entities.length)
      ctx.addIssue({
        code: "custom",
        path: ["entities"],
        message: "Entity IDs must be unique.",
      });
    if (worldIds.size !== worlds.length)
      ctx.addIssue({
        code: "custom",
        path: ["worlds"],
        message: "World IDs must be unique.",
      });
    if (regionIds.size !== regions.length)
      ctx.addIssue({
        code: "custom",
        path: ["regions"],
        message: "Region IDs must be unique.",
      });
    regions.forEach((region, index) => {
      if (!worldIds.has(region.worldId))
        ctx.addIssue({
          code: "custom",
          path: ["regions", index, "worldId"],
          message: "Unknown world.",
        });
    });
    if (new Set(levels.map(({ id }) => id)).size !== levels.length)
      ctx.addIssue({
        code: "custom",
        path: ["levels"],
        message: "Level IDs must be unique.",
      });
    levels.forEach((level, index) => {
      if (!regionIds.has(level.regionId))
        ctx.addIssue({
          code: "custom",
          path: ["levels", index, "regionId"],
          message: "Unknown region.",
        });
      if (
        new Set(level.entityIds).size !== level.entityIds.length ||
        level.entityIds.some((id) => !entityIds.has(id))
      )
        ctx.addIssue({
          code: "custom",
          path: ["levels", index, "entityIds"],
          message: "Level entity IDs must exist and be unique.",
        });
    });
  });
export type GameContent = z.infer<typeof gameContentSchema>;

/** A pure read-only content boundary; implementations own source validation. */
export interface GameContentSource {
  load(): GameContent;
}

export const contentModeSchema = z.enum(["fixture", "verified"]);
export type ContentMode = z.infer<typeof contentModeSchema>;

export function resolveContentMode(input: {
  configuredMode?: string;
  production: boolean;
  preview?: boolean;
}): ContentMode {
  if (input.configuredMode === undefined || input.configuredMode === "") {
    return input.production ? "verified" : "fixture";
  }
  const configuredMode = contentModeSchema.parse(input.configuredMode);
  if (input.production && !input.preview && configuredMode === "fixture") {
    return "verified";
  }
  return configuredMode;
}

export function resolveGameContent(input: {
  mode: ContentMode;
  fixture: GameContent;
  verified: GameContent;
}): GameContent {
  return gameContentSchema.parse(
    input.mode === "fixture" ? input.fixture : input.verified,
  );
}
