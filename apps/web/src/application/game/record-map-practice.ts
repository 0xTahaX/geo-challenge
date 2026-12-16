import {
  createInitialItemState,
  reviewItem,
  type ItemState,
  type MapPracticeSession,
  mapPracticeSessionSchema,
} from "@/domain/game";
import type { Clock } from "@/domain/ports/clock";
import type { ProgressStore } from "@/domain/ports/progress-store";

export async function recordMapPracticeProgress(
  profileId: string,
  session: MapPracticeSession,
  dependencies: {
    progressStore: Pick<ProgressStore, "getItemStates" | "saveItemStates">;
    clock: Clock;
  },
): Promise<ItemState[]> {
  const parsedProfileId = profileId.trim();
  if (parsedProfileId.length === 0 || parsedProfileId.length > 128) {
    throw new RangeError("Profile ID must be between 1 and 128 characters.");
  }
  const parsedSession = mapPracticeSessionSchema.parse(session);
  if (parsedSession.status !== "complete") {
    throw new RangeError("Only completed map practice rounds can be saved.");
  }

  const existingStates =
    await dependencies.progressStore.getItemStates(parsedProfileId);
  const statesByEntity = new Map(
    existingStates
      .filter(({ state }) => state.key.skill === "locate")
      .map(({ state }) => [state.key.entityId, state]),
  );
  for (const answer of parsedSession.answers) {
    const now = dependencies.clock.now();
    const current =
      statesByEntity.get(answer.targetId) ??
      createInitialItemState(
        { entityId: answer.targetId, skill: "locate" },
        now,
      );
    statesByEntity.set(
      answer.targetId,
      reviewItem(current, answer.correct, now),
    );
  }
  const updatedStates = parsedSession.answers.map((answer) => {
    const state = statesByEntity.get(answer.targetId);
    if (!state) throw new Error("Completed practice state is missing.");
    return state;
  });
  await dependencies.progressStore.saveItemStates(
    parsedProfileId,
    updatedStates,
  );
  return updatedStates;
}
