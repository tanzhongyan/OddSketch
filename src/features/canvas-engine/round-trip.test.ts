import { drawingSchema } from "@repo/shared/contract";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { CANVAS_HEIGHT, CANVAS_WIDTH } from "./constants";
import { rasterizeStroke, rasterizeStrokes } from "./raster";
import { replayDurationMs, strokesAtReplayTime } from "./replay";
import { drawingArb } from "./testing/arbitraries";
import type { Drawing, Stroke } from "./types";

// Paints each stroke in consecutive chunks: the first chunk is a prefix, and each later chunk
// is painted with rasterizeStroke's fromPoint so it only adds the new segments.
const paintInChunks = (drawing: Drawing, sizes: number[]): Uint8Array => {
  const buf = new Uint8Array(CANVAS_WIDTH * CANVAS_HEIGHT);
  for (const s of drawing) {
    let start = 0;
    for (const size of sizes) {
      if (start >= s.points.length) break;
      const end = Math.min(s.points.length, start + size);
      const prefix: Stroke = { ...s, points: s.points.slice(0, end) };
      rasterizeStroke(buf, prefix, start);
      start = end;
    }
    // Whatever the chunk sizes did not cover is painted in one final pass.
    if (start < s.points.length) rasterizeStroke(buf, s, start);
  }
  return buf;
};

describe("P1 round-trip", { timeout: 30_000 }, () => {
  it("save and load keeps the drawing and its pixels", () => {
    fc.assert(
      fc.property(drawingArb, (d) => {
        const loaded = drawingSchema.parse(JSON.parse(JSON.stringify(d)));
        expect(loaded).toEqual(d);
        expect(rasterizeStrokes(loaded)).toEqual(rasterizeStrokes(d));
      }),
      { numRuns: 50 },
    );
  });

  it("replay at its full duration paints the same pixels as the drawing", () => {
    fc.assert(
      fc.property(drawingArb, (d) => {
        const full = strokesAtReplayTime(d, replayDurationMs(d));
        expect(rasterizeStrokes(full)).toEqual(rasterizeStrokes(d));
      }),
      { numRuns: 50 },
    );
  });

  it("painting in chunks of any size paints the same pixels as one pass", () => {
    fc.assert(
      fc.property(
        drawingArb,
        fc.array(fc.integer({ min: 1, max: 50 }), { minLength: 1, maxLength: 40 }),
        (d, sizes) => {
          expect(paintInChunks(d, sizes)).toEqual(rasterizeStrokes(d));
        },
      ),
      { numRuns: 50 },
    );
  });
});
