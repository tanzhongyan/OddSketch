"use client";

import { useEffect, useState } from "react";
import { INFERENCE_INTERVAL_MS, POLL_MS } from "../constants";
import { createRecognitionLoop } from "../recognition-loop";
import { useRecognizerPort } from "../recognizer-context";
import type { Guess, RecognitionSource, Recognizer, RecognizerStatus } from "../types";

export interface UseRecognizerOptions {
  /** False stops inference (after a Submit, off turn). The last guess stays. Default true. */
  enabled?: boolean;
  intervalMs?: number;
  /** Overrides the recognizer in scope. */
  recognizer?: Recognizer;
}

/**
 * Starts loading the model, then keeps the top guess for `source` current while enabled.
 * `guess` is null for a blank canvas and until the first run finishes (R2.5 to R2.8).
 */
export function useRecognizer(
  source: RecognitionSource,
  options: UseRecognizerOptions = {},
): { guess: Guess | null; status: RecognizerStatus } {
  const { enabled = true, intervalMs = INFERENCE_INTERVAL_MS } = options;
  const inScope = useRecognizerPort();
  const recognizer = options.recognizer ?? inScope;
  const [guess, setGuess] = useState<Guess | null>(null);
  const [status, setStatus] = useState<RecognizerStatus>("idle");

  useEffect(() => {
    let current = true;
    setStatus("loading");
    recognizer.preloadRecognizer().then(
      () => current && setStatus("ready"),
      () => current && setStatus("error"),
    );
    return () => {
      current = false;
    };
  }, [recognizer]);

  useEffect(() => {
    if (!enabled || status !== "ready") return;
    setGuess(null);
    const loop = createRecognitionLoop({
      source,
      recognizer,
      intervalMs,
      pollMs: POLL_MS,
      onGuess: setGuess,
    });
    loop.start();
    return () => loop.stop();
  }, [enabled, status, source, recognizer, intervalMs]);

  return { guess, status };
}
