import { describe, expect, it } from "vitest";
import { blankImage, paintPoints, rectPoints } from "../testing/canvas-fixtures";
import { rasterInput } from "./raster-input";

describe("rasterInput", () => {
  it("returns null for a blank canvas", () => {
    expect(rasterInput(blankImage())).toBeNull();
  });

  it("gives 784 coverage values from 0 to 1 with no contrast lift", () => {
    const out = rasterInput(paintPoints(blankImage(), rectPoints(50, 40, 150, 120), 0));
    expect(out).toHaveLength(784);
    const values = Array.from(out as Float32Array);
    expect(Math.min(...values)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...values)).toBeLessThan(1);
    expect(Math.max(...values)).toBeGreaterThan(0);
  });

  it("is the same wherever the ink sits", () => {
    const at = (dx: number, dy: number) =>
      rasterInput(paintPoints(blankImage(), rectPoints(10 + dx, 10 + dy, 60 + dx, 40 + dy), 1));
    expect(at(120, 90)).toEqual(at(0, 0));
  });
});
