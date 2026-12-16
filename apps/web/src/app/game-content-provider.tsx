import type { ReactNode } from "react";
import { resolveContentMode } from "@/domain/ports/game-content-source";
import {
  fixtureContent,
  emptyVerifiedContent,
} from "@/infrastructure/content-static/fixture-content";
import { GameContentProvider as UiContentProvider } from "@/ui/game-content-context";

const mode = resolveContentMode({
  configuredMode: process.env.NEXT_PUBLIC_CONTENT_MODE,
  production: process.env.NODE_ENV === "production",
  preview: process.env.VERCEL_ENV === "preview",
});
const content = mode === "fixture" ? fixtureContent : emptyVerifiedContent;

export function GameContentProvider({ children }: { children: ReactNode }) {
  return (
    <UiContentProvider mode={mode} content={content}>
      {children}
    </UiContentProvider>
  );
}
