import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { LIMITS } from "../constants";
import type { Drawing, Point } from "../types";
import { drawingByteSize, validateDrawing } from "./drawing";

// Independent byte oracle: the UTF-8 length of the JSON, as the spec defines it.
const oracleBytes = (d: Drawing) => new TextEncoder().encode(JSON.stringify(d)).length;
const fitsAll = (d: Drawing) =>
  d.length <= LIMITS.maxStrokes &&
  d.every((s) => s.points.length <= LIMITS.maxPointsPerStroke) &&
  oracleBytes(d) <= LIMITS.maxBytes;

const full = (n: number): Point[] =>
  Array.from({ length: n }, () => [319, 239, LIMITS.maxT] as Point);

describe("P2 drawing limits, schema half", () => {
  it("accepts exactly when the points, strokes and bytes are within limits (points axis)", () => {
    fc.assert(
      fc.property(fc.integer({ min: 1990, max: 2010 }), (n) => {
        const d: Drawing = [{ color: 15, size: 5, points: full(n) }];
        expect(validateDrawing(d).success).toBe(fitsAll(d));
      }),
      { numRuns: 30 },
    );
  });

  it("accepts exactly when the strokes are within limits (strokes axis)", () => {
    fc.assert(
      fc.property(fc.integer({ min: 190, max: 210 }), (n) => {
        const d: Drawing = Array.from({ length: n }, () => ({
          color: 1,
          size: 2 as const,
          points: [[0, 0, 0] as Point],
        }));
        expect(validateDrawing(d).success).toBe(fitsAll(d));
      }),
      { numRuns: 30 },
    );
  });

  it("accepts exactly when the bytes are within limits, near the 131072 boundary", () => {
    // Three full strokes, then a fourth stroke of m points. Keep only the m whose size lies
    // within 200 bytes either side of the limit.
    const base = (m: number): Drawing => [
      { color: 15, size: 5, points: full(2000) },
      { color: 15, size: 5, points: full(2000) },
      { color: 15, size: 5, points: full(2000) },
      { color: 15, size: 5, points: full(m) },
    ];
    const nearLimit: number[] = [];
    for (let m = 1; m <= 2000; m++) {
      const size = oracleBytes(base(m));
      if (Math.abs(size - LIMITS.maxBytes) <= 200) nearLimit.push(m);
    }
    expect(nearLimit.length).toBeGreaterThan(0);
    fc.assert(
      fc.property(fc.constantFrom(...nearLimit), (m) => {
        const d = base(m);
        expect(validateDrawing(d).success).toBe(fitsAll(d));
        expect(drawingByteSize(d)).toBe(oracleBytes(d));
      }),
      { numRuns: 30 },
    );
  });
});
