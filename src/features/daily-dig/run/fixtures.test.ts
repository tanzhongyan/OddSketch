import { describe, expect, it } from "vitest";
import { MAX_TOTAL_METRES } from "../layers";
import { SAMPLE_DATE, sampleDistribution, sampleResult, sampleRun, sampleToday } from "./fixtures";
import { TIER_METRES } from "./model";

describe("sample round results", () => {
  it("a failed round digs nothing and carries no label", () => {
    expect(sampleResult(1, null)).toMatchObject({
      valid: false,
      outcome: "timed_out",
      label: null,
      tier: null,
      metres: 0,
      totalMetres: 0,
    });
  });

  it("a dug round is confirmed and adds its tier's metres", () => {
    expect(sampleResult(2, "nugget", {}, 40)).toMatchObject({
      valid: true,
      outcome: "confirmed",
      label: "cat",
      metres: TIER_METRES.nugget,
      totalMetres: 40 + TIER_METRES.nugget,
    });
  });

  it("overrides replace any field", () => {
    expect(sampleResult(1, "crumb", { streak: 9 }).streak).toBe(9);
  });
});

describe("sample run", () => {
  it("adds the rounds up and matches the summary total", () => {
    const { results, summary } = sampleRun(["crumb", null, "moonstone"]);
    expect(results.map((r) => r.totalMetres)).toEqual([4, 4, 4 + TIER_METRES.moonstone]);
    expect(summary.totalMetres).toBe(4 + TIER_METRES.moonstone);
    expect(summary.rounds.map((r) => [r.tier, r.metres])).toEqual([
      ["crumb", 4],
      [null, 0],
      ["moonstone", TIER_METRES.moonstone],
    ]);
  });

  it("a full run of the deepest tier reaches the maximum", () => {
    const { results, summary } = sampleRun(Array(7).fill("moonstone"));
    expect(results.at(-1)?.totalMetres).toBe(MAX_TOTAL_METRES);
    expect(summary).toMatchObject({ totalMetres: MAX_TOTAL_METRES, beatPercent: 72 });
  });

  it("a run that dug nothing has no beat-percent and sits in Sunny Lawn", () => {
    const { summary } = sampleRun(Array(7).fill(null));
    expect(summary).toMatchObject({ totalMetres: 0, beatPercent: null, layer: "sunny-lawn" });
  });
});

describe("sample distribution and today", () => {
  it("overrides replace the default distribution fields", () => {
    expect(sampleDistribution({ round: 5 }).round).toBe(5);
    const dist = sampleDistribution();
    expect(dist.top.reduce((sum, row) => sum + row.count, 0) + dist.other.count).toBe(dist.total);
  });

  it("today has seven themes for the sample date and echoes given results", () => {
    const today = sampleToday();
    expect(today.date).toBe(SAMPLE_DATE);
    expect(today.themes).toHaveLength(7);
    expect(today.rounds).toEqual([]);
    const { results } = sampleRun(["crumb"]);
    expect(sampleToday(results).rounds).toEqual(results);
  });
});
