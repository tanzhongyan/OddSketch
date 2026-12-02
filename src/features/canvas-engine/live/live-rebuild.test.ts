import { drawingByteSize } from "@repo/shared/contract";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { DrawingRecorder } from "../recorder";
import { type RecorderAction, recorderActionArb } from "../testing/arbitraries";
import type { CanvasOp } from "../types";
import { createOpBatcher } from "./batcher";
import { applyOp, createRemoteState } from "./receiver";

// Drives a recorder and a batcher with the same actions. Each action that changes the drawing
// sends the matching live op. The timer fires at the positions the generator picks.
const runLive = (actions: RecorderAction[], fireMask: boolean[]) => {
  const clock = { now: 1000 };
  const rec = new DrawingRecorder(() => clock.now);
  const sent: CanvasOp[] = [];
  let tick: (() => void) | null = null;
  const batcher = createOpBatcher({
    send: (op) => sent.push(op),
    setIntervalFn: ((fn: () => void) => {
      tick = fn;
      return 1;
    }) as unknown as typeof setInterval,
    clearIntervalFn: (() => {}) as unknown as typeof clearInterval,
  });

  actions.forEach((action, i) => {
    const wasOpen = rec.open;
    switch (action.type) {
      case "begin": {
        const r = rec.begin(action.color, action.size, action.x, action.y);
        // begin ends an open stroke even when it is then refused, so the receiver must end too.
        if (wasOpen) batcher.end();
        if (r.ok) {
          const s = rec.strokes[rec.strokes.length - 1];
          const first = s?.points[0];
          if (s && first) batcher.point(s.color, s.size, first);
        }
        break;
      }
      case "extend": {
        const r = rec.extend(action.x, action.y);
        const s = rec.strokes[rec.strokes.length - 1];
        if (r.ok && r.added && s) batcher.point(s.color, s.size, r.added);
        break;
      }
      case "end":
        rec.end();
        if (wasOpen) batcher.end();
        break;
      case "undo":
        if (rec.undo()) batcher.undo();
        break;
      case "clear":
        if (rec.clear()) batcher.clear();
        break;
      case "advance":
        clock.now += action.ms;
        break;
    }
    if (fireMask[i]) tick?.();
  });
  batcher.dispose();
  return { rec, sent };
};

describe("P3 live messages rebuild the drawing", () => {
  it("applying every live op in order rebuilds the recorder's drawing exactly", () => {
    fc.assert(
      fc.property(
        fc.array(recorderActionArb, { maxLength: 300 }),
        fc.array(fc.boolean(), { minLength: 300, maxLength: 300 }),
        (actions, fireMask) => {
          const { rec, sent } = runLive(actions, fireMask);
          let state = createRemoteState();
          for (const op of sent) {
            const r = applyOp(state, op);
            expect(r.status).toBe("applied");
            state = r.state;
            expect(state.bytes).toBe(drawingByteSize(state.strokes));
          }
          expect(state.strokes).toEqual(rec.strokes);
        },
      ),
      { numRuns: 100 },
    );
  });
});
