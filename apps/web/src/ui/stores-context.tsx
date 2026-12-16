"use client";

import { createContext, useContext } from "react";
import type { ProfileStore } from "@/domain/ports/profile-store";
import type { ProgressStore } from "@/domain/ports/progress-store";
import type { PinHasher } from "@/domain/ports/pin-hasher";

export interface ClientStoresState {
  stores: { profiles: ProfileStore; progress: ProgressStore } | null;
  pinHasher: PinHasher | null;
  persistent: boolean;
  loading: boolean;
  error: string | null;
}

export const StoresContext = createContext<ClientStoresState | null>(null);

export function useStores(): ClientStoresState {
  const context = useContext(StoresContext);
  if (!context) throw new Error("StoresProvider is missing.");
  return context;
}
