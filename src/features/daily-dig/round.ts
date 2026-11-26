export const COUNTDOWN_MS = 3000;
export const ROUND_MS = 20000;
export const GUESS_INTERVAL_MS = 250;

export type RoundPhase =
  | "loading"
  | "ready"
  | "countdown"
  | "drawing"
  | "submitting"
  | "result"
  | "model-error"
  | "offline"
  | "rejected";

export type RoundState = {
  phase: RoundPhase;
  practice: boolean;
  startPressed: boolean;
  startedAtMs: number | null;
  drawStartMs: number | null;
  result: unknown | null;
  message: string | null;
};

export type RoundEvent =
  | { type: "MODEL_READY"; nowMs: number }
  | { type: "MODEL_FAILED" }
  | { type: "RETRY" }
  | { type: "START"; nowMs: number }
  | { type: "TICK"; nowMs: number }
  | { type: "SUBMIT_EARLY" }
  | { type: "SUBMIT_OK"; result: unknown | null }
  | { type: "SUBMIT_OFFLINE" }
  | { type: "SUBMIT_REJECTED"; message: string }
  | { type: "ONLINE" }
  | { type: "PRACTICE" }
  | { type: "RECOVERED"; result: unknown };

export function initialRound(opts?: { practice?: boolean }): RoundState {
  return {
    phase: "loading",
    practice: opts?.practice ?? false,
    startPressed: false,
    startedAtMs: null,
    drawStartMs: null,
    result: null,
    message: null,
  };
}

export function roundReducer(state: RoundState, event: RoundEvent): RoundState {
  if (event.type === "RECOVERED") {
    return {
      ...state,
      phase: "result",
      result: event.result,
      message: null,
    };
  }

  switch (state.phase) {
    case "loading": {
      switch (event.type) {
        case "MODEL_READY": {
          if (state.startPressed) {
            return {
              ...state,
              phase: "countdown",
              startedAtMs: event.nowMs,
              startPressed: false,
            };
          }
          return {
            ...state,
            phase: "ready",
          };
        }
        case "MODEL_FAILED": {
          return {
            ...state,
            phase: "model-error",
          };
        }
        case "START": {
          if (state.startPressed) return state;
          return {
            ...state,
            startPressed: true,
          };
        }
        default:
          return state;
      }
    }
    case "ready": {
      switch (event.type) {
        case "START": {
          return {
            ...state,
            phase: "countdown",
            startedAtMs: event.nowMs,
          };
        }
        default:
          return state;
      }
    }
    case "countdown": {
      switch (event.type) {
        case "TICK": {
          if (state.startedAtMs !== null && event.nowMs - state.startedAtMs >= COUNTDOWN_MS) {
            return {
              ...state,
              phase: "drawing",
              drawStartMs: state.startedAtMs + COUNTDOWN_MS,
            };
          }
          return state;
        }
        default:
          return state;
      }
    }
    case "drawing": {
      switch (event.type) {
        case "TICK": {
          if (state.drawStartMs !== null && event.nowMs - state.drawStartMs >= ROUND_MS) {
            return {
              ...state,
              phase: "submitting",
            };
          }
          return state;
        }
        case "SUBMIT_EARLY": {
          return {
            ...state,
            phase: "submitting",
          };
        }
        default:
          return state;
      }
    }
    case "submitting": {
      switch (event.type) {
        case "SUBMIT_OK": {
          return {
            ...state,
            phase: "result",
            result: event.result,
            message: null,
          };
        }
        case "SUBMIT_OFFLINE": {
          return {
            ...state,
            phase: "offline",
          };
        }
        case "SUBMIT_REJECTED": {
          return {
            ...state,
            phase: "rejected",
            message: event.message,
          };
        }
        default:
          return state;
      }
    }
    case "model-error": {
      switch (event.type) {
        case "RETRY": {
          return {
            ...state,
            phase: "loading",
            startPressed: false,
            startedAtMs: null,
            drawStartMs: null,
            result: null,
            message: null,
          };
        }
        default:
          return state;
      }
    }
    case "offline": {
      switch (event.type) {
        case "ONLINE": {
          return {
            ...state,
            phase: "submitting",
          };
        }
        default:
          return state;
      }
    }
    case "result": {
      switch (event.type) {
        case "PRACTICE": {
          return {
            ...state,
            phase: "ready",
            practice: true,
            startPressed: false,
            startedAtMs: null,
            drawStartMs: null,
            result: null,
            message: null,
          };
        }
        default:
          return state;
      }
    }
    case "rejected": {
      return state;
    }
    default:
      return state;
  }
}

export function roundClock(
  state: RoundState,
  nowMs: number,
): { countdownStep: 3 | 2 | 1 | null; secondsLeft: number } {
  let countdownStep: 3 | 2 | 1 | null = null;
  if (state.phase === "countdown" && state.startedAtMs !== null) {
    const elapsed = nowMs - state.startedAtMs;
    if (elapsed < 1000) {
      countdownStep = 3;
    } else if (elapsed < 2000) {
      countdownStep = 2;
    } else if (elapsed < 3000) {
      countdownStep = 1;
    } else {
      countdownStep = null;
    }
  }

  let secondsLeft = Math.round(ROUND_MS / 1000);
  if (state.drawStartMs !== null) {
    const remainingMs = ROUND_MS - (nowMs - state.drawStartMs);
    secondsLeft = Math.max(0, Math.ceil(remainingMs / 1000));
  }

  return { countdownStep, secondsLeft };
}
