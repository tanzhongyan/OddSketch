import { drawingByteSize, validateDrawing } from "@repo/shared/contract";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { LIMITS } from "./constants";
import { DrawingRecorder } from "./recorder";
import { recorderActionArb, runRecorderActions } from "./testing/arbitraries";

describe("P2 drawing limits, recorder half", () => {
  it("keeps the drawing valid and the byte total exact after every action", () => {
    fc.assert(
      fc.property(fc.array(recorderActionArb, { maxLength: 400 }), (actions) => {
        const clock = { now: 1000 };
        const rec = new DrawingRecorder(() => clock.now);
        runRecorderActions(actions, rec, clock, () => {
          expect(validateDrawing(rec.strokes).success).toBe(true);
          expect(rec.bytes).toBe(drawingByteSize(rec.strokes));
        });
      }),
      { numRuns: 100 },
    );
  });

  it("drives the recorder to each limit and keeps the drawing valid there", () => {
    const clock = { now: 1000 };
    const rec = new DrawingRecorder(() => clock.now);

    for (let i = 0; i < LIMITS.maxStrokes; i++) {
      expect(rec.begin(1, 2, i % 320, 0).ok).toBe(true);
      rec.end();
    }
    expect(validateDrawing(rec.strokes).success).toBe(true);
    expect(rec.begin(1, 2, 0, 0)).toEqual({ ok: false, limit: "strokes" });

    rec.clear();
    rec.begin(1, 2, 0, 0);
    for (let i = 1; i < LIMITS.maxPointsPerStroke; i++) {
      expect(rec.extend(i % 2 === 0 ? 0 : 319, 0).ok).toBe(true);
    }
    expect(validateDrawing(rec.strokes).success).toBe(true);
    expect(rec.extend(0, 0)).toEqual({ ok: false, limit: "points" });

    rec.clear();
    let sizeHit = false;
    for (let i = 0; i < 100000 && !sizeHit; i++) {
      if (i % 1999 === 0) {
        rec.end();
        rec.begin(1, 2, i % 320, 0);
      }
      const r = rec.extend(i % 2 === 0 ? 0 : 319, 0);
      if (!r.ok) sizeHit = r.limit === "size";
    }
    expect(sizeHit).toBe(true);
    expect(validateDrawing(rec.strokes).success).toBe(true);
    expect(rec.bytes).toBe(drawingByteSize(rec.strokes));
  });
});
