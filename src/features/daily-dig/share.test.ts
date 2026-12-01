import { TIER_METRES, type Tier } from "@repo/shared/contract";
import { describe, expect, it } from "vitest";
import { buildShareText, FAIL_SQUARE, TIER_SQUARE } from "./share";

const r = (tier: Tier | null) => ({ tier, metres: tier ? TIER_METRES[tier] : 0 });

describe("buildShareText", () => {
  it("a mixed run", () => {
    expect(
      buildShareText({
        dayNumber: 14,
        rounds: [1, 1, 2, 4, 3, 1, 2].map((t) => r(t as Tier)),
      }),
    ).toBe("OddSketch Daily Dig #14 · 71 m · 🟫🟫⬜🟦🟨🟫⬜");
  });

  it("every tier has its square, Relic 🟧 and Moonstone 🟪", () => {
    expect(
      buildShareText({
        dayNumber: 1,
        rounds: [1, 2, 3, 4, 5, 6, 6].map((t) => r(t as Tier)),
      }),
    ).toBe("OddSketch Daily Dig #1 · 240 m · 🟫⬜🟨🟦🟧🟪🟪");
    expect(TIER_SQUARE).toEqual({
      1: "🟫",
      2: "⬜",
      3: "🟨",
      4: "🟦",
      5: "🟧",
      6: "🟪",
    });
    expect(FAIL_SQUARE).toBe("⬛");
  });

  it("seven fail rounds are a valid card of 0 m", () => {
    expect(
      buildShareText({
        dayNumber: 3,
        rounds: Array.from({ length: 7 }, () => r(null)),
      }),
    ).toBe("OddSketch Daily Dig #3 · 0 m · ⬛⬛⬛⬛⬛⬛⬛");
  });

  it("a fail round between valid ones keeps its place in the strip", () => {
    expect(
      buildShareText({
        dayNumber: 7,
        rounds: [r(1), r(null), r(6)],
      }),
    ).toBe("OddSketch Daily Dig #7 · 74 m · 🟫⬛🟪");
  });

  it("a run that carries a label never leaks it", () => {
    const rounds = [{ ...r(1), label: "cat", themeId: "ani-pets", prompt: "Furry friends" }];
    const text = buildShareText({ dayNumber: 5, rounds } as never);
    expect(text).not.toContain("cat");
    expect(text).not.toContain("ani-pets");
    expect(text).not.toContain("Furry");
  });
});
