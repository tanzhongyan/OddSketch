"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { type DrawingController, useDrawingCanvas } from "~/features/canvas-engine";
import { createRunEngine, type RunEngine, type RunSnapshot } from "../run/engine";
import type { RunToday } from "../run/model";
import { browserStore } from "../run/pending-queue";
import type { DailyRunPort } from "../run/port";

export interface DailyRoundView extends RunSnapshot {
  controller: DrawingController;
  /** True while a round can still be played, so the recogniser should be loaded. */
  recognizerNeeded: boolean;
  /** Changes on every model retry so the recogniser bridge reloads. */
  recognizerAttempt: number;
  engine: RunEngine;
  start(): void;
  submit(): void;
  digDone(): void;
  retryDistribution(): void;
  next(): void;
  retryModel(): void;
  practise(): void;
  exitPractice(): void;
  refetchToday(): void;
  /** The power-ups hook callbacks (`onOpen`, `onCancel`, `onApplied`), already bound to the round. */
  powerUpCallbacks: {
    onOpen(): void;
    onCancel(): void;
    onApplied(powerUpId: string, roundMs: number): void;
  };
}

export interface UseDailyRoundOptions {
  today: RunToday;
  port: DailyRunPort;
  /** Reads the port's own copy of today once after mount. Needed while the port is a fixture. */
  syncOnMount?: boolean;
}

/**
 * Binds the run engine to React: the clock, the pending-round store, the drawing canvas and the
 * browser's visibility and online events. Every decision lives in `createRunEngine`.
 */
export function useDailyRound({
  today,
  port,
  syncOnMount = false,
}: UseDailyRoundOptions): DailyRoundView {
  const controllerRef = useRef<DrawingController | null>(null);
  const [engine] = useState(() =>
    createRunEngine({
      today,
      port,
      store: browserStore(),
      getDrawing: () => controllerRef.current?.snapshot() ?? [],
    }),
  );
  const snapshot = useSyncExternalStore(engine.subscribe, engine.getSnapshot, engine.getSnapshot);
  const controller = useDrawingCanvas({ disabled: snapshot.phase !== "drawing" });
  controllerRef.current = controller;
  const [recognizerAttempt, setAttempt] = useState(0);

  useEffect(() => {
    void engine.recover();
    if (syncOnMount) void engine.refetchToday();
    const onVisible = () => {
      if (document.visibilityState === "visible") engine.tick();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", engine.online);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", engine.online);
      engine.dispose();
    };
  }, [engine, syncOnMount]);

  // A new round starts on a blank canvas.
  const { phase } = snapshot;
  useEffect(() => {
    if (phase === "countdown") controllerRef.current?.reset();
  }, [phase]);

  const retryModel = useCallback(() => {
    setAttempt((n) => n + 1);
    engine.retryModel();
  }, [engine]);

  return {
    ...snapshot,
    controller,
    recognizerNeeded: phase !== "summary",
    recognizerAttempt,
    engine,
    start: engine.start,
    submit: engine.submit,
    digDone: engine.digDone,
    retryDistribution: engine.retryDistribution,
    next: engine.next,
    retryModel,
    practise: engine.practise,
    exitPractice: engine.exitPractice,
    refetchToday: () => void engine.refetchToday(),
    powerUpCallbacks: {
      onOpen: engine.powerUpOpen,
      onCancel: engine.powerUpCancel,
      onApplied: engine.powerUpApplied,
    },
  };
}
