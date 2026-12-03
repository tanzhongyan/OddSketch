import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { confettiFor } from "./confetti";

describe("confettiFor", () => {
  it("gives the asked count, each bit in range, and the same bits for the same seed", () => {
    fc.assert(
      fc.property(fc.string(), fc.integer({ min: 0, max: 120 }), (seed, count) => {
        const bits = confettiFor(seed, count);
        expect(bits).toHaveLength(count);
        for (const bit of bits) {
          expect(bit.delayMs).toBeGreaterThanOrEqual(0);
          expect(bit.delayMs).toBeLessThan(120);
          expect(bit.colourIndex).toBeGreaterThanOrEqual(0);
          expect(bit.colourIndex).toBeLessThan(6);
        }
        expect(confettiFor(seed, count)).toEqual(bits);
      }),
    );
  });
});
