import { z } from "zod";
import { DAY_IN_MILLISECONDS, GAME_CONFIG } from "./config";
import {
  epochMillisecondsSchema,
  itemKeySchema,
  itemStateSchema,
  masteryLabelSchema,
  type ItemKey,
  type ItemState,
  type MasteryLabel,
} from "./model";

const reviewInputSchema = z.strictObject({
  state: itemStateSchema,
  correct: z.boolean(),
  now: epochMillisecondsSchema,
});

export function createInitialItemState(key: ItemKey, now: number): ItemState {
  return itemStateSchema.parse({
    key: itemKeySchema.parse(key),
    box: 0,
    dueAt: epochMillisecondsSchema.parse(now),
    correctStreak: 0,
    lapses: 0,
    lastSeenAt: null,
    updatedAt: now,
    schemaVersion: 1,
  });
}

/** Applies one completed first-attempt review and returns a new state value. */
export function reviewItem(
  state: ItemState,
  correct: boolean,
  now: number,
): ItemState {
  const input = reviewInputSchema.parse({ state, correct, now });
  const nextBox = input.correct ? Math.min(5, input.state.box + 1) : 1;
  const intervalDays = input.correct
    ? GAME_CONFIG.srs.intervalDays[nextBox - 1]
    : GAME_CONFIG.srs.intervalDays[0];

  return itemStateSchema.parse({
    ...input.state,
    box: nextBox,
    dueAt: input.now + intervalDays * DAY_IN_MILLISECONDS,
    correctStreak: input.correct ? input.state.correctStreak + 1 : 0,
    lapses: input.correct ? input.state.lapses : input.state.lapses + 1,
    lastSeenAt: input.now,
    updatedAt: input.now,
    schemaVersion: 1,
  });
}

export function dueItems(
  states: readonly ItemState[],
  now: number,
): ItemState[] {
  const parsedNow = epochMillisecondsSchema.parse(now);
  const parsedStates = z.array(itemStateSchema).parse(states);
  return parsedStates
    .filter((state) => state.box > 0 && state.dueAt <= parsedNow)
    .sort(
      (left, right) =>
        left.dueAt - right.dueAt ||
        left.key.entityId.localeCompare(right.key.entityId) ||
        left.key.skill.localeCompare(right.key.skill),
    );
}

export function masteryLabel(box: number): MasteryLabel {
  const parsedBox = z.number().int().min(0).max(5).parse(box);
  if (parsedBox <= 1) return masteryLabelSchema.parse("weak");
  if (parsedBox <= 3) return masteryLabelSchema.parse("learning");
  return masteryLabelSchema.parse("mastered");
}
