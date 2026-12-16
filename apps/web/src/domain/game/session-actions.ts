import { z } from "zod";

export const sessionActionSchema = z.discriminatedUnion("type", [
  z.strictObject({
    type: z.literal("submit-answer"),
    answer: z.string().trim().min(1).max(160),
  }),
  z.strictObject({ type: z.literal("use-hint") }),
  z.strictObject({ type: z.literal("finish") }),
]);
export type SessionAction = z.infer<typeof sessionActionSchema>;
