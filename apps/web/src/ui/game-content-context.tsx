"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import type {
  ContentMode,
  GameContent,
} from "@/domain/ports/game-content-source";

const GameContentContext = createContext<{
  mode: ContentMode;
  content: GameContent;
} | null>(null);

export function GameContentProvider({
  children,
  mode,
  content,
}: {
  children: ReactNode;
  mode: ContentMode;
  content: GameContent;
}) {
  const value = useMemo(() => ({ mode, content }), [content, mode]);
  return (
    <GameContentContext.Provider value={value}>
      {children}
    </GameContentContext.Provider>
  );
}

export function useGameContent() {
  const value = useContext(GameContentContext);
  if (!value) throw new Error("GameContentProvider is missing.");
  return value;
}
