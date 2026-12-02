import { canvasOpSchema } from "@repo/shared/contract";
import { describe, expect, it, vi } from "vitest";
import type { CanvasOp, Point } from "../types";
import { createOpBatcher } from "./batcher";

// A manual timer: the test fires the interval callback by hand.
const setup = () => {
  const sent: CanvasOp[] = [];
  let tick: (() => void) | null = null;
  let delay = 0;
  const setIntervalFn = vi.fn((fn: () => void, ms: number) => {
    tick = fn;
    delay = ms;
    return 1;
  }) as unknown as typeof setInterval;
  const clearIntervalFn = vi.fn() as unknown as typeof clearInterval;
  const batcher = createOpBatcher({
    send: (op) => sent.push(op),
    setIntervalFn,
    clearIntervalFn,
  });
  return {
    sent,
    batcher,
    clearIntervalFn,
    fire: () => tick?.(),
    delay: () => delay,
  };
};

const p = (x: number, y: number, t: number): Point => [x, y, t];

describe("live op batcher", () => {
  it("registers a 50 ms interval and sends queued points as one points message", () => {
    const h = setup();
    h.batcher.point(3, 5, p(1, 2, 0));
    h.batcher.point(3, 5, p(3, 4, 1));
    h.fire();
    expect(h.delay()).toBe(50);
    expect(h.sent).toEqual([
      { op: "points", seq: 0, color: 3, size: 5, points: [p(1, 2, 0), p(3, 4, 1)] },
    ]);
  });

  it("flushes the queue when colour or size changes, so each message has one style", () => {
    const h = setup();
    h.batcher.point(1, 2, p(1, 2, 0));
    h.batcher.point(4, 5, p(3, 5, 1));
    h.fire();
    expect(h.sent).toEqual([
      { op: "points", seq: 0, color: 1, size: 2, points: [p(1, 2, 0)] },
      { op: "points", seq: 1, color: 4, size: 5, points: [p(3, 5, 1)] },
    ]);
  });

  it("sends nothing for an interval with no new points", () => {
    const h = setup();
    h.fire();
    expect(h.sent).toEqual([]);
  });

  it("numbers every message from seq 0, rising by one, across op kinds", () => {
    const h = setup();
    h.batcher.point(1, 2, p(0, 0, 0));
    h.batcher.end();
    h.batcher.undo();
    h.batcher.clear();
    expect(h.sent.map((op) => op.seq)).toEqual([0, 1, 2, 3]);
  });

  it("end flushes pending points first, then sends end", () => {
    const h = setup();
    h.batcher.point(1, 2, p(0, 0, 0));
    h.batcher.end();
    expect(h.sent.map((op) => op.op)).toEqual(["points", "end"]);
  });

  it("undo and clear send their op", () => {
    const h = setup();
    h.batcher.undo();
    h.batcher.clear();
    expect(h.sent).toEqual([
      { op: "undo", seq: 0 },
      { op: "clear", seq: 1 },
    ]);
  });

  it("splits 250 queued points into messages of 100, 100 and 50, in order, in one flush", () => {
    const h = setup();
    for (let i = 0; i < 250; i++) h.batcher.point(1, 2, p(i % 320, 0, i));
    h.fire();
    const lengths = h.sent.map((op) => (op.op === "points" ? op.points.length : -1));
    expect(lengths).toEqual([100, 100, 50]);
    const all = h.sent.flatMap((op) => (op.op === "points" ? op.points : []));
    expect(all.map((pt) => pt[2])).toEqual(Array.from({ length: 250 }, (_, i) => i));
  });

  it("dispose flushes, clears the interval, and later ticks send nothing", () => {
    const h = setup();
    h.batcher.point(1, 2, p(0, 0, 0));
    h.batcher.dispose();
    expect(h.sent.map((op) => op.op)).toEqual(["points"]);
    expect(h.clearIntervalFn).toHaveBeenCalledTimes(1);
    h.batcher.point(1, 2, p(9, 9, 9));
    h.fire();
    expect(h.sent).toHaveLength(1);
  });

  it("every sent op passes canvasOpSchema", () => {
    const h = setup();
    h.batcher.point(4, 5, p(10, 10, 0));
    h.batcher.point(4, 5, p(11, 10, 5));
    h.batcher.end();
    h.batcher.undo();
    h.batcher.clear();
    for (const op of h.sent) expect(canvasOpSchema.safeParse(op).success).toBe(true);
  });
});
