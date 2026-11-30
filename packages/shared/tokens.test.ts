import { describe, expect, it } from "vitest";
import { checkContrastPairs, contrastRatio, oklchToSrgb } from "./tokens";

describe("brand tokens", () => {
  it("rates black on white near the 21:1 maximum", () => {
    expect(contrastRatio("oklch(0 0 0)", "oklch(1 0 0)")).toBeGreaterThan(20);
  });

  it("converts oklch white and black to the sRGB extremes", () => {
    const white = oklchToSrgb("oklch(1 0 0)");
    const black = oklchToSrgb("oklch(0 0 0)");
    for (const channel of [white.r, white.g, white.b]) expect(channel).toBeCloseTo(1, 3);
    expect(black).toEqual({ r: 0, g: 0, b: 0 });
  });

  it("passes every text pair at WCAG AA in both themes", () => {
    const failures = checkContrastPairs().filter((r) => !r.pass);
    expect(failures).toEqual([]);
  });
});
