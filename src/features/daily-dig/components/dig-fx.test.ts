import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { TIERS } from "../run/model";
import { crumbsFor, hitAt, metresPerHit, moveStyleOf } from "./dig-fx";
import type { DigPlan } from "./dig-plan";
import { BLOCKS_BY_TIER } from "./motion";

function digPlan(fromMetres: number, toMetres: number, blocks: number): DigPlan {
  return {
    kind: "dig",
    fromMetres,
    toMetres,
    blocks,
    crossings: [],
    breaksTool: false,
    durationMs: 3000,
  };
}

describe("moveStyleOf", () => {
  it.each([
    ["wobble-spade", "scoop"],
    ["big-spoon", "scoop"],
    ["duck-scoop", "scoop"],
    ["sandcastle-scoop", "scoop"],
    ["map-trowel", "scoop"],
    ["golden-spoon", "scoop"],
    ["suds-scoop", "scoop"],
    ["pointy-pete", "pick"],
    ["moon-rock-pick", "pick"],
    ["candy-corn-pick", "pick"],
    ["spoke-pick", "pick"],
    ["reaper-scoop", "pick"],
    ["twirly-drill", "drill"],
    ["espresso-auger", "drill"],
    ["brrrt-hammer", "hammer"],
    ["chonk-digger", "truck"],
  ] as const)("%s moves as %s", (id, style) => {
    expect(moveStyleOf(id)).toBe(style);
  });

  it("gives scoop for a tool that is not on the list", () => {
    expect(moveStyleOf("unknown")).toBe("scoop");
  });
});

describe("hitAt", () => {
  it("hit k lands at k over blocks, and the last hit lands at 1", () => {
    const plan = digPlan(0, 100, 4);
    expect(hitAt(plan, 1)).toBeCloseTo(0.25);
    expect(hitAt(plan, plan.blocks)).toBe(1);
  });
});

describe("metresPerHit", () => {
  const tierArb = fc.constantFrom(...TIERS);

  it("gives one whole share per block that adds up to the round's metres", () => {
    fc.assert(
      fc.property(
        tierArb,
        fc.integer({ min: 0, max: 2000 }),
        fc.integer({ min: 1, max: 400 }),
        (tier, from, span) => {
          const blocks = BLOCKS_BY_TIER[tier];
          const shares = metresPerHit(digPlan(from, from + span, blocks));
          expect(shares).toHaveLength(blocks);
          expect(shares.reduce((a, b) => a + b, 0)).toBe(span);
          const floor = Math.floor(span / blocks);
          for (const share of shares) {
            expect(share === floor || share === floor + 1).toBe(true);
          }
        },
      ),
    );
  });

  it("gives no shares for a fail", () => {
    expect(metresPerHit({ ...digPlan(5, 5, 0), kind: "fail" })).toEqual([]);
  });
});

describe("crumbsFor", () => {
  it("gives 10 to 16 crumbs within the ranges, the same for the same input", () => {
    fc.assert(
      fc.property(fc.string(), fc.integer({ min: 1, max: 8 }), (seed, hit) => {
        const crumbs = crumbsFor(seed, hit);
        expect(crumbs.length).toBeGreaterThanOrEqual(10);
        expect(crumbs.length).toBeLessThanOrEqual(16);
        for (const c of crumbs) {
          expect(c.dx).toBeGreaterThanOrEqual(-90);
          expect(c.dx).toBeLessThanOrEqual(90);
          expect(c.dy).toBeGreaterThanOrEqual(-80);
          expect(c.dy).toBeLessThanOrEqual(-16);
          expect(c.sizePx).toBeGreaterThanOrEqual(5);
          expect(c.sizePx).toBeLessThanOrEqual(10);
        }
        expect(crumbsFor(seed, hit)).toEqual(crumbs);
      }),
    );
  });
});
