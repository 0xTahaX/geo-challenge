import { dueItems as selectDueItems, type ItemState } from "@/domain/game";
import type { Clock } from "@/domain/ports";
import type { ProgressStore } from "@/domain/ports/progress-store";
import type { StoredItemState } from "@/domain/storage/records";

export async function getDueItems(
  profileId: string,
  dependencies: { progressStore: ProgressStore; clock: Clock },
): Promise<StoredItemState[]> {
  const stored = await dependencies.progressStore.getItemStates(profileId);
  const dueKeys = new Set(
    selectDueItems(
      stored.map(({ state }) => state satisfies ItemState),
      dependencies.clock.now(),
    ).map((state) => JSON.stringify([state.key.entityId, state.key.skill])),
  );
  return stored.filter(({ itemKeyId }) => dueKeys.has(itemKeyId));
}
