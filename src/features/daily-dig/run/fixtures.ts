import { makeFakeDrawing } from "~/features/canvas-engine";
import { layerOf, MAX_TOTAL_METRES } from "../layers";
import { fixtureToday } from "./fixture-port";
import {
  type RunDistribution,
  type RunResult,
  type RunSummary,
  type RunToday,
  TIER_METRES,
  type Tier,
} from "./model";

export const SAMPLE_DATE = "2026-12-10";

/** One stored round. `overrides` can replace any field. */
export function sampleResult(
  round: number,
  tier: Tier | null,
  overrides: Partial<RunResult> = {},
  previousTotal = 0,
): RunResult {
  const metres = tier === null ? 0 : TIER_METRES[tier];
  const totalMetres = Math.min(MAX_TOTAL_METRES, previousTotal + metres);
  return {
    date: SAMPLE_DATE,
    dayNumber: 7,
    round,
    valid: tier !== null,
    outcome: tier === null ? "timed_out" : "confirmed",
    label: tier === null ? null : "cat",
    tier,
    metres,
    totalMetres,
    layer: layerOf(totalMetres),
    streak: 3,
    points: { depth: metres, streakBonus: 0 },
    ...overrides,
  };
}

/** A full run: results and a summary whose totals and layer agree with the tier table. */
export function sampleRun(tiers: readonly (Tier | null)[]): {
  results: RunResult[];
  summary: RunSummary;
} {
  let total = 0;
  const results = tiers.map((tier, i) => {
    const result = sampleResult(i + 1, tier, {}, total);
    total = result.totalMetres;
    return result;
  });
  const summary: RunSummary = {
    date: SAMPLE_DATE,
    dayNumber: 7,
    rounds: results.map((r) => ({
      round: r.round,
      drawing: makeFakeDrawing(r.round),
      label: r.label,
      tier: r.tier,
      metres: r.metres,
      powerUp: null,
    })),
    totalMetres: total,
    layer: layerOf(total),
    streak: 3,
    assisted: false,
    beatPercent: total === 0 ? null : 72,
  };
  return { results, summary };
}

export function sampleDistribution(overrides: Partial<RunDistribution> = {}): RunDistribution {
  return {
    date: SAMPLE_DATE,
    round: 1,
    themeId: "ani-barn",
    total: 120,
    top: [
      { label: "cow", count: 38, percent: 32 },
      { label: "horse", count: 27, percent: 23 },
      { label: "pig", count: 18, percent: 15 },
      { label: "sheep", count: 12, percent: 10 },
      { label: "duck", count: 9, percent: 8 },
    ],
    other: { count: 16, percent: 13 },
    ...overrides,
  };
}

export function sampleToday(rounds: RunResult[] = []): RunToday {
  return fixtureToday(SAMPLE_DATE, rounds);
}
