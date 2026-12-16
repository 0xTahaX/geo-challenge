import type { Profile, ProfileCreate, ProfileUpdate } from "../storage/records";

export interface ProfileStore {
  list(): Promise<Profile[]>;
  get(profileId: string): Promise<Profile | null>;
  create(input: ProfileCreate): Promise<Profile>;
  update(profileId: string, patch: ProfileUpdate): Promise<Profile | null>;
  /** Atomically removes the profile and every progress record owned by it. */
  delete(profileId: string): Promise<boolean>;
}
