import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { sampleResult } from "../run/fixtures";
import { TIERS } from "../run/model";
import {
  coverScaleFor,
  crumbsFor,
  hitAt,
  metresPerHit,
  moveStyleOf,
  powerFor,
  rocksFor,
} from "./dig-fx";
import { type DigPlan, planDig } from "./dig-plan";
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
    strikeAt: Array.from({ length: blocks }, (_, i) => (i + 1) / blocks),
    buildUpAt: null,
    payoff: null,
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
  it("hit k lands on the plan's strike k, and the last hit lands before the reveal", () => {
    const plan = planDig(sampleResult(1, "nugget"), 0);
    expect(hitAt(plan, 1)).toBe(plan.strikeAt[0]);
    expect(hitAt(plan, plan.blocks)).toBe(plan.strikeAt.at(-1));
    expect(hitAt(plan, plan.blocks)).toBeLessThan(1);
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
  it("gives 25 to 35 crumbs of 6 to 14 px at power 1, the same for the same input", () => {
    fc.assert(
      fc.property(fc.string(), fc.integer({ min: 1, max: 8 }), (seed, hit) => {
        const crumbs = crumbsFor(seed, hit, 1);
        expect(crumbs.length).toBeGreaterThanOrEqual(25);
        expect(crumbs.length).toBeLessThanOrEqual(35);
        for (const c of crumbs) {
          expect(c.sizePx).toBeGreaterThanOrEqual(6);
          expect(c.sizePx).toBeLessThanOrEqual(14);
        }
        expect(crumbsFor(seed, hit, 1)).toEqual(crumbs);
      }),
    );
  });

  it("throws more and wider crumbs at a higher power", () => {
    const low = crumbsFor("seed", 2, 1);
    const high = crumbsFor("seed", 2, 1.5);
    expect(high.length).toBeGreaterThan(low.length);
    const spread = (cs: typeof low) => Math.max(...cs.map((c) => Math.abs(c.dx)));
    expect(spread(high)).toBeGreaterThan(spread(low));
  });
});

describe("powerFor", () => {
  it("goes from x1.0 at the first hit to x1.5 at the last, with a x1.3 final hit", () => {
    expect(powerFor(1, 5)).toBeCloseTo(1.0);
    expect(powerFor(3, 5)).toBeCloseTo(1.25);
    expect(powerFor(5, 5)).toBeCloseTo(1.5 * 1.3);
  });

  it("gives x1.0 x1.3 for a dig of one hit", () => {
    expect(powerFor(1, 1)).toBeCloseTo(1.3);
  });
});

describe("coverScaleFor", () => {
  it("scales just enough that a shake of the peak never uncovers an edge", () => {
    expect(coverScaleFor(4, 300)).toBeCloseTo(1 + 8 / 300);
    expect(coverScaleFor(0, 300)).toBe(1);
  });
});

describe("rocksFor", () => {
  it("gives 6 to 10 rocks, the same for the same seed and crossing", () => {
    fc.assert(
      fc.property(fc.string(), fc.integer({ min: 1, max: 9 }), (seed, layer) => {
        const rocks = rocksFor(seed, layer);
        expect(rocks.length).toBeGreaterThanOrEqual(6);
        expect(rocks.length).toBeLessThanOrEqual(10);
        expect(rocksFor(seed, layer)).toEqual(rocks);
      }),
    );
  });
});
