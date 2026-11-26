import { describe, expect, it } from "vitest";
import {
  COUNTDOWN_MS,
  GUESS_INTERVAL_MS,
  initialRound,
  ROUND_MS,
  type RoundEvent,
  type RoundPhase,
  type RoundState,
  roundClock,
  roundReducer,
} from "./round";

describe("round reducer and constants", () => {
  it("exports timing constants", () => {
    expect(COUNTDOWN_MS).toBe(3000);
    expect(ROUND_MS).toBe(20000);
    expect(GUESS_INTERVAL_MS).toBe(250);
  });

  it("loading to ready on MODEL_READY", () => {
    const s = initialRound();
    const event: RoundEvent = { type: "MODEL_READY", nowMs: 1000 };
    const next = roundReducer(s, event);
    expect(next.phase).toBe("ready");
    expect(next.startPressed).toBe(false);
  });

  it("START while loading is remembered, then MODEL_READY goes straight to countdown", () => {
    const s0 = initialRound();
    const s1 = roundReducer(s0, { type: "START", nowMs: 500 });
    expect(s1.phase).toBe("loading");
    expect(s1.startPressed).toBe(true);

    const s2 = roundReducer(s1, { type: "MODEL_READY", nowMs: 1200 });
    expect(s2.phase).toBe("countdown");
    expect(s2.startedAtMs).toBe(1200);
  });

  it("MODEL_FAILED goes to model-error, RETRY back to loading, and the try is unused (no result)", () => {
    const s0 = initialRound();
    const s1 = roundReducer(s0, { type: "MODEL_FAILED" });
    expect(s1.phase).toBe("model-error");
    expect(s1.result).toBeNull();

    const s2 = roundReducer(s1, { type: "RETRY" });
    expect(s2.phase).toBe("loading");
    expect(s2.result).toBeNull();
    expect(s2.startPressed).toBe(false);
  });

  it("START in ready records startedAtMs and enters countdown", () => {
    const s0: RoundState = { ...initialRound(), phase: "ready" };
    const s1 = roundReducer(s0, { type: "START", nowMs: 2500 });
    expect(s1.phase).toBe("countdown");
    expect(s1.startedAtMs).toBe(2500);
  });

  it("TICK stays in countdown at startedAtMs + 2999 and moves to drawing at +3000 with drawStartMs = startedAtMs + 3000", () => {
    const s0: RoundState = {
      ...initialRound(),
      phase: "countdown",
      startedAtMs: 1000,
    };
    const s1 = roundReducer(s0, { type: "TICK", nowMs: 3999 });
    expect(s1.phase).toBe("countdown");
    expect(s1).toBe(s0);

    const s2 = roundReducer(s0, { type: "TICK", nowMs: 4000 });
    expect(s2.phase).toBe("drawing");
    expect(s2.drawStartMs).toBe(4000);
  });

  it("TICK stays in drawing at drawStartMs + 19999 and moves to submitting at +20000", () => {
    const s0: RoundState = {
      ...initialRound(),
      phase: "drawing",
      startedAtMs: 1000,
      drawStartMs: 4000,
    };
    const s1 = roundReducer(s0, { type: "TICK", nowMs: 4000 + 19999 });
    expect(s1.phase).toBe("drawing");
    expect(s1).toBe(s0);

    const s2 = roundReducer(s0, { type: "TICK", nowMs: 4000 + 20000 });
    expect(s2.phase).toBe("submitting");
  });

  it("a late TICK (30 s after start, throttled tab) from countdown goes to drawing, then the next TICK ends the round", () => {
    const s0: RoundState = {
      ...initialRound(),
      phase: "countdown",
      startedAtMs: 1000,
    };
    // 30 seconds after start: nowMs = 31000
    const s1 = roundReducer(s0, { type: "TICK", nowMs: 31000 });
    expect(s1.phase).toBe("drawing");
    expect(s1.drawStartMs).toBe(1000 + COUNTDOWN_MS); // 4000

    // Next tick at same timestamp or slightly after
    const s2 = roundReducer(s1, { type: "TICK", nowMs: 31000 });
    expect(s2.phase).toBe("submitting");
  });

  it("SUBMIT_EARLY in drawing goes to submitting; in other phases it changes nothing", () => {
    const s0: RoundState = {
      ...initialRound(),
      phase: "drawing",
      startedAtMs: 1000,
      drawStartMs: 4000,
    };
    const s1 = roundReducer(s0, { type: "SUBMIT_EARLY" });
    expect(s1.phase).toBe("submitting");

    const readyState: RoundState = { ...initialRound(), phase: "ready" };
    expect(roundReducer(readyState, { type: "SUBMIT_EARLY" })).toBe(readyState);
  });

  it("SUBMIT_OK stores the result and goes to result; SUBMIT_OFFLINE goes to offline; ONLINE goes back to submitting", () => {
    const submittingState: RoundState = {
      ...initialRound(),
      phase: "submitting",
      startedAtMs: 1000,
      drawStartMs: 4000,
    };

    const dummyResult = { score: 100 };
    const okState = roundReducer(submittingState, {
      type: "SUBMIT_OK",
      result: dummyResult,
    });
    expect(okState.phase).toBe("result");
    expect(okState.result).toEqual(dummyResult);

    const offlineState = roundReducer(submittingState, { type: "SUBMIT_OFFLINE" });
    expect(offlineState.phase).toBe("offline");

    const onlineState = roundReducer(offlineState, { type: "ONLINE" });
    expect(onlineState.phase).toBe("submitting");
  });

  it("SUBMIT_REJECTED goes to rejected with the message", () => {
    const submittingState: RoundState = {
      ...initialRound(),
      phase: "submitting",
      startedAtMs: 1000,
      drawStartMs: 4000,
    };
    const rejectedState = roundReducer(submittingState, {
      type: "SUBMIT_REJECTED",
      message: "Daily already submitted",
    });
    expect(rejectedState.phase).toBe("rejected");
    expect(rejectedState.message).toBe("Daily already submitted");
  });

  it("PRACTICE from result goes to ready with practice true and no result", () => {
    const resultState: RoundState = {
      ...initialRound(),
      phase: "result",
      practice: false,
      startedAtMs: 1000,
      drawStartMs: 4000,
      result: { depth: 42 },
    };
    const readyState = roundReducer(resultState, { type: "PRACTICE" });
    expect(readyState.phase).toBe("ready");
    expect(readyState.practice).toBe(true);
    expect(readyState.result).toBeNull();
    expect(readyState.startedAtMs).toBeNull();
    expect(readyState.drawStartMs).toBeNull();
  });

  it("RECOVERED (a pending entry that finally succeeded at page load) goes to result from any phase", () => {
    const phases: RoundPhase[] = [
      "loading",
      "ready",
      "countdown",
      "drawing",
      "submitting",
      "model-error",
      "offline",
      "rejected",
      "result",
    ];

    const recoveredResult = { recovered: true };
    for (const phase of phases) {
      const state: RoundState = {
        ...initialRound(),
        phase,
        startedAtMs: 100,
        drawStartMs: 200,
      };
      const next = roundReducer(state, {
        type: "RECOVERED",
        result: recoveredResult,
      });
      expect(next.phase).toBe("result");
      expect(next.result).toEqual(recoveredResult);
    }
  });

  it("events not listed for a phase return the same state object", () => {
    const state: RoundState = { ...initialRound(), phase: "loading" };
    expect(roundReducer(state, { type: "ONLINE" })).toBe(state);
    expect(roundReducer(state, { type: "SUBMIT_EARLY" })).toBe(state);
    expect(roundReducer(state, { type: "PRACTICE" })).toBe(state);

    const readyState: RoundState = { ...initialRound(), phase: "ready" };
    expect(roundReducer(readyState, { type: "TICK", nowMs: 100 })).toBe(readyState);

    const rejectedState: RoundState = {
      ...initialRound(),
      phase: "rejected",
      message: "Err",
    };
    expect(roundReducer(rejectedState, { type: "ONLINE" })).toBe(rejectedState);
  });

  it("the reducer does not mutate its input", () => {
    const state: RoundState = Object.freeze({
      ...initialRound(),
      phase: "ready" as const,
    });
    expect(() => {
      roundReducer(state, { type: "START", nowMs: 5000 });
    }).not.toThrow();

    const drawingState: RoundState = Object.freeze({
      ...initialRound(),
      phase: "drawing" as const,
      startedAtMs: 1000,
      drawStartMs: 4000,
    });
    expect(() => {
      roundReducer(drawingState, { type: "TICK", nowMs: 25000 });
    }).not.toThrow();
  });

  it("roundClock: countdownStep 3, 2, 1 at startedAtMs + 0, 1000, 2000 and null from 3000", () => {
    const state: RoundState = {
      ...initialRound(),
      phase: "countdown",
      startedAtMs: 5000,
    };
    expect(roundClock(state, 5000).countdownStep).toBe(3);
    expect(roundClock(state, 5500).countdownStep).toBe(3);
    expect(roundClock(state, 6000).countdownStep).toBe(2);
    expect(roundClock(state, 6999).countdownStep).toBe(2);
    expect(roundClock(state, 7000).countdownStep).toBe(1);
    expect(roundClock(state, 7999).countdownStep).toBe(1);
    expect(roundClock(state, 8000).countdownStep).toBeNull();
    expect(roundClock(state, 9000).countdownStep).toBeNull();
  });

  it("roundClock: secondsLeft is 20 at drawStartMs, 1 at drawStartMs + 19001, 0 at +20000 and never negative", () => {
    const state: RoundState = {
      ...initialRound(),
      phase: "drawing",
      startedAtMs: 1000,
      drawStartMs: 4000,
    };
    expect(roundClock(state, 4000).secondsLeft).toBe(20);
    expect(roundClock(state, 4000 + 19001).secondsLeft).toBe(1);
    expect(roundClock(state, 4000 + 20000).secondsLeft).toBe(0);
    expect(roundClock(state, 4000 + 25000).secondsLeft).toBe(0);
  });

  it("roundClock: secondsLeft is 20 and countdownStep null when no round has started", () => {
    const sLoading = initialRound();
    expect(roundClock(sLoading, 1000)).toEqual({
      countdownStep: null,
      secondsLeft: 20,
    });

    const sReady: RoundState = { ...initialRound(), phase: "ready" };
    expect(roundClock(sReady, 1000)).toEqual({
      countdownStep: null,
      secondsLeft: 20,
    });
  });
});
