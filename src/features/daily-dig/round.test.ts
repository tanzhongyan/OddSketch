import { INFERENCE_INTERVAL_MS } from "@repo/shared/contract";
import { describe, expect, it } from "vitest";
import {
  COUNTDOWN_MS,
  GUESS_INTERVAL_MS,
  initialRound,
  ROUND_MS,
  type RoundEvent,
  type RoundState,
  roundClock,
  roundReducer,
} from "./round";

const run = (state: RoundState, ...events: RoundEvent[]) => events.reduce(roundReducer, state);
const DRAW_AT = 1000 + COUNTDOWN_MS;
const ready = (): RoundState => run(initialRound(), { type: "MODEL_READY", nowMs: 0 });
const drawing = (): RoundState =>
  run(ready(), { type: "START", nowMs: 1000 }, { type: "TICK", nowMs: DRAW_AT });
const guess = { label: "cat", confidence: 0.4 };

describe("timing constants", () => {
  it("counts down 3 s and samples guesses at the inference rate", () => {
    expect(COUNTDOWN_MS).toBe(3000);
    expect(GUESS_INTERVAL_MS).toBe(INFERENCE_INTERVAL_MS);
  });
});

describe("initialRound", () => {
  it("starts loading at round 1 with no results", () => {
    const s = initialRound();
    expect(s).toMatchObject({ phase: "loading", round: 1, practice: false, powerUp: null });
    expect(s.results).toEqual([]);
    expect(s.roundMs).toBe(ROUND_MS);
  });

  it("resumes at the next round with the stored results", () => {
    const s = initialRound({ nextRound: 4, results: ["a", "b", "c"] });
    expect(s).toMatchObject({ phase: "loading", round: 4 });
    expect(s.results).toHaveLength(3);
  });

  it("opens the summary when all seven rounds are stored", () => {
    expect(initialRound({ nextRound: 8 }).phase).toBe("summary");
  });
});

describe("roundReducer", () => {
  it("MODEL_READY: loading to ready", () => {
    expect(ready().phase).toBe("ready");
  });

  it("START while loading is remembered and MODEL_READY goes straight to countdown", () => {
    const s = run(initialRound(), { type: "START", nowMs: 500 });
    expect(s).toMatchObject({ phase: "loading", startPressed: true });
    expect(run(s, { type: "MODEL_READY", nowMs: 1200 })).toMatchObject({
      phase: "countdown",
      startedAtMs: 1200,
    });
  });

  it("MODEL_FAILED goes to model-error and RETRY back to loading with the round unused", () => {
    const s = run(initialRound({ nextRound: 2 }), { type: "MODEL_FAILED" });
    expect(s.phase).toBe("model-error");
    expect(run(s, { type: "RETRY" })).toMatchObject({ phase: "loading", round: 2 });
  });

  it("START in ready enters the countdown", () => {
    expect(run(ready(), { type: "START", nowMs: 2500 })).toMatchObject({
      phase: "countdown",
      startedAtMs: 2500,
    });
  });

  it("the countdown ends exactly COUNTDOWN_MS after start", () => {
    const s = run(ready(), { type: "START", nowMs: 1000 });
    expect(run(s, { type: "TICK", nowMs: DRAW_AT - 1 }).phase).toBe("countdown");
    expect(run(s, { type: "TICK", nowMs: DRAW_AT })).toMatchObject({
      phase: "drawing",
      drawStartMs: DRAW_AT,
      roundMs: ROUND_MS,
    });
  });

  it("TICK stays drawing one ms before the deadline and submits an empty answer at it", () => {
    const s = drawing();
    expect(run(s, { type: "TICK", nowMs: DRAW_AT + ROUND_MS - 1 }).phase).toBe("drawing");
    expect(run(s, { type: "TICK", nowMs: DRAW_AT + ROUND_MS })).toMatchObject({
      phase: "submitting",
      answer: { label: null, confidence: 0 },
    });
  });

  it("SUBMIT takes the tapped guess at any confidence and ignores an empty one", () => {
    const s = drawing();
    expect(run(s, { type: "SUBMIT", guess, nowMs: DRAW_AT + 5000 })).toMatchObject({
      phase: "submitting",
      answer: guess,
    });
    expect(run(s, { type: "SUBMIT", guess: null, nowMs: DRAW_AT + 5000 })).toBe(s);
    expect(run(s, { type: "SUBMIT", guess: { label: null, confidence: 0 }, nowMs: 0 })).toBe(s);
  });

  it("a second SUBMIT is ignored", () => {
    const once = run(drawing(), { type: "SUBMIT", guess, nowMs: DRAW_AT + 1 });
    expect(run(once, { type: "SUBMIT", guess: { label: "dog", confidence: 1 }, nowMs: 0 })).toBe(
      once,
    );
  });

  it("POWER_UP_OPEN pauses and a TICK long after the deadline stays paused", () => {
    const s = run(drawing(), { type: "POWER_UP_OPEN", nowMs: DRAW_AT + 10_000 });
    expect(s).toMatchObject({ phase: "paused", pausedAtMs: DRAW_AT + 10_000 });
    expect(run(s, { type: "TICK", nowMs: DRAW_AT + 10 * ROUND_MS })).toBe(s);
    expect(run(s, { type: "SUBMIT", guess, nowMs: DRAW_AT + 11_000 })).toBe(s);
  });

  it("POWER_UP_OPEN after the deadline times the round out instead of pausing", () => {
    expect(run(drawing(), { type: "POWER_UP_OPEN", nowMs: DRAW_AT + ROUND_MS }).phase).toBe(
      "submitting",
    );
  });

  it("cancel after 12 s of drawing and a 10 s pause leaves the time it had", () => {
    const opened = run(drawing(), { type: "POWER_UP_OPEN", nowMs: DRAW_AT + 12_000 });
    const back = run(opened, { type: "POWER_UP_CANCEL", nowMs: DRAW_AT + 22_000 });
    expect(back.phase).toBe("drawing");
    expect(roundClock(back, DRAW_AT + 22_000).secondsLeft).toBe(ROUND_MS / 1000 - 12);
    expect(back.powerUp).toBeNull();
  });

  it("an apply at any time restarts the full drawing time with the given length", () => {
    for (const at of [1, 12_000, ROUND_MS - 1]) {
      const opened = run(drawing(), { type: "POWER_UP_OPEN", nowMs: DRAW_AT + at });
      const nowMs = DRAW_AT + at + 4000;
      const applied = run(opened, {
        type: "POWER_UP_APPLIED",
        powerUpId: "peek",
        roundMs: ROUND_MS,
        nowMs,
      });
      expect(applied).toMatchObject({ phase: "drawing", drawStartMs: nowMs, powerUp: "peek" });
      expect(roundClock(applied, nowMs).secondsLeft).toBe(ROUND_MS / 1000);
    }
  });

  it("extra_time sets the round length the power-up returns", () => {
    const longer = ROUND_MS + 10_000;
    const applied = run(
      drawing(),
      { type: "POWER_UP_OPEN", nowMs: DRAW_AT + 1000 },
      { type: "POWER_UP_APPLIED", powerUpId: "extra_time", roundMs: longer, nowMs: DRAW_AT + 2000 },
    );
    expect(applied.roundMs).toBe(longer);
    expect(roundClock(applied, DRAW_AT + 2000).secondsLeft).toBe(longer / 1000);
    expect(run(applied, { type: "TICK", nowMs: DRAW_AT + 2000 + longer - 1 }).phase).toBe(
      "drawing",
    );
    expect(run(applied, { type: "TICK", nowMs: DRAW_AT + 2000 + longer }).phase).toBe("submitting");
  });

  it("a second POWER_UP_OPEN after an apply is ignored", () => {
    const applied = run(
      drawing(),
      { type: "POWER_UP_OPEN", nowMs: DRAW_AT + 1000 },
      { type: "POWER_UP_APPLIED", powerUpId: "hint", roundMs: ROUND_MS, nowMs: DRAW_AT + 2000 },
    );
    expect(run(applied, { type: "POWER_UP_OPEN", nowMs: DRAW_AT + 3000 })).toBe(applied);
  });

  it("SUBMIT_OK stores the result and plays the dig; DIG_DONE shows the others", () => {
    const sub = run(drawing(), { type: "SUBMIT", guess, nowMs: DRAW_AT + 1 });
    const dug = run(sub, { type: "SUBMIT_OK", result: { round: 1 } });
    expect(dug.phase).toBe("dig");
    expect(dug.results).toEqual([{ round: 1 }]);
    expect(run(dug, { type: "DIG_DONE" }).phase).toBe("others");
  });

  it("in practice SUBMIT_OK skips the dig and stores nothing", () => {
    const s = { ...drawing(), practice: true };
    const done = run(
      s,
      { type: "SUBMIT", guess, nowMs: DRAW_AT + 1 },
      { type: "SUBMIT_OK", result: null },
    );
    expect(done.phase).toBe("others");
    expect(done.results).toEqual([]);
  });

  it("NEXT starts the next round ready with no power-up, and opens the summary after round 7", () => {
    const others: RoundState = { ...drawing(), phase: "others", round: 3, powerUp: "peek" };
    expect(run(others, { type: "NEXT" })).toMatchObject({
      phase: "ready",
      round: 4,
      powerUp: null,
      drawStartMs: null,
      answer: null,
    });
    expect(run({ ...others, round: 7 }, { type: "NEXT" }).phase).toBe("summary");
  });

  it("practice rounds keep going past 7", () => {
    const others: RoundState = { ...drawing(), phase: "others", round: 7, practice: true };
    expect(run(others, { type: "NEXT" })).toMatchObject({ phase: "ready", round: 8 });
  });

  it("offline keeps the round, ONLINE resends, and a rejection keeps the message", () => {
    const sub = run(drawing(), { type: "TICK", nowMs: DRAW_AT + ROUND_MS });
    const off = run(sub, { type: "SUBMIT_OFFLINE" });
    expect(off.phase).toBe("offline");
    expect(run(off, { type: "ONLINE" }).phase).toBe("submitting");
    expect(run(sub, { type: "SUBMIT_REJECTED", message: "Try again" })).toMatchObject({
      phase: "rejected",
      message: "Try again",
    });
  });

  it("RECOVERED from any phase plays the dig of the sent round", () => {
    for (const s of [ready(), drawing(), initialRound()]) {
      const r = run(s, { type: "RECOVERED", result: { round: 1 } });
      expect(r.phase).toBe("dig");
      expect(r.results).toEqual([{ round: 1 }]);
    }
  });

  it("PRACTICE from the summary starts round 1 unranked with no results", () => {
    const summary = initialRound({ nextRound: 8, results: [1, 2, 3, 4, 5, 6, 7] });
    expect(run(summary, { type: "PRACTICE" })).toMatchObject({
      phase: "ready",
      practice: true,
      round: 1,
      results: [],
    });
  });

  it("returns the same state object for an event the phase does not take", () => {
    const s = ready();
    expect(run(s, { type: "TICK", nowMs: 99 })).toBe(s);
    expect(run(s, { type: "DIG_DONE" })).toBe(s);
    expect(run(s, { type: "POWER_UP_CANCEL", nowMs: 1 })).toBe(s);
    const d = drawing();
    expect(run(d, { type: "NEXT" })).toBe(d);
    expect(run(d, { type: "POWER_UP_APPLIED", powerUpId: "peek", roundMs: 1, nowMs: 1 })).toBe(d);
  });

  it("never mutates a frozen state", () => {
    const s = Object.freeze(drawing());
    expect(() =>
      run(
        s,
        { type: "POWER_UP_OPEN", nowMs: DRAW_AT + 1 },
        { type: "POWER_UP_CANCEL", nowMs: DRAW_AT + 2 },
        { type: "SUBMIT", guess, nowMs: DRAW_AT + 3 },
        { type: "SUBMIT_OK", result: {} },
        { type: "DIG_DONE" },
        { type: "NEXT" },
      ),
    ).not.toThrow();
  });
});

describe("roundClock", () => {
  it("shows the full length before drawing and while the countdown runs", () => {
    expect(roundClock(ready(), 0).secondsLeft).toBe(ROUND_MS / 1000);
    const c = run(ready(), { type: "START", nowMs: 1000 });
    expect(roundClock(c, 1000)).toEqual({ countdownStep: 3, secondsLeft: ROUND_MS / 1000 });
    expect(roundClock(c, 2000).countdownStep).toBe(2);
    expect(roundClock(c, 3999).countdownStep).toBe(1);
  });

  it("counts whole seconds down while drawing", () => {
    const s = drawing();
    expect(roundClock(s, DRAW_AT).secondsLeft).toBe(ROUND_MS / 1000);
    expect(roundClock(s, DRAW_AT + ROUND_MS - 999).secondsLeft).toBe(1);
    expect(roundClock(s, DRAW_AT + ROUND_MS).secondsLeft).toBe(0);
  });

  it("freezes while paused and after an early submit", () => {
    const paused = run(drawing(), { type: "POWER_UP_OPEN", nowMs: DRAW_AT + 5000 });
    expect(roundClock(paused, DRAW_AT + 50_000).secondsLeft).toBe(ROUND_MS / 1000 - 5);
    const sub = run(drawing(), { type: "SUBMIT", guess, nowMs: DRAW_AT + 7000 });
    expect(roundClock(sub, DRAW_AT + 50_000).secondsLeft).toBe(ROUND_MS / 1000 - 7);
  });
});
