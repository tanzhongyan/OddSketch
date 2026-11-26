import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { rarityBonus } from "./rarity-bonus";

describe("rarityBonus", () => {
  it("returns 0 for null", () => {
    expect(rarityBonus(null)).toBe(0);
  });

  it("returns 200 for share 0", () => {
    expect(rarityBonus(0)).toBe(200);
  });

  it("returns 0 for share 1", () => {
    expect(rarityBonus(1)).toBe(0);
  });

  it("returns 100 for share 0.5", () => {
    expect(rarityBonus(0.5)).toBe(100);
  });

  it("returns 175 for share 0.123 (round(200 * 0.877))", () => {
    expect(rarityBonus(0.123)).toBe(175);
  });

  it("clamps negative share to 0 (gives 200) and share > 1 to 1 (gives 0)", () => {
    expect(rarityBonus(-1)).toBe(200);
    expect(rarityBonus(2)).toBe(0);
  });
});

describe("rarityBonus properties (P9)", () => {
  it("returns an integer from 0 to 200 for any share in [0, 1] or null", () => {
    fc.assert(
      fc.property(fc.option(fc.double({ min: 0, max: 1, noNaN: true }), { nil: null }), (share) => {
        const bonus = rarityBonus(share);
        expect(Number.isInteger(bonus)).toBe(true);
        expect(bonus).toBeGreaterThanOrEqual(0);
        expect(bonus).toBeLessThanOrEqual(200);
      }),
    );
  });

  it("is monotonically non-increasing for a <= b in [0, 1]", () => {
    fc.assert(
      fc.property(
        fc.double({ min: 0, max: 1, noNaN: true }),
        fc.double({ min: 0, max: 1, noNaN: true }),
        (x, y) => {
          const a = Math.min(x, y);
          const b = Math.max(x, y);
          expect(rarityBonus(a)).toBeGreaterThanOrEqual(rarityBonus(b));
        },
      ),
    );
  });
});
