import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { topGuesses } from "./top-guesses";

describe("topGuesses", () => {
  it("returns the best labels first", () => {
    expect(topGuesses([0.1, 0.6, 0.05, 0.25], ["a", "b", "c", "d"], 3)).toEqual([
      { label: "b", confidence: 0.6 },
      { label: "d", confidence: 0.25 },
      { label: "a", confidence: 0.1 },
    ]);
  });

  it("returns fewer than k when there are fewer classes", () => {
    expect(topGuesses([0.5], ["a"], 3)).toHaveLength(1);
  });

  it("is ordered, bounded and drawn from the input for any probabilities (P5)", () => {
    fc.assert(
      fc.property(
        fc.array(fc.double({ min: 0, max: 1, noNaN: true }), { minLength: 1, maxLength: 60 }),
        (values) => {
          const labels = values.map((_, i) => `c${i}`);
          const top = topGuesses(values, labels, 3);
          expect(top.length).toBe(Math.min(3, values.length));
          for (let i = 1; i < top.length; i++) {
            expect((top[i - 1] as { confidence: number }).confidence).toBeGreaterThanOrEqual(
              (top[i] as { confidence: number }).confidence,
            );
          }
          const best = Math.max(...values);
          expect((top[0] as { confidence: number }).confidence).toBe(best);
          for (const g of top) expect(values[labels.indexOf(g.label)]).toBe(g.confidence);
        },
      ),
    );
  });
});
