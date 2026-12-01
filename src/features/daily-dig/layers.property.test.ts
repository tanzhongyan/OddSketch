import type { Tier } from "@repo/shared/contract";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { LAYERS, layerOf, MAX_TOTAL_METRES, roundDepth, totalDepth } from "./layers";

const tierArb = fc.constantFrom<Tier>(1, 2, 3, 4, 5, 6);

/** The layer by a plain scan from the top: the last row that starts at or above the total. */
function naiveLayer(total: number): string {
  let id = "";
  for (let i = 0; i < LAYERS.length; i += 1) {
    const row = LAYERS[i] as (typeof LAYERS)[number];
    const next = LAYERS[i + 1];
    if (row.fromMetres <= total && (next === undefined || next.fromMetres > total)) id = row.id;
  }
  return id;
}

describe("Property 1: depth follows the fixed tier, adds up and maps to one layer", () => {
  it("a higher tier never digs less", () => {
    fc.assert(
      fc.property(tierArb, tierArb, (a, b) => {
        const [lo, hi] = a <= b ? [a, b] : [b, a];
        expect(roundDepth(lo)).toBeLessThanOrEqual(roundDepth(hi));
      }),
    );
  });

  it("the total of up to 7 rounds is their sum and at most the maximum", () => {
    fc.assert(
      fc.property(fc.array(fc.option(tierArb, { nil: null }), { maxLength: 7 }), (tiers) => {
        const depths = tiers.map(roundDepth);
        const total = totalDepth(depths);
        expect(total).toBe(depths.reduce((s, d) => s + d, 0));
        expect(total).toBeLessThanOrEqual(MAX_TOTAL_METRES);
      }),
    );
  });

  it("every total from 0 to the maximum lands in exactly one layer, a boundary in the deeper one", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: MAX_TOTAL_METRES }), (total) => {
        expect(layerOf(total)).toBe(naiveLayer(total));
      }),
    );
    for (const row of LAYERS) expect(layerOf(row.fromMetres)).toBe(row.id);
  });
});
