import { describe, expect, it } from "vitest";
import { replayDurationMs, shouldAnimateReplay, strokesAtReplayTime, truncateAt } from "./replay";
import type { Stroke } from "./types";

// A stroke whose points run from t=0 to t=lastT in steps of 100 ms.
const timed = (lastT: number): Stroke => {
  const points: [number, number, number][] = [];
  for (let t = 0; t <= lastT; t += 100) points.push([t % 320, 0, t]);
  if (points[points.length - 1]?.[2] !== lastT) points.push([1, 1, lastT]);
  return { color: 1, size: 2, points };
};

describe("replay timeline", () => {
  it("plays 2500 ms at real speed: duration 2500, and elapsed 1250 shows points with t <= 1250", () => {
    const d = [timed(2500)];
    expect(replayDurationMs(d)).toBe(2500);
    const frame = strokesAtReplayTime(d, 1250);
    const ts = frame.flatMap((s) => s.points.map((p) => p[2]));
    expect(Math.max(...ts)).toBeLessThanOrEqual(1250);
    expect(Math.max(...ts)).toBeGreaterThan(1150);
  });

  it("clamps the duration to 2000 for a 500 ms drawing and to 3000 for a 9000 ms drawing", () => {
    expect(replayDurationMs([timed(500)])).toBe(2000);
    expect(replayDurationMs([timed(9000)])).toBe(3000);
  });

  it("maps elapsed time linearly to source time: 9000 ms drawing at 1000 ms elapsed shows t <= 3000", () => {
    // D = 9000, duration = 3000, so sourceT = 1000 * 9000 / 3000 = 3000 (design "Replay").
    const d = [timed(9000)];
    const ts = strokesAtReplayTime(d, 1000).flatMap((s) => s.points.map((p) => p[2]));
    expect(Math.max(...ts)).toBe(3000);
  });

  it("returns every point at elapsed >= duration, so the last frame equals the full drawing", () => {
    // Two strokes on one timeline: the second starts where the first ends, so t never decreases.
    const second: Stroke = {
      color: 2,
      size: 2,
      points: [
        [9, 9, 9000],
        [8, 8, 9500],
      ],
    };
    const d = [timed(9000), second];
    expect(strokesAtReplayTime(d, 3000)).toEqual(d);
    expect(strokesAtReplayTime(d, 10000)).toEqual(d);
  });

  it("drops strokes with no visible points and keeps partially drawn strokes", () => {
    const early: Stroke = {
      color: 2,
      size: 2,
      points: [
        [0, 0, 0],
        [1, 1, 10],
      ],
    };
    const late: Stroke = {
      color: 3,
      size: 2,
      points: [
        [5, 5, 500],
        [6, 6, 600],
      ],
    };
    expect(truncateAt([early, late], 100)).toEqual([early]);
    expect(truncateAt([early, late], 550)).toEqual([early, { ...late, points: [[5, 5, 500]] }]);
  });

  it("a one-dot drawing (D = 0) shows all points at any elapsed time and has duration 2000", () => {
    const dot: Stroke[] = [{ color: 1, size: 2, points: [[3, 3, 0]] }];
    expect(replayDurationMs(dot)).toBe(2000);
    expect(strokesAtReplayTime(dot, 0)).toEqual(dot);
    expect(strokesAtReplayTime(dot, 1500)).toEqual(dot);
  });

  it("an empty drawing has duration 0 and no strokes at any time", () => {
    expect(replayDurationMs([])).toBe(0);
    expect(strokesAtReplayTime([], 0)).toEqual([]);
    expect(strokesAtReplayTime([], 1000)).toEqual([]);
  });

  it("does not mutate its input", () => {
    const d = [timed(2500)];
    const copy = structuredClone(d);
    strokesAtReplayTime(d, 1000);
    truncateAt(d, 100);
    expect(d).toEqual(copy);
  });

  it("shouldAnimateReplay: reduced motion needs an explicit request", () => {
    expect(shouldAnimateReplay(true, false)).toBe(false);
    expect(shouldAnimateReplay(true, true)).toBe(true);
    expect(shouldAnimateReplay(false, false)).toBe(true);
  });
});
