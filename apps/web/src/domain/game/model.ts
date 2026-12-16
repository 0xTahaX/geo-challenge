import { z } from "zod";

export const tierSchema = z.enum(["junior", "middle", "senior"]);
export type Tier = z.infer<typeof tierSchema>;

export const skillSchema = z.enum([
  "locate",
  "identify",
  "capital-to-country",
  "country-to-capital",
]);
export type Skill = z.infer<typeof skillSchema>;

const answerTextSchema = z.string().trim().min(1).max(160);

export const gameEntitySchema = z.strictObject({
  id: z.string().trim().min(1).max(80),
  names: z.strictObject({
    fa: answerTextSchema,
    aliasesFa: z.array(answerTextSchema).max(32),
  }),
  capital: z
    .strictObject({
      fa: answerTextSchema,
      aliasesFa: z.array(answerTextSchema).max(32),
    })
    .optional(),
  region: z.string().trim().min(1).max(80).nullable(),
  difficulty: z.number().int().min(1).max(3),
});
export type GameEntity = z.infer<typeof gameEntitySchema>;

export const itemKeySchema = z.strictObject({
  entityId: z.string().trim().min(1).max(80),
  skill: skillSchema,
});
export type ItemKey = z.infer<typeof itemKeySchema>;

export function itemKeyId(key: ItemKey): string {
  const parsed = itemKeySchema.parse(key);
  return JSON.stringify([parsed.entityId, parsed.skill]);
}

export const itemStateSchema = z.strictObject({
  key: itemKeySchema,
  box: z.number().int().min(0).max(5),
  dueAt: z.number().int().nonnegative(),
  correctStreak: z.number().int().nonnegative(),
  lapses: z.number().int().nonnegative(),
  lastSeenAt: z.number().int().nonnegative().nullable(),
  updatedAt: z.number().int().nonnegative(),
  schemaVersion: z.literal(1),
});
export type ItemState = z.infer<typeof itemStateSchema>;

export const answerModeSchema = z.enum([
  "multiple-choice",
  "typed",
  "map-locate",
  "unlabeled-map-locate",
]);
export type AnswerMode = z.infer<typeof answerModeSchema>;

export const choiceSchema = z.strictObject({
  value: z.string().min(1),
  label: z.string().min(1),
});
export type Choice = z.infer<typeof choiceSchema>;

export const questionPromptSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("locate"), targetName: z.string().min(1) }),
  z.strictObject({
    kind: z.literal("identify"),
    targetEntityId: z.string().min(1),
  }),
  z.strictObject({
    kind: z.literal("capital-to-country"),
    capitalName: z.string().min(1),
  }),
  z.strictObject({
    kind: z.literal("country-to-capital"),
    countryName: z.string().min(1),
  }),
]);
export type QuestionPrompt = z.infer<typeof questionPromptSchema>;

/** Internal answer-bearing question. A presentation layer should expose only what it needs. */
export const gameQuestionSchema = z.strictObject({
  key: itemKeySchema,
  entityId: z.string().min(1),
  skill: skillSchema,
  box: z.number().int().min(0).max(5),
  difficulty: z.number().int().min(1).max(3),
  isNew: z.boolean(),
  mode: answerModeSchema,
  prompt: questionPromptSchema,
  hintValue: z.string().nullable(),
  choices: z.array(choiceSchema),
  expectedAnswer: z.string().min(1),
  acceptedAnswers: z.array(z.string().min(1)),
  retry: z.boolean(),
});
export type GameQuestion = z.infer<typeof gameQuestionSchema>;

export const masteryLabelSchema = z.enum(["weak", "learning", "mastered"]);
export type MasteryLabel = z.infer<typeof masteryLabelSchema>;

export const epochMillisecondsSchema = z.number().int().nonnegative();
export const seedSchema = z.number().int().min(0).max(4_294_967_295);
