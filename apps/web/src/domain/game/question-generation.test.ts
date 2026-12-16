import { describe, expect, it } from "vitest";
import { normalizePersianAnswer } from "./answer-normalization";
import { DAY_IN_MILLISECONDS } from "./config";
import { answerModeFor, generateQuestions } from "./question-generation";
import { createInitialItemState, reviewItem } from "./spaced-repetition";
import type { Skill } from "./model";
import { syntheticEntities } from "./test-fixtures";

describe("question generation", () => {
  const entities = syntheticEntities();
  const now = 20 * DAY_IN_MILLISECONDS;

  it("is deterministic for the same seed, tier, entities, states, and time", () => {
    const input = { entities, seed: 83, tier: "middle" as const, now };
    expect(generateQuestions(input)).toEqual(generateQuestions(input));
  });

  it("creates unique choices with one correct answer and prefers same-region distractors", () => {
    const questions = generateQuestions({
      entities,
      seed: 16,
      tier: "junior",
      now,
    });
    const entitiesByLabel = new Map(
      entities.flatMap((entity) => [
        [entity.names.fa, entity] as const,
        ...(entity.capital ? [[entity.capital.fa, entity] as const] : []),
      ]),
    );

    for (const question of questions) {
      expect(question.choices).toHaveLength(3);
      expect(
        new Set(
          question.choices.map(({ label }) => normalizePersianAnswer(label)),
        ).size,
      ).toBe(3);
      expect(
        question.choices.filter(
          ({ value }) => value === question.expectedAnswer,
        ),
      ).toHaveLength(1);
      expect(
        question.choices.every(
          ({ label }) =>
            entitiesByLabel.get(label)?.region ===
            entities.find(({ id }) => id === question.entityId)?.region,
        ),
      ).toBe(true);
    }
  });

  it("mixes new and due items when both pools have candidates", () => {
    const dueSkills = [
      "locate",
      "identify",
      "capital-to-country",
      "country-to-capital",
    ] as const satisfies readonly Skill[];
    const dueStates = dueSkills.map((skill) => {
      const key = { entityId: entities[0].id, skill } as const;
      const fresh = createInitialItemState(key, now - 3 * DAY_IN_MILLISECONDS);
      return reviewItem(fresh, true, now - 3 * DAY_IN_MILLISECONDS);
    });
    const questions = generateQuestions({
      entities,
      seed: 5,
      tier: "middle",
      itemStates: dueStates,
      now,
    });

    expect(questions).toHaveLength(6);
    expect(questions.some(({ isNew }) => isNew)).toBe(true);
    expect(questions.some(({ isNew }) => !isNew)).toBe(true);
  });

  it("offers capital skills only when capital data exists", () => {
    const withoutCapital = entities.map((entity, index) =>
      index === 0 ? { ...entity, capital: undefined } : entity,
    );
    const questions = generateQuestions({
      entities: withoutCapital,
      seed: 77,
      tier: "junior",
      now,
    });
    expect(
      questions.filter(
        ({ entityId, skill }) =>
          entityId === entities[0].id && skill.startsWith("capital-"),
      ),
    ).toEqual([]);
  });
});

describe("tier and mastery answer modes", () => {
  it.each([
    ["junior", 0, "locate", "multiple-choice", 3],
    ["junior", 5, "identify", "multiple-choice", 3],
    ["middle", 0, "identify", "multiple-choice", 4],
    ["middle", 2, "locate", "multiple-choice", 4],
    ["middle", 3, "identify", "typed", 0],
    ["middle", 3, "locate", "map-locate", 0],
    ["senior", 0, "identify", "multiple-choice", 4],
    ["senior", 1, "identify", "typed", 0],
    ["senior", 1, "locate", "unlabeled-map-locate", 0],
  ] as const)(
    "%s tier at box %i uses %s skill mode %s with %i options",
    (tier, box, skill, mode, optionCount) => {
      expect(answerModeFor(tier, box, skill)).toEqual({ mode, optionCount });
    },
  );
});
