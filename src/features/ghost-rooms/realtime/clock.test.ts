import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { realClock } from "./clock";

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("realClock.now", () => {
  it("returns the performance.now reading, not the wall clock", () => {
    vi.spyOn(performance, "now").mockReturnValue(1234.5);
    vi.setSystemTime(new Date("2026-12-01T12:00:00.000Z"));
    expect(realClock.now()).toBe(1234.5);
  });
});

describe("realClock.setTimeout", () => {
  it("runs the callback once after exactly the given delay", () => {
    const cb = vi.fn();
    realClock.setTimeout(cb, 100);
    vi.advanceTimersByTime(99);
    expect(cb).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(cb).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1_000);
    expect(cb).toHaveBeenCalledTimes(1);
  });

  it("the returned cancel stops the callback from running", () => {
    const cb = vi.fn();
    const cancel = realClock.setTimeout(cb, 100);
    cancel();
    vi.advanceTimersByTime(500);
    expect(cb).not.toHaveBeenCalled();
  });

  it("cancelling after the callback ran is harmless and does not re-run it", () => {
    const cb = vi.fn();
    const cancel = realClock.setTimeout(cb, 10);
    vi.advanceTimersByTime(10);
    expect(() => cancel()).not.toThrow();
    vi.advanceTimersByTime(10);
    expect(cb).toHaveBeenCalledTimes(1);
  });
});
