import type { ProfileStore } from "@/domain/ports/profile-store";

export async function listProfiles(profileStore: ProfileStore) {
  return profileStore.list();
}
