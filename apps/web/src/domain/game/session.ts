import { z } from "zod";
import { matchesPersianAnswer } from "./answer-normalization";
import { GAME_CONFIG } from "./config";
import { generateQuestionsWithRng } from "./question-generation";
import { parseGameContext, type GameContext } from "./rng";
import { sessionActionSchema, type SessionAction } from "./session-actions";
import { createInitialItemState, reviewItem } from "./spaced-repetition";
import {
  epochMillisecondsSchema,
  gameEntitySchema,
  gameQuestionSchema,
  itemKeyId,
  itemStateSchema,
  tierSchema,
  type GameQuestion,
  type Tier,
} from "./model";

const answerTextSchema = z.string().trim().min(1).max(160);
const questionCountSchema = z
  .number()
  .int()
  .min(GAME_CONFIG.level.minQuestions)
  .max(GAME_CONFIG.level.maxQuestions);

const answerRecordSchema = z.strictObject({
  itemKey: z.string().min(1),
  correct: z.boolean(),
  firstTry: z.boolean(),
  hintsUsed: z.number().int().min(0).max(GAME_CONFIG.hints.maxPerQuestion),
});
const hintProgressSchema = z.strictObject({
  itemKey: z.string().nullable(),
  used: z.number().int().min(0).max(GAME_CONFIG.hints.maxPerQuestion),
  removedChoiceValues: z.array(z.string()),
  revealedValue: z.string().nullable(),
});

export const levelResultSchema = z.strictObject({
  stars: z.number().int().min(0).max(3),
  xp: z.number().int().nonnegative(),
  accuracy: z.number().min(0).max(1),
  hintsUsed: z.number().int().nonnegative(),
  mistakes: z.number().int().nonnegative(),
  answerCount: z.number().int().nonnegative(),
  correctAnswers: z.number().int().nonnegative(),
  bestCorrectRun: z.number().int().nonnegative(),
  correctRunPrefix: z.number().int().nonnegative(),
  correctRunSuffix: z.number().int().nonnegative(),
  dueReviewsSucceeded: z.number().int().nonnegative(),
  itemStateUpdates: z.array(itemStateSchema),
});
export type LevelResult = z.infer<typeof levelResultSchema>;

const sessionStateSchema = z.strictObject({
  status: z.enum(["active", "ready-to-finish", "finished"]),
  tier: tierSchema,
  queue: z.array(gameQuestionSchema).min(GAME_CONFIG.level.minQuestions),
  initialQuestions: z
    .array(gameQuestionSchema)
    .min(GAME_CONFIG.level.minQuestions),
  initialItemStates: z.array(itemStateSchema),
  cursor: z.number().int().nonnegative(),
  startedAt: epochMillisecondsSchema,
  answers: z.array(answerRecordSchema),
  hints: hintProgressSchema,
  totalHintsUsed: z.number().int().nonnegative(),
  result: levelResultSchema.nullable(),
});
export type SessionState = z.infer<typeof sessionStateSchema>;

const startInputSchema = z.strictObject({
  entities: z.array(gameEntitySchema).min(1),
  tier: tierSchema,
  itemStates: z.array(itemStateSchema).default([]),
  count: questionCountSchema.default(GAME_CONFIG.level.defaultQuestions),
});

const contextAt = (context: GameContext) => parseGameContext(context);

export function startSession(
  input: {
    entities: readonly unknown[];
    tier: Tier;
    itemStates?: readonly unknown[];
    count?: number;
  },
  context: GameContext,
): SessionState {
  const parsedInput = startInputSchema.parse(input);
  const ctx = contextAt(context);
  const questions = generateQuestionsWithRng(
    {
      entities: parsedInput.entities,
      tier: parsedInput.tier,
      itemStates: parsedInput.itemStates,
      count: parsedInput.count,
      now: ctx.now,
    },
    ctx.rng,
  );
  const questionKeys = new Set(questions.map(({ key }) => itemKeyId(key)));
  const relevantStates = parsedInput.itemStates.filter((state) =>
    questionKeys.has(itemKeyId(state.key)),
  );

  return sessionStateSchema.parse({
    status: "active",
    tier: parsedInput.tier,
    queue: questions,
    initialQuestions: questions,
    initialItemStates: relevantStates,
    cursor: 0,
    startedAt: ctx.now,
    answers: [],
    hints: {
      itemKey: itemKeyId(questions[0].key),
      used: 0,
      removedChoiceValues: [],
      revealedValue: null,
    },
    totalHintsUsed: 0,
    result: null,
  });
}

export function currentQuestion(state: SessionState): GameQuestion | null {
  const parsedState = sessionStateSchema.parse(state);
  if (parsedState.status !== "active") return null;
  return parsedState.queue[parsedState.cursor] ?? null;
}

function currentQuestionHints(state: SessionState, question: GameQuestion) {
  return state.hints.itemKey === itemKeyId(question.key)
    ? state.hints
    : {
        itemKey: itemKeyId(question.key),
        used: 0,
        removedChoiceValues: [],
        revealedValue: null,
      };
}

function prefix(value: string, length: number): string {
  return Array.from(value).slice(0, length).join("");
}

function applyHint(state: SessionState, context: GameContext): SessionState {
  const parsedState = sessionStateSchema.parse(state);
  contextAt(context);
  const question = currentQuestion(parsedState);
  if (!question) return parsedState;

  const hints = currentQuestionHints(parsedState, question);
  if (hints.used >= GAME_CONFIG.hints.maxPerQuestion) return parsedState;

  const used = hints.used + 1;
  const removedChoiceValues = [...hints.removedChoiceValues];
  let revealedValue: string | null = null;
  if (question.mode === "multiple-choice") {
    const wrongChoice = question.choices.find(
      (choice) =>
        choice.value !== question.expectedAnswer &&
        !removedChoiceValues.includes(choice.value),
    );
    if (wrongChoice) removedChoiceValues.push(wrongChoice.value);
  } else if (question.mode === "typed") {
    revealedValue = prefix(question.expectedAnswer, used);
  } else {
    revealedValue =
      question.hintValue ??
      (question.prompt.kind === "locate"
        ? prefix(question.prompt.targetName, used)
        : null);
  }

  return sessionStateSchema.parse({
    ...parsedState,
    hints: {
      itemKey: itemKeyId(question.key),
      used,
      removedChoiceValues,
      revealedValue,
    },
    totalHintsUsed: parsedState.totalHintsUsed + 1,
  });
}

export { applyHint as useHint };

function isCorrectAnswer(question: GameQuestion, answer: string): boolean {
  if (
    question.mode === "multiple-choice" ||
    question.mode.includes("map-locate")
  ) {
    return answer === question.expectedAnswer;
  }
  return matchesPersianAnswer(answer, [
    question.expectedAnswer,
    ...question.acceptedAnswers,
  ]);
}

export function submitAnswer(
  state: SessionState,
  submittedAnswer: string,
  context: GameContext,
): SessionState {
  const parsedState = sessionStateSchema.parse(state);
  contextAt(context);
  const answer = answerTextSchema.parse(submittedAnswer);
  const question = currentQuestion(parsedState);
  if (!question) {
    throw new Error("Cannot submit an answer when the session is not active.");
  }

  const correct = isCorrectAnswer(question, answer);
  const hints = currentQuestionHints(parsedState, question);
  const answers = [
    ...parsedState.answers,
    {
      itemKey: itemKeyId(question.key),
      correct,
      firstTry: !question.retry,
      hintsUsed: hints.used,
    },
  ];
  const queue = [...parsedState.queue];
  if (!correct && !question.retry) {
    queue.push({ ...question, retry: true });
  }
  const cursor = parsedState.cursor + 1;
  const status = cursor >= queue.length ? "ready-to-finish" : "active";

  return sessionStateSchema.parse({
    ...parsedState,
    status,
    queue,
    cursor,
    answers,
    hints: {
      itemKey: queue[cursor] ? itemKeyId(queue[cursor].key) : null,
      used: 0,
      removedChoiceValues: [],
      revealedValue: null,
    },
  });
}

export function calculateStars(
  accuracy: number,
  hintsUsed: number,
): 0 | 1 | 2 | 3 {
  const parsedAccuracy = z.number().finite().min(0).max(1).parse(accuracy);
  const parsedHints = z.number().int().nonnegative().parse(hintsUsed);
  if (
    parsedAccuracy >= GAME_CONFIG.stars.three.minFirstTryAccuracy &&
    parsedHints <= GAME_CONFIG.stars.three.maxHints
  ) {
    return 3;
  }
  if (parsedAccuracy >= GAME_CONFIG.stars.two.minFirstTryAccuracy) return 2;
  if (parsedAccuracy >= GAME_CONFIG.stars.one.minFirstTryAccuracy) return 1;
  return 0;
}

export function xpForAnswer(input: {
  correct: boolean;
  firstTry: boolean;
  isNew: boolean;
  difficulty: number;
}): number {
  const parsed = z
    .strictObject({
      correct: z.boolean(),
      firstTry: z.boolean(),
      isNew: z.boolean(),
      difficulty: z.number().int().min(1).max(3),
    })
    .parse(input);
  if (!parsed.correct) return GAME_CONFIG.xp.incorrect;
  if (!parsed.firstTry || !parsed.isNew) return GAME_CONFIG.xp.repetition;
  return GAME_CONFIG.xp.newLearningByDifficulty[parsed.difficulty as 1 | 2 | 3];
}

function finishTransition(
  state: SessionState,
  context: GameContext,
): { state: SessionState; result: LevelResult } {
  const parsedState = sessionStateSchema.parse(state);
  const ctx = contextAt(context);
  if (parsedState.status === "finished" && parsedState.result) {
    return { state: parsedState, result: parsedState.result };
  }
  if (parsedState.status !== "ready-to-finish") {
    throw new Error(
      "A level can finish only after all initial and retry questions.",
    );
  }

  const firstAnswers = new Map<string, boolean>();
  for (const answer of parsedState.answers) {
    if (answer.firstTry) firstAnswers.set(answer.itemKey, answer.correct);
  }
  const initialStateByKey = new Map(
    parsedState.initialItemStates.map((itemState) => [
      itemKeyId(itemState.key),
      itemState,
    ]),
  );
  const itemStateUpdates = parsedState.initialQuestions.map((question) => {
    const key = itemKeyId(question.key);
    const previous =
      initialStateByKey.get(key) ??
      createInitialItemState(question.key, parsedState.startedAt);
    return reviewItem(previous, firstAnswers.get(key) ?? false, ctx.now);
  });
  const firstTryCorrect = [...firstAnswers.values()].filter(Boolean).length;
  const accuracy = firstTryCorrect / parsedState.initialQuestions.length;
  const stars = calculateStars(accuracy, parsedState.totalHintsUsed);
  const questionByKey = new Map(
    parsedState.initialQuestions.map((question) => [
      itemKeyId(question.key),
      question,
    ]),
  );
  const xp = parsedState.answers.reduce((total, answer) => {
    const question = questionByKey.get(answer.itemKey);
    return (
      total +
      xpForAnswer({
        correct: answer.correct,
        firstTry: answer.firstTry,
        isNew: question?.isNew ?? false,
        difficulty: question?.difficulty ?? 1,
      })
    );
  }, 0);

  let run = 0;
  let bestCorrectRun = 0;
  for (const answer of parsedState.answers) {
    run = answer.correct ? run + 1 : 0;
    bestCorrectRun = Math.max(bestCorrectRun, run);
  }
  let correctRunPrefix = 0;
  for (const answer of parsedState.answers) {
    if (!answer.correct) break;
    correctRunPrefix += 1;
  }
  let correctRunSuffix = 0;
  for (const answer of [...parsedState.answers].reverse()) {
    if (!answer.correct) break;
    correctRunSuffix += 1;
  }
  const dueReviewsSucceeded = parsedState.initialQuestions.filter(
    (question) => {
      const prior = initialStateByKey.get(itemKeyId(question.key));
      return (
        prior !== undefined &&
        prior.dueAt <= ctx.now &&
        firstAnswers.get(itemKeyId(question.key)) === true
      );
    },
  ).length;
  const result = levelResultSchema.parse({
    stars,
    xp,
    accuracy,
    hintsUsed: parsedState.totalHintsUsed,
    mistakes: parsedState.answers.filter((answer) => !answer.correct).length,
    answerCount: parsedState.answers.length,
    correctAnswers: parsedState.answers.filter((answer) => answer.correct)
      .length,
    bestCorrectRun,
    correctRunPrefix,
    correctRunSuffix,
    dueReviewsSucceeded,
    itemStateUpdates,
  });
  const finishedState = sessionStateSchema.parse({
    ...parsedState,
    status: "finished",
    result,
  });
  return { state: finishedState, result };
}

export function finish(state: SessionState, context: GameContext): LevelResult {
  return finishTransition(state, context).result;
}

/** Pure action dispatcher: (state, action, injected context) -> next state. */
export function transitionSession(
  state: SessionState,
  action: SessionAction,
  context: GameContext,
): SessionState {
  const parsedAction = sessionActionSchema.parse(action);
  switch (parsedAction.type) {
    case "submit-answer":
      return submitAnswer(state, parsedAction.answer, context);
    case "use-hint":
      return applyHint(state, context);
    case "finish":
      return finishTransition(state, context).state;
  }
}
