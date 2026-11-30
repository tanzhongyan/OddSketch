import { drawingByteSize } from "@repo/shared/contract";
import { describe, expect, it } from "vitest";
import { LIMITS } from "../constants";
import type { CanvasOp, Point } from "../types";
import { applyOp, createRemoteState, type RemoteState } from "./receiver";

const p = (x: number, y: number, t: number): Point => [x, y, t];
const pts = (n: number, t = 0): Point[] => Array.from({ length: n }, (_, i) => p(i % 320, 0, t));
const points = (seq: number, batch: Point[], color = 1, size: 2 | 5 = 2): CanvasOp => ({
  op: "points",
  seq,
  color,
  size,
  points: batch,
});

// Applies ops in order and fails the test on any non-applied status.
const applyAll = (state: RemoteState, ops: CanvasOp[]): RemoteState => {
  let s = state;
  for (const op of ops) {
    const r = applyOp(s, op);
    expect(r.status).toBe("applied");
    s = r.state;
  }
  return s;
};

describe("live op receiver", () => {
  it("rejects a message that fails the schema, with the same state object returned", () => {
    const s = createRemoteState();
    const r = applyOp(s, { op: "points", seq: 0 });
    expect(r.status).toBe("rejected");
    expect(r.state).toBe(s);
  });

  it("reports stale for seq below nextSeq and gap for seq above it, state unchanged", () => {
    const s = createRemoteState(undefined, 3);
    const stale = applyOp(s, { op: "end", seq: 2 });
    expect(stale.status).toBe("stale");
    expect(stale.state).toBe(s);
    const gap = applyOp(s, { op: "end", seq: 4 });
    expect(gap.status).toBe("gap");
    expect(gap.state).toBe(s);
  });

  it("a points message opens a stroke, and a later batch with the same style extends it", () => {
    let s = applyAll(createRemoteState(), [points(0, [p(0, 0, 0)], 5, 5)]);
    expect(s.open).toBe(true);
    s = applyAll(s, [points(1, [p(1, 1, 1)], 5, 5)]);
    expect(s.strokes).toEqual([{ color: 5, size: 5, points: [p(0, 0, 0), p(1, 1, 1)] }]);
  });

  it("rejects a batch whose colour or size differs from the open stroke", () => {
    const s = applyAll(createRemoteState(), [points(0, [p(0, 0, 0)], 5, 5)]);
    expect(applyOp(s, points(1, [p(1, 1, 1)], 6, 5)).status).toBe("rejected");
    expect(applyOp(s, points(1, [p(1, 1, 1)], 5, 2)).status).toBe("rejected");
  });

  it("end closes the stroke; a following points message opens a new one; end with none open is applied", () => {
    let s = applyAll(createRemoteState(), [points(0, [p(0, 0, 0)])]);
    s = applyAll(s, [{ op: "end", seq: 1 }]);
    expect(s.open).toBe(false);
    s = applyAll(s, [points(2, [p(5, 5, 5)])]);
    expect(s.strokes).toHaveLength(2);
    s = applyAll(s, [
      { op: "end", seq: 3 },
      { op: "end", seq: 4 },
    ]);
    expect(s.open).toBe(false);
  });

  it("undo removes the last stroke and closes any open one; clear empties the list", () => {
    let s = applyAll(createRemoteState(), [points(0, [p(0, 0, 0)]), { op: "end", seq: 1 }]);
    s = applyAll(s, [points(2, [p(1, 1, 1)])]);
    s = applyAll(s, [{ op: "undo", seq: 3 }]);
    expect(s.strokes).toHaveLength(1);
    expect(s.open).toBe(false);
    s = applyAll(s, [{ op: "clear", seq: 4 }]);
    expect(s.strokes).toEqual([]);
    expect(s.bytes).toBe(2);
  });

  it("rejects points that would make 201 strokes, 2001 points in a stroke, or pass 131072 bytes", () => {
    // 201 strokes: 200 one-point strokes, then one more.
    let s = createRemoteState();
    for (let i = 0; i < LIMITS.maxStrokes; i++) {
      s = applyAll(s, [points(s.nextSeq, [p(0, 0, 0)])]);
      s = applyAll(s, [{ op: "end", seq: s.nextSeq }]);
    }
    expect(s.strokes).toHaveLength(200);
    expect(applyOp(s, points(s.nextSeq, [p(0, 0, 0)])).status).toBe("rejected");

    // 2001 points in one stroke.
    let t = applyAll(createRemoteState(), [points(0, pts(100))]);
    for (let i = 0; i < 19; i++) t = applyAll(t, [points(t.nextSeq, pts(100))]);
    expect(t.strokes[0]?.points).toHaveLength(2000);
    expect(applyOp(t, points(t.nextSeq, [p(0, 0, 0)])).status).toBe("rejected");

    // Bytes: one stroke with 100-point batches until the next batch would pass 128 KB.
    let b = applyAll(createRemoteState(), [points(0, pts(100, 600000))]);
    let status = "applied";
    for (let i = 0; i < 40 && status === "applied"; i++) {
      const r = applyOp(b, points(b.nextSeq, pts(100, 600000)));
      status = r.status;
      if (r.status === "applied") b = r.state;
    }
    expect(status).toBe("rejected");
    expect(b.bytes).toBeLessThanOrEqual(LIMITS.maxBytes);
    expect(b.bytes).toBe(drawingByteSize(b.strokes));
  });

  it("rejects a batch whose first t is below the last stored t, and a batch with decreasing t inside", () => {
    const s = applyAll(createRemoteState(), [points(0, [p(0, 0, 100)]), { op: "end", seq: 1 }]);
    expect(applyOp(s, points(2, [p(1, 1, 50)])).status).toBe("rejected");
    expect(applyOp(s, points(2, [p(1, 1, 200), p(2, 2, 150)])).status).toBe("rejected");
  });

  it("never mutates the input state; applied returns a new object with nextSeq + 1", () => {
    const s = createRemoteState();
    const before = structuredClone(s);
    const r = applyOp(s, points(0, [p(0, 0, 0)]));
    expect(s).toEqual(before);
    expect(r.state).not.toBe(s);
    expect(r.state.nextSeq).toBe(1);
  });

  it("createRemoteState(strokes, 7) resets: the next op must have seq 7, and old seq 0 is stale", () => {
    const s = createRemoteState(undefined, 7);
    expect(applyOp(s, { op: "end", seq: 0 }).status).toBe("stale");
    expect(applyOp(s, { op: "end", seq: 7 }).status).toBe("applied");
  });

  it("accepts a message delivered twice only once (second is stale)", () => {
    const first = applyOp(createRemoteState(), points(0, [p(0, 0, 0)]));
    expect(first.status).toBe("applied");
    expect(applyOp(first.state, points(0, [p(0, 0, 0)])).status).toBe("stale");
  });
});
