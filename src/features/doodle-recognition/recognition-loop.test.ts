import type { Stroke } from "@repo/shared/contract";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRecognitionLoop } from "./recognition-loop";
import type { Guess, RecognitionSource, Recognizer } from "./types";

const pizza: Guess = { label: "pizza", confidence: 0.6 };
const drawing: Stroke[] = [{ color: 1, size: 2, points: [[10, 10, 0]] }];

function setup(initial = { version: 1, empty: false }) {
  const state = { ...initial };
  const source: RecognitionSource = {
    version: () => state.version,
    isEmpty: () => state.empty,
    strokes: () => drawing,
  };
  const pending: Array<(guesses: Guess[]) => void> = [];
  const recognizer: Recognizer = {
    preloadRecognizer: async () => {},
    recognizeDoodle: vi.fn(() => new Promise<Guess[]>((resolve) => pending.push(resolve))),
  };
  const shown: Array<Guess | null> = [];
  const loop = createRecognitionLoop({
    source,
    recognizer,
    intervalMs: 250,
    pollMs: 50,
    now: () => Date.now(),
    onGuess: (guess) => shown.push(guess),
  });
  const settle = async (guesses: Guess[]) => {
    pending.shift()?.(guesses);
    await vi.advanceTimersByTimeAsync(0);
  };
  return {
    state,
    recognizer,
    loop,
    shown,
    settle,
    runs: () => vi.mocked(recognizer.recognizeDoodle).mock.calls.length,
  };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("createRecognitionLoop", () => {
  it("runs at once for a drawing and shows the top guess", async () => {
    const t = setup();
    t.loop.start();
    expect(t.runs()).toBe(1);
    expect(t.recognizer.recognizeDoodle).toHaveBeenCalledWith(drawing);
    await t.settle([pizza, { label: "bread", confidence: 0.1 }]);
    expect(t.shown).toEqual([pizza]);
    t.loop.stop();
  });

  it("starts no run on an empty canvas", async () => {
    const t = setup({ version: 1, empty: true });
    t.loop.start();
    await vi.advanceTimersByTimeAsync(2000);
    expect(t.runs()).toBe(0);
    expect(t.shown).toEqual([]);
    t.loop.stop();
  });

  it("starts no run while the drawing is unchanged", async () => {
    const t = setup();
    t.loop.start();
    await t.settle([pizza]);
    await vi.advanceTimersByTimeAsync(2000);
    expect(t.runs()).toBe(1);
    t.loop.stop();
  });

  it("runs again, at most once per interval, after the drawing changes", async () => {
    const t = setup();
    t.loop.start();
    await t.settle([pizza]);
    t.state.version = 2;
    await vi.advanceTimersByTimeAsync(100);
    expect(t.runs()).toBe(1);
    await vi.advanceTimersByTimeAsync(150);
    expect(t.runs()).toBe(2);
    t.loop.stop();
  });

  it("starts no run while the previous one is pending", async () => {
    const t = setup();
    t.loop.start();
    t.state.version = 2;
    await vi.advanceTimersByTimeAsync(1000);
    expect(t.runs()).toBe(1);
    t.loop.stop();
  });

  it("clears the guess and drops a pending result when the canvas is cleared", async () => {
    const t = setup();
    t.loop.start();
    await t.settle([pizza]);
    t.state.version = 2;
    await vi.advanceTimersByTimeAsync(300);
    t.state.version = 3;
    t.state.empty = true;
    await vi.advanceTimersByTimeAsync(100);
    expect(t.shown).toEqual([pizza, null]);
    await t.settle([{ label: "late", confidence: 0.9 }]);
    expect(t.shown).toEqual([pizza, null]);
    t.loop.stop();
  });

  it("drops a result that arrives after stop", async () => {
    const t = setup();
    t.loop.start();
    t.loop.stop();
    await t.settle([pizza]);
    expect(t.shown).toEqual([]);
  });

  it("reports a failed run and keeps going", async () => {
    const onError = vi.fn();
    const recognizer: Recognizer = {
      preloadRecognizer: async () => {},
      recognizeDoodle: vi.fn().mockRejectedValueOnce(new Error("boom")).mockResolvedValue([pizza]),
    };
    let version = 1;
    const shown: Array<Guess | null> = [];
    const loop = createRecognitionLoop({
      source: { version: () => version, isEmpty: () => false, strokes: () => drawing },
      recognizer,
      intervalMs: 250,
      pollMs: 50,
      now: () => Date.now(),
      onGuess: (g) => shown.push(g),
      onError,
    });
    loop.start();
    await vi.advanceTimersByTimeAsync(0);
    expect(onError).toHaveBeenCalledOnce();
    version = 2;
    await vi.advanceTimersByTimeAsync(300);
    expect(shown).toEqual([pizza]);
    loop.stop();
  });
});

describe("createRecognitionLoop timers and edge cases", () => {
  it("starts one poll timer however often start is called, and stop clears it once", () => {
    const handle = { id: "poll" };
    const setTimer = vi.fn(() => handle);
    const clearTimer = vi.fn();
    const source: RecognitionSource = {
      version: () => 1,
      isEmpty: () => true,
      strokes: () => drawing,
    };
    const loop = createRecognitionLoop({
      source,
      recognizer: { preloadRecognizer: async () => {}, recognizeDoodle: vi.fn() },
      intervalMs: 250,
      pollMs: 50,
      now: () => 0,
      onGuess: () => {},
      setTimer,
      clearTimer,
    });
    loop.start();
    loop.start();
    expect(setTimer).toHaveBeenCalledOnce();
    expect(setTimer).toHaveBeenCalledWith(expect.any(Function), 50);
    loop.stop();
    loop.stop();
    expect(clearTimer).toHaveBeenCalledOnce();
    expect(clearTimer).toHaveBeenCalledWith(handle);
  });

  it("stopping a loop that never started is safe", () => {
    const t = setup();
    expect(() => {
      t.loop.stop();
      t.loop.stop();
    }).not.toThrow();
    expect(t.runs()).toBe(0);
  });

  it("clears the shown guess when the recognizer finds nothing", async () => {
    const t = setup();
    t.loop.start();
    await t.settle([]);
    expect(t.shown).toEqual([null]);
    t.loop.stop();
  });

  it("does not report a clear when nothing was shown", async () => {
    const t = setup({ version: 1, empty: true });
    t.loop.start();
    t.state.empty = true;
    t.state.version = 2;
    await vi.advanceTimersByTimeAsync(300);
    expect(t.shown).toEqual([]);
    t.loop.stop();
  });

  it("keeps running after a failed run when no onError is given", async () => {
    let version = 1;
    const recognizer: Recognizer = {
      preloadRecognizer: async () => {},
      recognizeDoodle: vi.fn().mockRejectedValueOnce(new Error("boom")).mockResolvedValue([pizza]),
    };
    const shown: Array<Guess | null> = [];
    const loop = createRecognitionLoop({
      source: { version: () => version, isEmpty: () => false, strokes: () => drawing },
      recognizer,
      intervalMs: 250,
      pollMs: 50,
      now: () => Date.now(),
      onGuess: (g) => shown.push(g),
    });
    loop.start();
    await vi.advanceTimersByTimeAsync(0);
    version = 2;
    await vi.advanceTimersByTimeAsync(300);
    expect(recognizer.recognizeDoodle).toHaveBeenCalledTimes(2);
    expect(shown).toEqual([pizza]);
    loop.stop();
  });

  it("does not report an error from a run the canvas has already moved past", async () => {
    const onError = vi.fn();
    let reject: (error: Error) => void = () => {};
    const recognizer: Recognizer = {
      preloadRecognizer: async () => {},
      recognizeDoodle: vi.fn(
        () =>
          new Promise<Guess[]>((_resolve, rejectRun) => {
            reject = rejectRun;
          }),
      ),
    };
    const state = { empty: false };
    const loop = createRecognitionLoop({
      source: { version: () => 1, isEmpty: () => state.empty, strokes: () => drawing },
      recognizer,
      intervalMs: 250,
      pollMs: 50,
      now: () => Date.now(),
      onGuess: () => {},
      onError,
    });
    loop.start();
    state.empty = true;
    await vi.advanceTimersByTimeAsync(50);
    reject(new Error("late failure"));
    await vi.advanceTimersByTimeAsync(0);
    expect(onError).not.toHaveBeenCalled();
    loop.stop();
  });

  it("uses the system clock for the throttle when no clock is given", async () => {
    const recognizeDoodle = vi.fn().mockResolvedValue([pizza]);
    const loop = createRecognitionLoop({
      source: { version: () => 1, isEmpty: () => false, strokes: () => drawing },
      recognizer: { preloadRecognizer: async () => {}, recognizeDoodle },
      intervalMs: 250,
      pollMs: 50,
      onGuess: () => {},
    });
    loop.start();
    await vi.advanceTimersByTimeAsync(0);
    expect(recognizeDoodle).toHaveBeenCalledOnce();
    loop.stop();
  });
});
