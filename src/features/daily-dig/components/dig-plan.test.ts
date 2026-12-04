import { describe, expect, it } from "vitest";
import { sampleResult } from "../run/fixtures";
import { TIERS, type Tier } from "../run/model";
import {
  type DigPlan,
  digAt,
  inBuildUp,
  planDig,
  strikeGaps,
  strikeShakePx,
  strikeShares,
} from "./dig-plan";
import { DIG_MAX_MS, HIT_STOP_MS, REVEAL_MS, SWING_MS, TIER_PAYOFF } from "./motion";

describe("planDig", () => {
  it.each(TIERS)("keeps a %s dig inside the 4,700 ms budget", (tier) => {
    expect(planDig(sampleResult(1, tier), 0).durationMs).toBeLessThanOrEqual(DIG_MAX_MS);
  });

  it("uses more blocks for rarer tiers", () => {
    expect(planDig(sampleResult(1, "crumb"), 0).blocks).toBe(2);
    expect(planDig(sampleResult(1, "moonstone"), 0).blocks).toBe(8);
  });

  it("lists the layers crossed on the way down", () => {
    const plan = planDig(sampleResult(2, "crystal", {}, 20), 20);
    expect(plan.crossings.map((c) => c.name)).toEqual(["Root Tangle"]);
  });

  it("breaks the tool only when the total reaches 400 m", () => {
    expect(planDig(sampleResult(6, "crystal", {}, 371), 371).breaksTool).toBe(false);
    expect(planDig(sampleResult(6, "relic", {}, 360), 360).breaksTool).toBe(true);
  });

  it("plays the fail beat for a 0 m round without moving the total", () => {
    const plan = planDig(sampleResult(3, null, {}, 40), 40);
    expect(plan).toMatchObject({ kind: "fail", fromMetres: 40, toMetres: 40, breaksTool: false });
  });

  it("rolls the counter and breaks blocks with progress", () => {
    const plan = planDig(sampleResult(1, "pebble"), 0);
    expect(digAt(plan, 0)).toEqual({ metres: 0, blocksBroken: 0 });
    expect(digAt(plan, 1)).toEqual({ metres: 8, blocksBroken: 3 });
  });
});

describe("strikes drive depth", () => {
  const tierIndex = (tier: Tier) => TIERS.indexOf(tier) + 1;

  it.each(TIERS)("moves a %s dig one step per strike, landing on the strike", (tier) => {
    const plan = planDig(sampleResult(4, tier, {}, 210), 210);
    const shares = strikeShares(plan.toMetres - plan.fromMetres, plan.blocks);
    expect(plan.strikeAt).toHaveLength(plan.blocks);
    let depth = plan.fromMetres;
    plan.strikeAt.forEach((at, i) => {
      // Just before the strike the depth is still the last step; on the strike it moves one step.
      expect(digAt(plan, at - 1e-6)).toEqual({ metres: depth, blocksBroken: i });
      depth += shares[i] ?? 0;
      expect(digAt(plan, at)).toEqual({ metres: depth, blocksBroken: i + 1 });
    });
    expect(depth).toBe(plan.toMetres);
  });

  it("gives deeper tiers more strikes", () => {
    const counts = TIERS.map((tier) => planDig(sampleResult(1, tier), 0).blocks);
    expect(counts).toEqual([...counts].sort((a, b) => a - b));
    expect(new Set(counts).size).toBe(TIERS.length);
  });

  it.each(TIERS)("speeds the %s strikes up: no beat is slower than the one before", (tier) => {
    const gaps = strikeGaps(tier);
    const swings = gaps.map((g, i) =>
      i === gaps.length - 1 ? g - TIER_PAYOFF[tier].buildUpMs : g,
    );
    for (let i = 1; i < swings.length; i++) {
      expect(swings[i]).toBeLessThanOrEqual(swings[i - 1] as number);
    }
    expect(swings.at(-1)).toBeLessThan(swings[0] as number);
    // A swing with its hit-stop always ends before the next strike.
    expect(Math.min(...swings)).toBeGreaterThan(HIT_STOP_MS + SWING_MS);
  });

  it.each(TIERS.filter((t) => tierIndex(t) >= 4))(
    "plays the last fifth of a %s dig at the fastest beat",
    (tier) => {
      const gaps = strikeGaps(tier);
      const fast = TIER_PAYOFF[tier].fastMs;
      const tail = Math.ceil(gaps.length * 0.2);
      const swings = gaps.map((g, i) =>
        i === gaps.length - 1 ? g - TIER_PAYOFF[tier].buildUpMs : g,
      );
      expect(swings.slice(-tail)).toEqual(Array(tail).fill(fast));
    },
  );

  it.each(TIERS)("lands every %s strike before the reveal and inside the budget", (tier) => {
    const plan = planDig(sampleResult(1, tier), 0);
    const last = plan.strikeAt.at(-1) ?? 1;
    expect(plan.durationMs).toBeLessThanOrEqual(DIG_MAX_MS);
    expect(Math.abs(plan.durationMs * (1 - last) - REVEAL_MS[tier])).toBeLessThanOrEqual(1);
  });

  it("crosses a layer on the strike that breaks into it", () => {
    const plan = planDig(sampleResult(4, "moonstone", {}, 210), 210);
    const [gem] = plan.crossings;
    expect(gem?.name).toBe("Gem Pocket");
    const k = plan.strikeAt.indexOf(gem?.at ?? -1);
    expect(digAt(plan, plan.strikeAt[k - 1] ?? 0).metres).toBeLessThan(250);
    expect(digAt(plan, gem?.at ?? 0).metres).toBeGreaterThanOrEqual(250);
  });
});

describe("rarity payoff", () => {
  const plans = TIERS.map((tier) => planDig(sampleResult(1, tier), 0));

  it("escalates with every tier: time, strikes, shake, dirt and build-up never go down", () => {
    for (let i = 1; i < plans.length; i++) {
      const [prev, next] = [plans[i - 1], plans[i]] as [DigPlan, DigPlan];
      expect(next.durationMs).toBeGreaterThan(prev.durationMs);
      expect(next.blocks).toBeGreaterThan(prev.blocks);
      expect(next.payoff?.shakePx).toBeGreaterThan(prev.payoff?.shakePx ?? 0);
      expect(next.payoff?.burst).toBeGreaterThanOrEqual(prev.payoff?.burst ?? 0);
      expect(next.payoff?.buildUpMs).toBeGreaterThanOrEqual(prev.payoff?.buildUpMs ?? 0);
      expect(next.payoff?.confetti).toBeGreaterThanOrEqual(prev.payoff?.confetti ?? 0);
    }
  });

  it("keeps tiers 1 to 3 short, and gives tiers 4 to 6 a build-up and a cheer", () => {
    for (const [i, plan] of plans.entries()) {
      if (i < 3) {
        expect(plan.buildUpAt).toBeNull();
        expect(plan.durationMs).toBeLessThan(2000);
      } else {
        expect(plan.buildUpAt).not.toBeNull();
        expect(plan.payoff?.buildUpLine).toBeTruthy();
        expect(plan.payoff?.cheer).toBeTruthy();
      }
    }
  });

  it("holds the build-up between the last two strikes", () => {
    const plan = planDig(sampleResult(1, "relic"), 0);
    const [beforeLast, last] = plan.strikeAt.slice(-2) as [number, number];
    expect(plan.buildUpAt).toBeGreaterThan(beforeLast);
    expect(inBuildUp(plan, (plan.buildUpAt ?? 0) + 0.01)).toBe(true);
    expect(inBuildUp(plan, beforeLast)).toBe(false);
    expect(inBuildUp(plan, last)).toBe(false);
  });

  it("gives the finale to Moonstone only", () => {
    expect(plans.map((p) => p.payoff?.finale)).toEqual([false, false, false, false, false, true]);
  });

  it("shakes every strike between 2 and 6 px, harder for a rarer tier", () => {
    for (const plan of plans) {
      for (let k = 1; k <= plan.blocks; k++) {
        const px = strikeShakePx(plan, k);
        expect(px).toBeGreaterThanOrEqual(2);
        expect(px).toBeLessThanOrEqual(6);
      }
    }
    const finals = plans.map((p) => strikeShakePx(p, p.blocks));
    expect(finals).toEqual([...finals].sort((a, b) => a - b));
    expect(finals[0]).toBeLessThan(finals[5] as number);
  });

  it("plays no payoff for a fail", () => {
    const plan = planDig(sampleResult(3, null, {}, 40), 40);
    expect(plan).toMatchObject({ strikeAt: [], buildUpAt: null, payoff: null });
    expect(digAt(plan, 1)).toEqual({ metres: 40, blocksBroken: 0 });
  });
});
