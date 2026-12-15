"use client";

// The words the page's error boundary says (docs/PLANO.md 4.6: a page by token has its own), given by the server in the
// layout above it, so no catalog reaches the browser and the boundary still speaks when the page could not be drawn.
import { createContext, useContext, type ReactNode } from "react";

export interface BrokenWords {
  title: string;
  line: string;
  retry: string;
}

const Words = createContext<BrokenWords | null>(null);

export function BrokenWordsProvider({ words, children }: { words: BrokenWords; children: ReactNode }) {
  return <Words.Provider value={words}>{children}</Words.Provider>;
}

export function useBrokenWords(): BrokenWords | null {
  return useContext(Words);
}
