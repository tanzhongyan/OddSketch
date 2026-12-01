import { INFERENCE_INTERVAL_MS, ROUNDS_PER_RUN } from "@repo/shared/contract";

export const COUNTDOWN_MS = 3000;
export const ROUND_MS = 30000;
export const GUESS_INTERVAL_MS = INFERENCE_INTERVAL_MS;

export type RoundPhase =
  | "loading"
  | "ready"
  | "countdown"
  | "drawing"
  | "paused"
  | "submitting"
  | "dig"
  | "others"
  | "summary"
  | "model-error"
  | "offline"
  | "rejected";

export interface RoundAnswer {
  label: string | null;
  confidence: number;
}

export interface RoundState {
  phase: RoundPhase;
  /** 1 to 7 in a ranked run; counts on in practice. */
  round: number;
  practice: boolean;
  startPressed: boolean;
  startedAtMs: number | null;
  /** Start of the current drawing time; moved forward by a cancelled pause. */
  drawStartMs: number | null;
  /** Length of the current drawing time. */
  roundMs: number;
  pausedAtMs: number | null;
  /** When drawing ended, so the clock stays frozen afterwards. */
  endedAtMs: number | null;
  /** The power-up used this round. */
  powerUp: string | null;
  /** What the round submits: the tapped guess, or the empty answer of a timeout. */
  answer: RoundAnswer | null;
  /** Stored results in round order; the frontend narrows them. */
  results: readonly unknown[];
  message: string | null;
}

export type RoundEvent =
  | { type: "MODEL_READY"; nowMs: number }
  | { type: "MODEL_FAILED" }
  | { type: "RETRY" }
  | { type: "START"; nowMs: number }
  | { type: "TICK"; nowMs: number }
  | { type: "SUBMIT"; guess: RoundAnswer | null; nowMs: number }
  | { type: "POWER_UP_OPEN"; nowMs: number }
  | { type: "POWER_UP_CANCEL"; nowMs: number }
  | { type: "POWER_UP_APPLIED"; powerUpId: string; roundMs: number; nowMs: number }
  | { type: "SUBMIT_OK"; result: unknown | null }
  | { type: "DIG_DONE" }
  | { type: "NEXT" }
  | { type: "SUBMIT_OFFLINE" }
  | { type: "ONLINE" }
  | { type: "SUBMIT_REJECTED"; message: string }
  | { type: "RECOVERED"; result: unknown }
  | { type: "PRACTICE" };

const TIMED_OUT: RoundAnswer = { label: null, confidence: 0 };

export function initialRound(
  opts: { practice?: boolean; nextRound?: number; results?: readonly unknown[] } = {},
): RoundState {
  const round = opts.nextRound ?? 1;
  const practice = opts.practice ?? false;
  return {
    phase: !practice && round > ROUNDS_PER_RUN ? "summary" : "loading",
    round: Math.min(round, ROUNDS_PER_RUN),
    practice,
    startPressed: false,
    startedAtMs: null,
    drawStartMs: null,
    roundMs: ROUND_MS,
    pausedAtMs: null,
    endedAtMs: null,
    powerUp: null,
    answer: null,
    results: opts.results ?? [],
    message: null,
  };
}

/** A fresh round with the same practice flag, results and recogniser state. */
function freshRound(state: RoundState, round: number): RoundState {
  return {
    ...initialRound({ practice: state.practice, results: state.results }),
    phase: "ready",
    round,
  };
}

const timeUp = (state: RoundState, nowMs: number) =>
  state.drawStartMs !== null && nowMs - state.drawStartMs >= state.roundMs;

function submit(state: RoundState, answer: RoundAnswer, nowMs: number | null): RoundState {
  const endedAtMs =
    nowMs ?? (state.drawStartMs === null ? null : state.drawStartMs + state.roundMs);
  return { ...state, phase: "submitting", answer, endedAtMs };
}

function timeout(state: RoundState): RoundState {
  return submit(state, TIMED_OUT, null);
}

function onDrawing(state: RoundState, event: RoundEvent): RoundState {
  switch (event.type) {
    case "TICK":
      return timeUp(state, event.nowMs) ? timeout(state) : state;
    case "SUBMIT":
      if (!event.guess?.label) return state;
      return submit(state, event.guess, event.nowMs);
    case "POWER_UP_OPEN":
      if (state.powerUp !== null) return state;
      if (timeUp(state, event.nowMs)) return timeout(state);
      return { ...state, phase: "paused", pausedAtMs: event.nowMs };
    default:
      return state;
  }
}

function onPaused(state: RoundState, event: RoundEvent): RoundState {
  switch (event.type) {
    case "POWER_UP_CANCEL": {
      const pausedFor = Math.max(0, event.nowMs - (state.pausedAtMs ?? event.nowMs));
      return {
        ...state,
        phase: "drawing",
        drawStartMs: (state.drawStartMs ?? event.nowMs) + pausedFor,
        pausedAtMs: null,
      };
    }
    case "POWER_UP_APPLIED":
      return {
        ...state,
        phase: "drawing",
        drawStartMs: event.nowMs,
        roundMs: event.roundMs,
        pausedAtMs: null,
        powerUp: event.powerUpId,
      };
    default:
      return state;
  }
}

export function roundReducer(state: RoundState, event: RoundEvent): RoundState {
  if (event.type === "RECOVERED") {
    return {
      ...state,
      phase: "dig",
      results: [...state.results, event.result],
      message: null,
    };
  }

  switch (state.phase) {
    case "loading":
      if (event.type === "MODEL_READY") {
        return state.startPressed
          ? { ...state, phase: "countdown", startPressed: false, startedAtMs: event.nowMs }
          : { ...state, phase: "ready" };
      }
      if (event.type === "MODEL_FAILED") return { ...state, phase: "model-error" };
      if (event.type === "START" && !state.startPressed) return { ...state, startPressed: true };
      return state;
    case "ready":
      return event.type === "START"
        ? { ...state, phase: "countdown", startedAtMs: event.nowMs }
        : state;
    case "countdown":
      if (
        event.type === "TICK" &&
        state.startedAtMs !== null &&
        event.nowMs - state.startedAtMs >= COUNTDOWN_MS
      ) {
        return {
          ...state,
          phase: "drawing",
          drawStartMs: state.startedAtMs + COUNTDOWN_MS,
          roundMs: ROUND_MS,
        };
      }
      return state;
    case "drawing":
      return onDrawing(state, event);
    case "paused":
      return onPaused(state, event);
    case "submitting":
      if (event.type === "SUBMIT_OK") {
        if (state.practice || event.result === null) return { ...state, phase: "others" };
        return { ...state, phase: "dig", results: [...state.results, event.result] };
      }
      if (event.type === "SUBMIT_OFFLINE") return { ...state, phase: "offline" };
      if (event.type === "SUBMIT_REJECTED") {
        return { ...state, phase: "rejected", message: event.message };
      }
      return state;
    case "offline":
      return event.type === "ONLINE" ? { ...state, phase: "submitting" } : state;
    case "dig":
      return event.type === "DIG_DONE" ? { ...state, phase: "others" } : state;
    case "others":
      if (event.type !== "NEXT") return state;
      if (!state.practice && state.round >= ROUNDS_PER_RUN) {
        return { ...state, phase: "summary", powerUp: null };
      }
      return freshRound(state, state.round + 1);
    case "summary":
      return event.type === "PRACTICE"
        ? freshRound({ ...state, practice: true, results: [] }, 1)
        : state;
    case "model-error":
      return event.type === "RETRY"
        ? { ...state, phase: "loading", startPressed: false, startedAtMs: null }
        : state;
    default:
      return state;
  }
}

/** The countdown step and the whole seconds of drawing time left. */
export function roundClock(
  state: RoundState,
  nowMs: number,
): { countdownStep: 3 | 2 | 1 | null; secondsLeft: number } {
  let countdownStep: 3 | 2 | 1 | null = null;
  if (state.phase === "countdown" && state.startedAtMs !== null) {
    const left = Math.ceil((COUNTDOWN_MS - (nowMs - state.startedAtMs)) / 1000);
    countdownStep = left >= 3 ? 3 : left === 2 ? 2 : left === 1 ? 1 : null;
  }

  const at =
    state.phase === "drawing"
      ? nowMs
      : state.phase === "paused"
        ? state.pausedAtMs
        : state.endedAtMs;
  if (state.drawStartMs === null || at === null) {
    return { countdownStep, secondsLeft: ROUND_MS / 1000 };
  }
  const remainingMs = Math.max(0, state.roundMs - (at - state.drawStartMs));
  return { countdownStep, secondsLeft: Math.ceil(remainingMs / 1000) };
}
