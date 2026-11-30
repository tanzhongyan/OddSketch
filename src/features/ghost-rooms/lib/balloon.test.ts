import { describe, expect, it } from "vitest";
import { balloonScale, balloonStage, secondsLeft } from "./balloon";

describe("balloon", () => {
  it("changes stage at 40, 66 and 85 percent", () => {
    expect([0, 0.39, 0.4, 0.65, 0.66, 0.84, 0.85, 1].map(balloonStage)).toEqual([
      "calm",
      "calm",
      "wobbling",
      "wobbling",
      "worried",
      "worried",
      "panicked",
      "panicked",
    ]);
  });

  it("scales from 1 to 1.76 and grows with the share", () => {
    expect(balloonScale(0, false)).toBe(1);
    expect(balloonScale(0.5, false)).toBeCloseTo(1.3);
    expect(balloonScale(1, false)).toBeCloseTo(1.76);
    expect(balloonScale(0.3, false)).toBeLessThan(balloonScale(0.6, false));
  });

  it("steps every 10 percent under reduced motion", () => {
    expect(balloonScale(0.19, true)).toBeCloseTo(1.06);
    expect(balloonScale(0.2, true)).toBeCloseTo(1.12);
    expect(balloonScale(1, true)).toBeCloseTo(1.6);
  });

  it("clamps out-of-range shares", () => {
    expect(balloonScale(-1, false)).toBe(1);
    expect(balloonScale(3, false)).toBeCloseTo(1.76);
  });

  it("counts whole seconds up", () => {
    expect(secondsLeft(15000, 0)).toBe(15);
    expect(secondsLeft(15000, 0.5)).toBe(8);
    expect(secondsLeft(15000, 1)).toBe(0);
  });
});
