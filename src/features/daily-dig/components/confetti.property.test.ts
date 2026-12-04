import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { sampleRun } from "../run/fixtures";
import { TIERS, type Tier } from "../run/model";
import { confettiFor } from "./confetti";
import { confettiCount } from "./summary-motion";

const seed = fc.string({ minLength: 1, maxLength: 20 });
const count = fc.integer({ min: 0, max: 200 });
const spread = fc.constantFrom(150, 300);

describe("confetti properties", () => {
  it("P1: total bits = main + second (25-35) + cannons (60-80 on a big day, else 0)", () => {
    fc.assert(
      fc.property(seed, count, spread, fc.boolean(), (s, n, spreadPx, big) => {
        const bits = confettiFor(s, n, { spreadPx, big });
        const cannons = bits.filter((b) => b.wave.startsWith("cannon")).length;
        const second = bits.filter((b) => b.wave === "second").length;
        const main = bits.filter((b) => b.wave === "main").length;
        expect(main).toBe(n);
        expect(second).toBeGreaterThanOrEqual(25);
        expect(second).toBeLessThanOrEqual(35);
        if (big) {
          expect(cannons).toBeGreaterThanOrEqual(60);
          expect(cannons).toBeLessThanOrEqual(80);
        } else {
          expect(cannons).toBe(0);
        }
        expect(bits.length).toBe(n + second + cannons);
      }),
    );
  });

  it("P2: main and second bits peak within the spread, with delays in their windows", () => {
    fc.assert(
      fc.property(seed, count, spread, (s, n, spreadPx) => {
        const bits = confettiFor(s, n, { spreadPx, big: false });
        for (const b of bits) {
          if (b.wave !== "main" && b.wave !== "second") continue;
          expect(Math.hypot(b.dx, b.dy)).toBeLessThanOrEqual(spreadPx + 1e-9);
          if (b.wave === "main") {
            expect(b.delayMs).toBeGreaterThanOrEqual(0);
            expect(b.delayMs).toBeLessThanOrEqual(120);
          } else {
            expect(b.delayMs).toBeGreaterThanOrEqual(150);
            expect(b.delayMs).toBeLessThanOrEqual(270);
          }
        }
      }),
    );
  });

  it("P3: the same seed, count and options give equal bits", () => {
    fc.assert(
      fc.property(seed, count, spread, fc.boolean(), (s, n, spreadPx, big) => {
        const opts = { spreadPx, big };
        expect(confettiFor(s, n, opts)).toEqual(confettiFor(s, n, opts));
      }),
    );
  });

  it("P4: confettiCount is 0 at zero depth, 70-100 on a normal day, 140-200 on a big day", () => {
    const tiers = fc.array(fc.option(fc.constantFrom(...TIERS), { nil: null }), {
      maxLength: 7,
    });
    fc.assert(
      fc.property(tiers, fc.option(fc.integer({ min: 0, max: 100 }), { nil: null }), (t, beat) => {
        const { summary } = sampleRun(t as (Tier | null)[]);
        const withBeat = { ...summary, beatPercent: beat };
        const n = confettiCount(withBeat);
        if (summary.totalMetres === 0) {
          expect(n).toBe(0);
          return;
        }
        const big = summary.rounds.some((r) => r.tier === "moonstone") || (beat ?? 0) >= 90;
        if (big) {
          expect(n).toBeGreaterThanOrEqual(140);
          expect(n).toBeLessThanOrEqual(200);
        } else {
          expect(n).toBeGreaterThanOrEqual(70);
          expect(n).toBeLessThanOrEqual(100);
        }
      }),
    );
  });
});
