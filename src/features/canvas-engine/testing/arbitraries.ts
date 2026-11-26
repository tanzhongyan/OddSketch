import fc from "fast-check";
import { CANVAS_HEIGHT, CANVAS_WIDTH, LIMITS } from "../constants";
import type { Drawing, Point } from "../types";

// Strokes with non-decreasing t across the whole drawing: each point adds a non-negative
// delta to a running clock, capped at LIMITS.maxT.
export const drawingArb: fc.Arbitrary<Drawing> = fc
  .array(
    fc.record({
      color: fc.integer({ min: 0, max: 15 }),
      size: fc.constantFrom(2 as const, 5 as const),
      points: fc.array(
        fc.tuple(
          fc.integer({ min: 0, max: CANVAS_WIDTH - 1 }),
          fc.integer({ min: 0, max: CANVAS_HEIGHT - 1 }),
          fc.nat({ max: 1000 }),
        ),
        { minLength: 1, maxLength: 30 },
      ),
    }),
    { maxLength: 8 },
  )
  .map((strokes) => {
    let clock = 0;
    return strokes.map((stroke) => ({
      color: stroke.color,
      size: stroke.size,
      points: stroke.points.map(([x, y, delta]): Point => {
        clock = Math.min(LIMITS.maxT, clock + delta);
        return [x, y, clock];
      }),
    }));
  });
