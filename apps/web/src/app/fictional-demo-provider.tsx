import type { ReactNode } from "react";
import { fixtureContent } from "@/infrastructure/content-static/fixture-content";
import { GameContentProvider as UiGameContentProvider } from "@/ui/game-content-context";

/** Route-local composition boundary for the explicitly fictional public demo. */
export function FictionalDemoProvider({ children }: { children: ReactNode }) {
  return (
    <UiGameContentProvider
      mode="fixture"
      content={fixtureContent}
      isFictionalDemo
    >
      {children}
    </UiGameContentProvider>
  );
}
