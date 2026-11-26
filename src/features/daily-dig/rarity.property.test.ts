import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { rarityToDepth, STRATA } from "./rarity";

describe("Property 1: rarity-to-depth is monotonic and stays inside its band", () => {
  const fractionArb = fc.integer({ min: 1, max: 100_000 }).chain((total) =>
    fc.record({
      total: fc.constant(total),
      count: fc.integer({ min: 1, max: total }),
    }),
  );

  it("depth lies within the stratum band and stratum interval contains the share (compared with integers)", () => {
    fc.assert(
      fc.property(fractionArb, ({ count, total }) => {
        const { stratum, depth } = rarityToDepth(count, total);
        const stratumDef = STRATA.find((s) => s.id === stratum);
        expect(stratumDef).toBeDefined();

        if (stratumDef) {
          expect(depth).toBeGreaterThanOrEqual(stratumDef.depthTop);
          expect(depth).toBeLessThanOrEqual(stratumDef.depthBottom);

          const b10 = Math.round(stratumDef.shareUpTo * 10);
          const a10 = Math.round(stratumDef.shareAbove * 10);
          expect(count * 1000).toBeLessThanOrEqual(b10 * total);
          expect(count * 1000).toBeGreaterThan(a10 * total);
        }
      }),
      { numRuns: 1000 },
    );
  });

  it("rarity-to-depth is monotonic: c1 * t2 <= c2 * t1 implies depth(c1, t1) >= depth(c2, t2)", () => {
    fc.assert(
      fc.property(fractionArb, fractionArb, (pA, pB) => {
        const [p1, p2] = pA.count * pB.total <= pB.count * pA.total ? [pA, pB] : [pB, pA];

        const r1 = rarityToDepth(p1.count, p1.total);
        const r2 = rarityToDepth(p2.count, p2.total);

        expect(r1.depth).toBeGreaterThanOrEqual(r2.depth);
      }),
      { numRuns: 1000 },
    );
  });
});
