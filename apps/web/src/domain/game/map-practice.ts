import { z } from "zod";
import { shuffle, type Rng } from "./rng";

const practiceItemSchema = z.strictObject({
  id: z.string().trim().min(1).max(80),
  label: z.string().trim().min(1).max(120),
});
export type MapPracticeItem = z.infer<typeof practiceItemSchema>;

export const mapPracticeAnswerSchema = z.strictObject({
  targetId: z.string().min(1).max(80),
  selectedId: z.string().min(1).max(80),
  correct: z.boolean(),
});
export type MapPracticeAnswer = z.infer<typeof mapPracticeAnswerSchema>;

export const mapPracticeSessionSchema = z
  .strictObject({
    itemIds: z.array(z.string().min(1).max(80)).min(2).max(100),
    targetIds: z.array(z.string().min(1).max(80)).min(1).max(12),
    currentIndex: z.number().int().nonnegative(),
    correctCount: z.number().int().nonnegative(),
    answers: z.array(mapPracticeAnswerSchema).max(12),
    status: z.enum(["answering", "feedback", "complete"]),
  })
  .superRefine((session, context) => {
    if (new Set(session.itemIds).size !== session.itemIds.length) {
      context.addIssue({
        code: "custom",
        path: ["itemIds"],
        message: "Practice item IDs must be unique.",
      });
    }
    if (new Set(session.targetIds).size !== session.targetIds.length) {
      context.addIssue({
        code: "custom",
        path: ["targetIds"],
        message: "Practice targets must not repeat.",
      });
    }
    if (session.targetIds.some((id) => !session.itemIds.includes(id))) {
      context.addIssue({
        code: "custom",
        path: ["targetIds"],
        message: "Every target must be on the practice board.",
      });
    }
    if (
      session.currentIndex > session.targetIds.length ||
      (session.status !== "complete" &&
        session.currentIndex >= session.targetIds.length)
    ) {
      context.addIssue({
        code: "custom",
        path: ["currentIndex"],
        message: "Practice index is outside the active round.",
      });
    }
    if (
      session.correctCount !==
      session.answers.filter(({ correct }) => correct).length
    ) {
      context.addIssue({
        code: "custom",
        path: ["correctCount"],
        message: "Practice score must match recorded answers.",
      });
    }
    if (
      session.answers.some(
        (answer, index) =>
          answer.targetId !== session.targetIds[index] ||
          !session.itemIds.includes(answer.selectedId) ||
          answer.correct !== (answer.targetId === answer.selectedId),
      )
    ) {
      context.addIssue({
        code: "custom",
        path: ["answers"],
        message: "Answers must be valid choices in target order.",
      });
    }
    const expectedAnswerCount =
      session.status === "feedback"
        ? session.currentIndex + 1
        : session.currentIndex;
    if (session.answers.length !== expectedAnswerCount) {
      context.addIssue({
        code: "custom",
        path: ["answers"],
        message: "Answer count must match the practice step.",
      });
    }
    if (
      session.status === "complete" &&
      (session.currentIndex !== session.targetIds.length ||
        session.answers.length !== session.targetIds.length)
    ) {
      context.addIssue({
        code: "custom",
        path: ["currentIndex"],
        message: "A complete round must consume every target.",
      });
    }
  });
export type MapPracticeSession = z.infer<typeof mapPracticeSessionSchema>;

const questionCountSchema = z.number().int().min(1).max(12);

export function startMapPractice(
  items: readonly MapPracticeItem[],
  rng: Rng,
  questionCount = 6,
): MapPracticeSession {
  const parsedItems = z.array(practiceItemSchema).min(2).max(100).parse(items);
  if (new Set(parsedItems.map(({ id }) => id)).size !== parsedItems.length) {
    throw new RangeError("Map practice item IDs must be unique.");
  }
  const parsedCount = questionCountSchema.parse(questionCount);
  if (parsedCount > parsedItems.length) {
    throw new RangeError("Question count cannot exceed the map item count.");
  }
  return mapPracticeSessionSchema.parse({
    itemIds: parsedItems.map(({ id }) => id),
    targetIds: shuffle(parsedItems, rng)
      .slice(0, parsedCount)
      .map(({ id }) => id),
    currentIndex: 0,
    correctCount: 0,
    answers: [],
    status: "answering",
  });
}

export function currentMapPracticeTarget(
  session: MapPracticeSession,
): string | null {
  const parsed = mapPracticeSessionSchema.parse(session);
  return parsed.status === "complete"
    ? null
    : (parsed.targetIds[parsed.currentIndex] ?? null);
}

export function answerMapPractice(
  session: MapPracticeSession,
  selectedId: string,
): MapPracticeSession {
  const parsed = mapPracticeSessionSchema.parse(session);
  const selected = z.string().min(1).max(80).parse(selectedId);
  if (parsed.status !== "answering") {
    throw new RangeError(
      "Practice answers are accepted only during a question.",
    );
  }
  if (!parsed.itemIds.includes(selected)) {
    throw new RangeError("Selected item is not on the practice board.");
  }
  const targetId = parsed.targetIds[parsed.currentIndex];
  if (!targetId) throw new RangeError("No current practice target exists.");
  const correct = selected === targetId;
  return mapPracticeSessionSchema.parse({
    ...parsed,
    correctCount: parsed.correctCount + (correct ? 1 : 0),
    answers: [...parsed.answers, { targetId, selectedId: selected, correct }],
    status: "feedback",
  });
}

export function continueMapPractice(
  session: MapPracticeSession,
): MapPracticeSession {
  const parsed = mapPracticeSessionSchema.parse(session);
  if (parsed.status !== "feedback") {
    throw new RangeError("Continue is available only after an answer.");
  }
  const nextIndex = parsed.currentIndex + 1;
  return mapPracticeSessionSchema.parse({
    ...parsed,
    currentIndex: nextIndex,
    status: nextIndex === parsed.targetIds.length ? "complete" : "answering",
  });
}
