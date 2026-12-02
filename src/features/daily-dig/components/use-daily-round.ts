"use client";

import { type PowerUpContext, type PowerUpId, themeById } from "@repo/shared/contract";
import { useQuery } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { type DrawingController, useDrawingCanvas } from "~/features/canvas-engine";
import {
  fetchPeek,
  type HintRow,
  hintRows,
  type PeekFile,
  peekClassOf,
  usePowerUp,
} from "~/features/power-ups";
import { useTRPC } from "~/trpc/react";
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

export interface DailyPowerUpState {
  isLinked: boolean;
  loading: boolean;
  offers: ReturnType<typeof usePowerUp>["offers"];
  usesLeftToday: number;
  used: boolean;
  pick: (id: PowerUpId) => void;
  dialogProps: ReturnType<typeof usePowerUp>["dialogProps"];
  statusMessage: string | null;
  activePanel: "peek" | "hint" | null;
  peekClass: string | null;
  peekStatus: "loading" | "ready" | "error";
  peekFile: PeekFile | null;
  hintList: HintRow[];
  retryPeek: () => void;
  closePanel: () => void;
}

/**
 * Wires `usePowerUp` to the Daily round engine: pauses the round on open, resumes on cancel,
 * restarts the timer on apply, and loads the Peek doodle file or Depth hint rows for the round.
 */
export function useDailyPowerUp(
  view: Pick<
    DailyRoundView,
    "phase" | "round" | "practice" | "theme" | "powerUp" | "powerUpCallbacks"
  >,
  date: string,
): DailyPowerUpState {
  const trpc = useTRPC();
  const meQuery = useQuery({ ...trpc.profile.me.queryOptions(), retry: false });
  const isLinked = meQuery.data?.linked ?? false;

  const context = useMemo<PowerUpContext>(
    () => (view.practice ? { mode: "practice" } : { mode: "ranked", date, round: view.round }),
    [view.practice, date, view.round],
  );

  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [panel, setPanel] = useState<{
    round: number;
    practice: boolean;
    kind: "peek" | "hint";
  } | null>(null);
  const [peekAttempt, setPeekAttempt] = useState(0);
  const [peekState, setPeekState] = useState<{
    status: "loading" | "ready" | "error";
    file: PeekFile | null;
  }>({ status: "loading", file: null });

  const { onOpen, onCancel, onApplied } = view.powerUpCallbacks;

  const handleApplied = useCallback(
    (event: { powerUpId: PowerUpId; roundMs: number; message: string }) => {
      onApplied(event.powerUpId, event.roundMs);
      setStatusMessage(event.message);
      if (event.powerUpId === "peek" || event.powerUpId === "hint") {
        setPanel({ round: view.round, practice: view.practice, kind: event.powerUpId });
        if (event.powerUpId === "peek") {
          setPeekState({ status: "loading", file: null });
          setPeekAttempt((n) => n + 1);
        }
      }
    },
    [onApplied, view.round, view.practice],
  );

  const powerUp = usePowerUp({
    context,
    onOpen,
    onCancel,
    onApplied: handleApplied,
  });
  const { dismiss } = powerUp;

  useEffect(() => {
    if (powerUp.selected !== null && view.phase !== "paused") {
      dismiss();
    }
  }, [powerUp.selected, view.phase, dismiss]);

  const playing =
    view.phase === "drawing" || view.phase === "paused" || view.phase === "submitting";
  const activePanel =
    playing && panel && panel.round === view.round && panel.practice === view.practice
      ? panel.kind
      : null;

  const fullTheme = useMemo(
    () => (view.theme ? themeById(view.theme.themeId) : undefined),
    [view.theme],
  );
  const peekClass = useMemo(() => (fullTheme ? peekClassOf(fullTheme.classes) : null), [fullTheme]);
  const hintList = useMemo(() => (fullTheme ? hintRows(fullTheme.classes) : []), [fullTheme]);

  // Clear the round's status announcement once a new round begins.
  useEffect(() => {
    if (view.phase === "countdown" || view.phase === "ready") {
      setStatusMessage(null);
      setPanel(null);
    }
  }, [view.phase]);

  // Fetch the peek file only when Reference_Peek is active for this round.
  useEffect(() => {
    if (activePanel !== "peek" || !peekClass || peekAttempt < 0) return;
    let live = true;
    setPeekState({ status: "loading", file: null });
    void fetchPeek(peekClass).then(
      (file) => {
        if (live) setPeekState({ status: "ready", file });
      },
      () => {
        if (live) setPeekState({ status: "error", file: null });
      },
    );
    return () => {
      live = false;
    };
  }, [activePanel, peekClass, peekAttempt]);

  const retryPeek = useCallback(() => setPeekAttempt((n) => n + 1), []);
  const closePanel = useCallback(() => setPanel(null), []);

  return {
    isLinked,
    loading: meQuery.isPending || (isLinked && powerUp.loading),
    offers: powerUp.offers,
    usesLeftToday: powerUp.usesLeftToday,
    used: view.powerUp !== null,
    pick: powerUp.pick,
    dialogProps: powerUp.dialogProps,
    statusMessage,
    activePanel,
    peekClass,
    peekStatus: peekState.status,
    peekFile: peekState.file,
    hintList,
    retryPeek,
    closePanel,
  };
}
