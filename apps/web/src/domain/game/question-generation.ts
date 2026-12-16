import { z } from "zod";
import { GAME_CONFIG } from "./config";
import { normalizePersianAnswer } from "./answer-normalization";
import { createSeededRng, shuffle, type Rng } from "./rng";
import {
  epochMillisecondsSchema,
  gameEntitySchema,
  gameQuestionSchema,
  itemKeyId,
  itemStateSchema,
  seedSchema,
  skillSchema,
  tierSchema,
  type AnswerMode,
  type GameEntity,
  type GameQuestion,
  type ItemKey,
  type ItemState,
  type QuestionPrompt,
  type Skill,
  type Tier,
} from "./model";

const questionCountSchema = z
  .number()
  .int()
  .min(GAME_CONFIG.level.minQuestions)
  .max(GAME_CONFIG.level.maxQuestions);

const generationInputSchema = z
  .strictObject({
    entities: z.array(gameEntitySchema).min(1),
    seed: seedSchema,
    tier: tierSchema,
    itemStates: z.array(itemStateSchema),
    now: epochMillisecondsSchema,
    count: questionCountSchema.optional(),
  })
  .superRefine(({ entities, itemStates }, context) => {
    if (new Set(entities.map(({ id }) => id)).size !== entities.length) {
      context.addIssue({
        code: "custom",
        path: ["entities"],
        message: "Game entity IDs must be unique",
      });
    }
    if (
      new Set(itemStates.map(({ key }) => itemKeyId(key))).size !==
      itemStates.length
    ) {
      context.addIssue({
        code: "custom",
        path: ["itemStates"],
        message: "Item states must have unique item keys",
      });
    }
  });

export class GameEngineError extends Error {
  constructor(
    readonly code: "INSUFFICIENT_ITEMS" | "INSUFFICIENT_DISTRACTORS",
    message: string,
  ) {
    super(message);
    this.name = "GameEngineError";
  }
}

interface Candidate {
  key: ItemKey;
  entity: GameEntity;
  state?: ItemState;
}

export interface GenerateQuestionsInput {
  entities: readonly GameEntity[];
  seed: number;
  tier: Tier;
  itemStates?: readonly ItemState[];
  now: number;
  count?: number;
}

export function answerModeFor(
  tier: Tier,
  box: number,
  skill: Skill,
): { mode: AnswerMode; optionCount: number } {
  const parsedTier = tierSchema.parse(tier);
  const parsedSkill = skillSchema.parse(skill);
  const parsedBox = z.number().int().min(0).max(5).parse(box);

  if (parsedTier === "junior") {
    return { mode: "multiple-choice", optionCount: 3 };
  }
  if (parsedTier === "middle") {
    if (parsedBox <= 2) return { mode: "multiple-choice", optionCount: 4 };
    return parsedSkill === "locate"
      ? { mode: "map-locate", optionCount: 0 }
      : { mode: "typed", optionCount: 0 };
  }
  if (parsedBox === 0) {
    return { mode: "multiple-choice", optionCount: 4 };
  }
  return parsedSkill === "locate"
    ? { mode: "unlabeled-map-locate", optionCount: 0 }
    : { mode: "typed", optionCount: 0 };
}

function availableSkills(entity: GameEntity): Skill[] {
  const skills: Skill[] = ["locate", "identify"];
  if (entity.capital) {
    skills.push("capital-to-country", "country-to-capital");
  }
  return skills;
}

function collectCandidates(
  entities: readonly GameEntity[],
  states: readonly ItemState[],
  now: number,
): { fresh: Candidate[]; due: Candidate[] } {
  const stateByKey = new Map(
    states.map((state) => [itemKeyId(state.key), state]),
  );
  const fresh: Candidate[] = [];
  const due: Candidate[] = [];

  for (const entity of [...entities].sort((left, right) =>
    left.id.localeCompare(right.id),
  )) {
    for (const skill of availableSkills(entity)) {
      const key: ItemKey = { entityId: entity.id, skill };
      const state = stateByKey.get(itemKeyId(key));
      if (!state || state.box === 0) {
        fresh.push({ key, entity, state });
      } else if (state.dueAt <= now) {
        due.push({ key, entity, state });
      }
    }
  }

  return { fresh, due };
}

function takeMixedCandidates(
  fresh: Candidate[],
  due: Candidate[],
  count: number,
  rng: Rng,
): Candidate[] {
  const freshDeck = shuffle(fresh, rng);
  const dueDeck = shuffle(due, rng);
  const selected: Candidate[] = [];
  let takeFreshNext = freshDeck.length > 0;

  while (selected.length < count) {
    if (takeFreshNext && freshDeck.length > 0) {
      selected.push(freshDeck.shift() as Candidate);
    } else if (!takeFreshNext && dueDeck.length > 0) {
      selected.push(dueDeck.shift() as Candidate);
    } else if (freshDeck.length > 0) {
      selected.push(freshDeck.shift() as Candidate);
    } else if (dueDeck.length > 0) {
      selected.push(dueDeck.shift() as Candidate);
    }
    takeFreshNext = !takeFreshNext;
  }

  return selected;
}

function promptFor(entity: GameEntity, skill: Skill): QuestionPrompt {
  switch (skill) {
    case "locate":
      return { kind: "locate", targetName: entity.names.fa };
    case "identify":
      return { kind: "identify", targetEntityId: entity.id };
    case "capital-to-country":
      return {
        kind: "capital-to-country",
        capitalName: entity.capital?.fa ?? "",
      };
    case "country-to-capital":
      return {
        kind: "country-to-capital",
        countryName: entity.names.fa,
      };
  }
}

function answerValue(
  entity: GameEntity,
  skill: Skill,
  mode: AnswerMode,
): string {
  if (mode === "multiple-choice" && skill !== "country-to-capital") {
    return entity.id;
  }
  if (mode === "map-locate" || mode === "unlabeled-map-locate") {
    return entity.id;
  }
  return skill === "country-to-capital"
    ? (entity.capital?.fa ?? "")
    : entity.names.fa;
}

function acceptedAnswers(
  entity: GameEntity,
  skill: Skill,
  mode: AnswerMode,
): string[] {
  if (mode !== "typed") return [];
  return skill === "country-to-capital"
    ? [entity.capital?.fa ?? "", ...(entity.capital?.aliasesFa ?? [])]
    : [entity.names.fa, ...entity.names.aliasesFa];
}

function choiceLabel(entity: GameEntity, skill: Skill): string | null {
  return skill === "country-to-capital"
    ? (entity.capital?.fa ?? null)
    : entity.names.fa;
}

function makeChoices(
  target: GameEntity,
  skill: Skill,
  optionCount: number,
  entities: readonly GameEntity[],
  rng: Rng,
): GameQuestion["choices"] {
  const sameRegion = entities.filter(
    (entity) =>
      entity.id !== target.id &&
      target.region !== null &&
      entity.region === target.region,
  );
  const otherRegions = entities.filter(
    (entity) => entity.id !== target.id && !sameRegion.includes(entity),
  );
  const ordered = [...shuffle(sameRegion, rng), ...shuffle(otherRegions, rng)];
  const choices: GameQuestion["choices"] = [];
  const seenLabels = new Set<string>();

  for (const entity of [target, ...ordered]) {
    const label = choiceLabel(entity, skill);
    if (!label) continue;
    const normalized = normalizePersianAnswer(label);
    if (seenLabels.has(normalized)) continue;
    seenLabels.add(normalized);
    choices.push({
      value: skill === "country-to-capital" ? label : entity.id,
      label,
    });
    if (choices.length === optionCount) break;
  }

  if (choices.length !== optionCount) {
    throw new GameEngineError(
      "INSUFFICIENT_DISTRACTORS",
      `Need ${optionCount - 1} unique distractors for ${target.id}/${skill}.`,
    );
  }
  return shuffle(choices, rng);
}

function makeQuestion(
  candidate: Candidate,
  tier: Tier,
  entities: readonly GameEntity[],
  rng: Rng,
): GameQuestion {
  const box = candidate.state?.box ?? 0;
  const { mode, optionCount } = answerModeFor(tier, box, candidate.key.skill);
  const choices =
    mode === "multiple-choice"
      ? makeChoices(
          candidate.entity,
          candidate.key.skill,
          optionCount,
          entities,
          rng,
        )
      : [];

  return gameQuestionSchema.parse({
    key: candidate.key,
    entityId: candidate.entity.id,
    skill: candidate.key.skill,
    box,
    difficulty: candidate.entity.difficulty,
    isNew: !candidate.state || candidate.state.box === 0,
    mode,
    prompt: promptFor(candidate.entity, candidate.key.skill),
    hintValue: candidate.entity.region,
    choices,
    expectedAnswer: answerValue(candidate.entity, candidate.key.skill, mode),
    acceptedAnswers: acceptedAnswers(
      candidate.entity,
      candidate.key.skill,
      mode,
    ),
    retry: false,
  });
}

export function generateQuestions(
  input: GenerateQuestionsInput,
): GameQuestion[] {
  const parsed = generationInputSchema.parse({
    ...input,
    itemStates: input.itemStates ?? [],
    count: input.count ?? GAME_CONFIG.level.defaultQuestions,
  });
  const count = parsed.count ?? GAME_CONFIG.level.defaultQuestions;
  const { fresh, due } = collectCandidates(
    parsed.entities,
    parsed.itemStates,
    parsed.now,
  );
  if (fresh.length + due.length < count) {
    throw new GameEngineError(
      "INSUFFICIENT_ITEMS",
      `Need ${count} available item keys; found ${fresh.length + due.length}.`,
    );
  }

  const rng = createSeededRng(parsed.seed);
  const selected = takeMixedCandidates(fresh, due, count, rng);
  return selected.map((candidate) =>
    makeQuestion(candidate, parsed.tier, parsed.entities, rng),
  );
}

export function generateQuestionsWithRng(
  input: Omit<GenerateQuestionsInput, "seed">,
  rng: Rng,
): GameQuestion[] {
  const parsed = generationInputSchema.parse({
    ...input,
    seed: 0,
    itemStates: input.itemStates ?? [],
    count: input.count ?? GAME_CONFIG.level.defaultQuestions,
  });
  const count = parsed.count ?? GAME_CONFIG.level.defaultQuestions;
  const { fresh, due } = collectCandidates(
    parsed.entities,
    parsed.itemStates,
    parsed.now,
  );
  if (fresh.length + due.length < count) {
    throw new GameEngineError(
      "INSUFFICIENT_ITEMS",
      `Need ${count} available item keys; found ${fresh.length + due.length}.`,
    );
  }
  return takeMixedCandidates(fresh, due, count, rng).map((candidate) =>
    makeQuestion(candidate, parsed.tier, parsed.entities, rng),
  );
}
