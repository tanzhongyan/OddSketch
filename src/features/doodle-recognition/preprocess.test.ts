import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { preprocessDoodle } from "./preprocess";
import { blankImage, paintPoints, rectPoints } from "./testing/canvas-fixtures";

describe("preprocessDoodle", () => {
  it("returns null for a blank canvas", () => {
    expect(preprocessDoodle(blankImage())).toBeNull();
  });

  it("returns 784 values from 0 to 1 with a solid peak", () => {
    const out = preprocessDoodle(paintPoints(blankImage(), rectPoints(50, 40, 150, 120), 1));
    expect(out).toHaveLength(784);
    expect(Math.max(...(out as Float32Array))).toBe(1);
    expect(Math.min(...(out as Float32Array))).toBeGreaterThanOrEqual(0);
  });

  it("turns a single dot into a centred blob", () => {
    const out = preprocessDoodle(paintPoints(blankImage(), [[100, 100]], 1)) as Float32Array;
    const at = (x: number, y: number) => out[y * 28 + x] as number;
    expect(at(14, 14)).toBeGreaterThan(0.5);
    expect(at(0, 0)).toBe(0);
  });

  it("is position-invariant for any whole-pixel translation (T10)", () => {
    const shape = fc.array(
      fc.tuple(fc.integer({ min: 0, max: 100 }), fc.integer({ min: 0, max: 80 })),
      {
        minLength: 1,
        maxLength: 40,
      },
    );
    fc.assert(
      fc.property(
        shape,
        fc.integer({ min: 0, max: 200 }),
        fc.integer({ min: 0, max: 150 }),
        (points, dx, dy) => {
          const base = paintPoints(
            blankImage(),
            points.map(([x, y]) => [x + 5, y + 5]),
            2,
          );
          const moved = paintPoints(
            blankImage(),
            points.map(([x, y]) => [x + 5 + dx, y + 5 + dy]),
            2,
          );
          expect(preprocessDoodle(moved)).toEqual(preprocessDoodle(base));
        },
      ),
    );
  });
});
