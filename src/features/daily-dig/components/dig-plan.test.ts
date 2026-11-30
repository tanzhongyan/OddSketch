import { describe, expect, it } from "vitest";
import { sampleResult } from "../run/fixtures";
import { TIERS } from "../run/model";
import { digAt, planDig } from "./dig-plan";
import { DIG_MAX_MS } from "./motion";

describe("planDig", () => {
  it.each(TIERS)("keeps a %s dig inside the 3,000 ms cap", (tier) => {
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
