"use client";

import { useEffect } from "react";
import { useRecognizer } from "~/features/doodle-recognition";
import type { DailyRoundView } from "./use-daily-round";

/**
 * Loads the recogniser and feeds its top guess and load state to the run engine. It renders
 * nothing and is mounted only while a round can still be played, so the summary view never
 * starts the model. Remount it (change its key) to retry a failed load.
 */
export function RecognizerBridge({
  view,
}: {
  view: Pick<DailyRoundView, "engine" | "controller" | "phase">;
}) {
  const { engine, controller, phase } = view;
  const { guess, status } = useRecognizer(controller.recognitionSource, {
    enabled: phase === "drawing",
  });

  useEffect(() => {
    if (status === "ready") engine.modelStatus("ready");
    else if (status === "error") engine.modelStatus("error");
    else engine.modelStatus("loading");
  }, [engine, status]);

  useEffect(() => {
    engine.setGuess(guess);
  }, [engine, guess]);

  return null;
}
