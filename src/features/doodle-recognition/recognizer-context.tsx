"use client";

import { createContext, useContext } from "react";
import { preloadRecognizer, recognizeDoodle } from "./recognizer";
import type { Recognizer } from "./types";

const appRecognizer: Recognizer = { recognizeDoodle, preloadRecognizer };

const RecognizerContext = createContext<Recognizer>(appRecognizer);

/** Swaps the recognizer for a subtree. Stories and tests pass `createFakeRecognizer(...)`. */
export function RecognizerProvider({
  recognizer,
  children,
}: {
  recognizer: Recognizer;
  children: React.ReactNode;
}) {
  return <RecognizerContext.Provider value={recognizer}>{children}</RecognizerContext.Provider>;
}

/** The recognizer in scope: the provider's, or the worker-backed one the app uses. */
export function useRecognizerPort(): Recognizer {
  return useContext(RecognizerContext);
}
