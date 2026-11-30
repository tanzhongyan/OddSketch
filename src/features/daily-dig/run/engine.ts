import type { Drawing } from "~/features/canvas-engine";
import { type Guess, submitState } from "~/shared/components/crayon/submit-state";
import type { KeyValueStore } from "../pending";
import {
  initialRound,
  type RoundEvent,
  type RoundPhase,
  type RoundState,
  roundClock,
  roundReducer,
} from "../round";
import { utcDate } from "../schedule";
import { classifySubmitError, planRetry } from "../submit-outcome";
import {
  type LoadStatus,
  ROUNDS_PER_RUN,
  type RunDistribution,
  type RunResult,
  type RunSubmitInput,
  type RunSummary,
  type RunTheme,
  type RunToday,
} from "./model";
import { loadPendingRounds, removePendingRound, savePendingRound } from "./pending-queue";
import type { DailyRunPort } from "./port";

/** How often the round clock is checked. The clock itself is monotonic, so this only sets how fresh the display is. */
export const TICK_MS = 100;

export type RunPhase = RoundPhase | "dig" | "others" | "summary" | "practice-done";
type Stage = "dig" | "others" | "summary" | "practice-done";
type ModelState = "loading" | "ready" | "error";

export interface Loadable<T> {
  status: LoadStatus;
  data: T | undefined;
}

export interface RunSnapshot {
  phase: RunPhase;
  /** 1 to 7 in the ranked run; the practice counter while practising. */
  round: number;
  practice: boolean;
  theme: RunTheme | null;
  results: RunResult[];
  lastResult: RunResult | null;
  previousTotal: number;
  countdownStep: 3 | 2 | 1 | null;
  secondsLeft: number;
  guess: Guess | null;
  canSubmit: boolean;
  message: string | null;
  startPressed: boolean;
  distribution: Loadable<RunDistribution>;
  summary: Loadable<RunSummary>;
}

export interface RunEngineOptions {
  today: RunToday;
  port: DailyRunPort;
  store: KeyValueStore;
  getDrawing: () => Drawing;
  /** Monotonic milliseconds. */
  now?: () => number;
  /** The wall clock, used only to name the day a round started on. */
  clock?: () => Date;
  ensureSession?: () => Promise<{ ok: boolean }>;
}

export interface RunEngine {
  subscribe(listener: () => void): () => void;
  getSnapshot(): RunSnapshot;
  modelStatus(status: ModelState): void;
  setGuess(guess: Guess | null): void;
  start(): void;
  submit(): void;
  digDone(): void;
  retryDistribution(): void;
  next(): void;
  retryModel(): void;
  practise(): void;
  /** Ends practice and returns to the summary, or to the next ranked round. */
  exitPractice(): void;
  online(): void;
  /** Checks the clock now; the page calls it when the tab becomes visible again. */
  tick(): void;
  /** Sends rounds saved by an earlier page load, in round order. Call once after mount. */
  recover(): Promise<void>;
  refetchToday(): Promise<void>;
  dispose(): void;
}

const idle = <T>(): Loadable<T> => ({ status: "pending", data: undefined });

export function createRunEngine(options: RunEngineOptions): RunEngine {
  const { port, store, getDrawing } = options;
  const now = options.now ?? (() => performance.now());
  const clock = options.clock ?? (() => new Date());

  let today = options.today;
  let results: RunResult[] = [...today.rounds];
  let practice = false;
  let practiceRound = 1;
  let model: ModelState = "loading";
  let guess: Guess | null = null;
  let answer: Pick<RunSubmitInput, "label" | "confidence"> = { label: null, confidence: 0 };
  let roundDate = today.date;
  let stage: Stage = "dig";
  let message: string | null = null;
  let distribution: Loadable<RunDistribution> = idle();
  let summary: Loadable<RunSummary> = idle();
  let signInRetried = false;
  let sending = false;
  let timer: ReturnType<typeof setInterval> | null = null;
  let previousTotal = 0;
  let lastResult: RunResult | null = null;
  let snapshot: RunSnapshot;
  const listeners = new Set<() => void>();

  let rs: RoundState = initialRound();

  const nextRound = () => results.length + 1;
  const complete = () => results.length >= ROUNDS_PER_RUN;
  const roundNumber = () => (practice ? practiceRound : nextRound());

  const build = (): RunSnapshot => {
    const phase: RunPhase = rs.phase === "result" ? stage : rs.phase;
    const round = roundNumber();
    const { countdownStep, secondsLeft } = roundClock(rs, now());
    const theme = today.themes[(round - 1) % ROUNDS_PER_RUN] ?? null;
    return {
      phase,
      round,
      practice,
      theme,
      results,
      lastResult,
      previousTotal,
      countdownStep,
      secondsLeft,
      guess,
      canSubmit: phase === "drawing" && submitState({ canvasEmpty: false, guess }).kind === "ready",
      message,
      startPressed: rs.startPressed,
      distribution,
      summary,
    };
  };

  const emit = () => {
    snapshot = build();
    for (const listener of listeners) listener();
  };

  const stopTimer = () => {
    if (timer !== null) clearInterval(timer);
    timer = null;
  };
  const syncTimer = () => {
    const running = rs.phase === "countdown" || rs.phase === "drawing";
    if (running && timer === null) timer = setInterval(() => engine.tick(), TICK_MS);
    if (!running) stopTimer();
  };

  const loadDistribution = (date: string, round: number) => {
    distribution = { status: "pending", data: undefined };
    port.distribution({ date, round }).then(
      (data) => {
        if (distribution.status !== "pending") return;
        distribution = { status: "success", data };
        emit();
      },
      () => {
        distribution = { status: "error", data: undefined };
        emit();
      },
    );
  };
  const loadSummary = () => {
    summary = { status: "pending", data: undefined };
    port.summary({ date: today.date }).then(
      (data) => {
        summary = { status: "success", data };
        emit();
      },
      () => {
        summary = { status: "error", data: undefined };
        emit();
      },
    );
  };

  const reset = (asPractice: boolean) => {
    practice = asPractice;
    rs = initialRound({ practice: asPractice });
    guess = null;
    message = null;
    if (model === "ready") rs = roundReducer(rs, { type: "MODEL_READY", nowMs: now() });
    if (model === "error") rs = roundReducer(rs, { type: "MODEL_FAILED" });
  };

  const showSummary = () => {
    rs = roundReducer(initialRound(), { type: "RECOVERED", result: null });
    stage = "summary";
    loadSummary();
  };

  const record = (result: RunResult) => {
    results = [...results.filter((r) => r.round !== result.round), result].sort(
      (a, b) => a.round - b.round,
    );
  };

  const failMessage = "That dig could not be saved. Go back to today and play the next round.";

  const send = (input: RunSubmitInput) => {
    if (sending) return;
    sending = true;
    port.submit(input).then(
      (result) => {
        sending = false;
        removePendingRound(store, input.date, input.round);
        previousTotal = results.at(-1)?.totalMetres ?? 0;
        record(result);
        lastResult = result;
        if (rs.phase === "submitting") {
          stage = "dig";
          rs = roundReducer(rs, { type: "SUBMIT_OK", result });
        }
        emit();
      },
      (error: unknown) => {
        sending = false;
        const plan = planRetry(classifySubmitError(error), { signInRetried });
        if (plan.action === "wait-online") {
          rs = roundReducer(rs, { type: "SUBMIT_OFFLINE" });
        } else if (plan.action === "resend-after") {
          setTimeout(() => send(input), plan.ms);
        } else if (plan.action === "sign-in-then-resend") {
          signInRetried = true;
          void (options.ensureSession?.() ?? Promise.resolve({ ok: true })).then(() => send(input));
        } else {
          removePendingRound(store, input.date, input.round);
          message = failMessage;
          rs = roundReducer(rs, { type: "SUBMIT_REJECTED", message: failMessage });
        }
        emit();
      },
    );
  };

  const beginSubmit = () => {
    if (practice) {
      stage = "practice-done";
      rs = roundReducer(rs, { type: "SUBMIT_OK", result: null });
      return;
    }
    const input: RunSubmitInput = {
      date: roundDate,
      round: nextRound(),
      drawing: getDrawing(),
      ...answer,
    };
    savePendingRound(store, input);
    send(input);
  };

  const apply = (event: RoundEvent) => {
    const before = rs.phase;
    rs = roundReducer(rs, event);
    if (before === "drawing" && rs.phase === "submitting") beginSubmit();
    syncTimer();
    emit();
  };

  const recover = async () => {
    const entries = loadPendingRounds(store, clock());
    for (const entry of entries) {
      try {
        record(await port.submit(entry));
        removePendingRound(store, entry.date, entry.round);
      } catch (error) {
        if (classifySubmitError(error).kind === "rejected") {
          removePendingRound(store, entry.date, entry.round);
        } else {
          break;
        }
      }
    }
    if (entries.length > 0) {
      if (complete() && stage !== "summary" && rs.phase !== "submitting") showSummary();
      emit();
    }
  };

  const engine: RunEngine = {
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getSnapshot: () => snapshot,

    modelStatus(status) {
      model = status;
      if (rs.phase !== "loading") return;
      if (status === "ready") apply({ type: "MODEL_READY", nowMs: now() });
      if (status === "error") apply({ type: "MODEL_FAILED" });
    },

    setGuess(next) {
      guess = next;
      emit();
    },

    start() {
      if (rs.phase === "loading" || rs.phase === "ready") {
        roundDate = utcDate(clock());
        apply({ type: "START", nowMs: now() });
      }
    },

    submit() {
      // The reducer phase is the guard: a second press arrives in `submitting` and is ignored.
      if (rs.phase !== "drawing" || !snapshot.canSubmit || guess === null) return;
      answer = { label: guess.label, confidence: guess.confidence };
      apply({ type: "SUBMIT_EARLY" });
    },

    recover,

    tick() {
      if (rs.phase !== "countdown" && rs.phase !== "drawing") return;
      // Only a timeout reaches here in `drawing`: an early submit leaves the phase first.
      if (rs.phase === "drawing") answer = { label: null, confidence: 0 };
      apply({ type: "TICK", nowMs: now() });
    },

    digDone() {
      if (rs.phase !== "result" || stage !== "dig") return;
      stage = "others";
      if (lastResult) loadDistribution(lastResult.date, lastResult.round);
      emit();
    },

    retryDistribution() {
      if (stage === "others" && lastResult) {
        loadDistribution(lastResult.date, lastResult.round);
        emit();
      }
    },

    next() {
      if (rs.phase !== "result") return;
      if (stage === "practice-done") {
        practiceRound += 1;
        reset(true);
      } else if (complete()) {
        showSummary();
      } else {
        reset(false);
      }
      syncTimer();
      emit();
    },

    retryModel() {
      model = "loading";
      apply({ type: "RETRY" });
    },

    practise() {
      practiceRound = 1;
      reset(true);
      syncTimer();
      emit();
    },

    exitPractice() {
      if (!practice) return;
      practice = false;
      if (complete()) showSummary();
      else reset(false);
      syncTimer();
      emit();
    },

    online() {
      if (rs.phase !== "offline") return;
      apply({ type: "ONLINE" });
      const pending = loadPendingRounds(store, clock()).find((e) => e.round === nextRound());
      if (pending) send(pending);
    },

    async refetchToday() {
      try {
        const fresh = await port.today();
        const changed = fresh.rounds.length !== results.length;
        today = fresh;
        results = [...fresh.rounds];
        if (changed || rs.phase === "rejected") {
          message = null;
          if (complete()) showSummary();
          else reset(false);
        }
      } catch {
        // Keep what is on screen; the caller can try again.
      } finally {
        syncTimer();
        emit();
      }
    },

    dispose() {
      stopTimer();
    },
  };

  if (complete()) showSummary();
  snapshot = build();
  return engine;
}
