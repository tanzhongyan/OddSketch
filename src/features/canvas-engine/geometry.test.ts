import { describe, expect, it } from "vitest";
import { fitScale, pointToLogical } from "./geometry";

describe("pointToLogical", () => {
  it("maps with the rect width, so any CSS scale works", () => {
    expect(pointToLogical(150, 100, { left: 100, top: 50, width: 640, height: 480 })).toEqual([
      25, 25,
    ]);
  });

  it("clamps outside positions to 0..319 and 0..239", () => {
    const rect = { left: 0, top: 0, width: 320, height: 240 };
    expect(pointToLogical(-50, 9999, rect)).toEqual([0, 239]);
    expect(pointToLogical(5000, -1, rect)).toEqual([319, 0]);
  });

  it("returns [0, 0] for a zero-size rect instead of NaN", () => {
    expect(pointToLogical(0, 0, { left: 0, top: 0, width: 0, height: 0 })).toEqual([0, 0]);
  });

  it("floors fractional positions", () => {
    expect(pointToLogical(10.9, 20.7, { left: 0, top: 0, width: 320, height: 240 })).toEqual([
      10, 20,
    ]);
  });
});

describe("fitScale", () => {
  it("returns 1 instead of NaN for a NaN container size", () => {
    expect(fitScale(Number.NaN, 240)).toBe(1);
  });

  it("returns whole-number scales, never below 1", () => {
    expect(fitScale(960, 720)).toBe(3);
    expect(fitScale(700, 500)).toBe(2);
    expect(fitScale(320, 240)).toBe(1);
    expect(fitScale(100, 100)).toBe(1);
  });
});
