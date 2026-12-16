import type { ProfileStore } from "@/domain/ports/profile-store";

export async function deleteProfile(
  profileId: string,
  profileStore: ProfileStore,
): Promise<boolean> {
  return profileStore.delete(profileId);
}
