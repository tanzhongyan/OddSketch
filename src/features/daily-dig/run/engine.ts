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
const TICK_MS = 100;

/** The reducer phase, with the end of a practice round shown as its own screen. */
export type RunPhase = RoundPhase | "practice-done";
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
  /** Total drawing time of the current round in milliseconds (ROUND_MS, or ROUND_MS + EXTRA_TIME_MS). */
  roundMs: number;
  guess: Guess | null;
  canSubmit: boolean;
  message: string | null;
  startPressed: boolean;
  /** The power-up used this round. */
  powerUp: string | null;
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
  /** The redeem dialog opened: the round pauses. */
  powerUpOpen(): void;
  /** The dialog closed without a redeem: the round resumes with the time it had. */
  powerUpCancel(): void;
  /** A redeem succeeded: a fresh drawing time of `roundMs` starts now. */
  powerUpApplied(powerUpId: string, roundMs: number): void;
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
  let model: ModelState = "loading";
  let guess: Guess | null = null;
  let roundDate = today.date;
  let distribution: Loadable<RunDistribution> = idle();
  let summary: Loadable<RunSummary> = idle();
  let signInRetried = false;
  let sending = false;
  let timer: ReturnType<typeof setInterval> | null = null;
  let previousTotal = 0;
  let lastResult: RunResult | null = null;
  let snapshot: RunSnapshot;
  const listeners = new Set<() => void>();

  /** The stored ranked results; practice rounds never change them. */
  let ranked: readonly RunResult[] = today.rounds;
  const results = () => (rs.practice ? ranked : (rs.results as readonly RunResult[]));

  const build = (): RunSnapshot => {
    const phase: RunPhase = rs.phase === "others" && rs.practice ? "practice-done" : rs.phase;
    const { countdownStep, secondsLeft } = roundClock(rs, now());
    return {
      phase,
      round: rs.round,
      practice: rs.practice,
      theme: today.themes[(rs.round - 1) % ROUNDS_PER_RUN] ?? null,
      results: [...results()],
      lastResult,
      previousTotal,
      countdownStep,
      secondsLeft,
      roundMs: rs.roundMs,
      guess,
      canSubmit: phase === "drawing" && submitState({ canvasEmpty: false, guess }).kind === "ready",
      message: rs.message,
      startPressed: rs.startPressed,
      powerUp: rs.powerUp,
      distribution,
      summary,
    };
  };

  const emit = () => {
    ranked = results();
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

  /** Switches to a new round state, carrying over what the recogniser already knows. */
  const begin = (state: RoundState) => {
    rs = state;
    guess = null;
    if (rs.phase !== "loading") return;
    if (model === "ready") rs = roundReducer(rs, { type: "MODEL_READY", nowMs: now() });
    if (model === "error") rs = roundReducer(rs, { type: "MODEL_FAILED" });
  };

  const resume = (stored: readonly RunResult[]) => {
    begin(initialRound({ nextRound: stored.length + 1, results: stored }));
    if (rs.phase === "summary") loadSummary();
  };

  const record = (stored: readonly RunResult[], result: RunResult) =>
    [...stored.filter((r) => r.round !== result.round), result].sort((a, b) => a.round - b.round);

  const failMessage = "That dig could not be saved. Go back to today and play the next round.";

  const send = (input: RunSubmitInput) => {
    if (sending) return;
    sending = true;
    port.submit(input).then(
      (result) => {
        sending = false;
        removePendingRound(store, input.date, input.round);
        previousTotal = results().at(-1)?.totalMetres ?? 0;
        lastResult = result;
        if (rs.phase === "submitting") rs = roundReducer(rs, { type: "SUBMIT_OK", result });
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
          rs = roundReducer(rs, { type: "SUBMIT_REJECTED", message: failMessage });
        }
        emit();
      },
    );
  };

  const beginSubmit = () => {
    if (rs.practice) {
      rs = roundReducer(rs, { type: "SUBMIT_OK", result: null });
      return;
    }
    const answer = rs.answer ?? { label: null, confidence: 0 };
    const input: RunSubmitInput = {
      date: roundDate,
      round: rs.round,
      drawing: getDrawing(),
      label: answer.label,
      confidence: answer.confidence,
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
    let stored = results();
    for (const entry of entries) {
      try {
        stored = record(stored, await port.submit(entry));
        removePendingRound(store, entry.date, entry.round);
      } catch (error) {
        if (classifySubmitError(error).kind === "rejected") {
          removePendingRound(store, entry.date, entry.round);
        } else {
          break;
        }
      }
    }
    if (entries.length > 0 && (rs.phase === "loading" || rs.phase === "ready")) {
      resume(stored);
      syncTimer();
      emit();
    }
  };

  let rs: RoundState = initialRound();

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

    powerUpOpen() {
      apply({ type: "POWER_UP_OPEN", nowMs: now() });
    },
    powerUpCancel() {
      apply({ type: "POWER_UP_CANCEL", nowMs: now() });
    },
    powerUpApplied(powerUpId, roundMs) {
      apply({ type: "POWER_UP_APPLIED", powerUpId, roundMs, nowMs: now() });
    },

    start() {
      if (rs.phase === "loading" || rs.phase === "ready") {
        roundDate = utcDate(clock());
        apply({ type: "START", nowMs: now() });
      }
    },

    submit() {
      // The reducer phase is the guard: a second press arrives in `submitting` and is ignored.
      if (!snapshot.canSubmit || guess === null) return;
      apply({ type: "SUBMIT", guess, nowMs: now() });
    },

    recover,

    tick() {
      if (rs.phase === "countdown" || rs.phase === "drawing") apply({ type: "TICK", nowMs: now() });
    },

    digDone() {
      if (rs.phase !== "dig") return;
      apply({ type: "DIG_DONE" });
      if (lastResult) loadDistribution(lastResult.date, lastResult.round);
      emit();
    },

    retryDistribution() {
      if (rs.phase === "others" && lastResult) {
        loadDistribution(lastResult.date, lastResult.round);
        emit();
      }
    },

    next() {
      if (rs.phase !== "others") return;
      guess = null;
      apply({ type: "NEXT" });
      if (snapshot.phase === "summary") {
        loadSummary();
        emit();
      }
    },

    retryModel() {
      model = "loading";
      apply({ type: "RETRY" });
    },

    practise() {
      begin(initialRound({ practice: true }));
      syncTimer();
      emit();
    },

    exitPractice() {
      if (!rs.practice) return;
      resume(ranked);
      syncTimer();
      emit();
    },

    online() {
      if (rs.phase !== "offline") return;
      apply({ type: "ONLINE" });
      const pending = loadPendingRounds(store, clock()).find((e) => e.round === rs.round);
      if (pending) send(pending);
    },

    async refetchToday() {
      try {
        const fresh = await port.today();
        const changed = fresh.rounds.length !== ranked.length;
        today = fresh;
        if (changed || rs.phase === "rejected") resume(fresh.rounds);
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

  resume(today.rounds);
  snapshot = build();
  return engine;
}
