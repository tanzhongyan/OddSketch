import { CORE_METRES, LAYERS, type LayerId } from "../layers";
import type { RunResult, Tier } from "../run/model";
import {
  BLOCKS_BY_TIER,
  DIG_BLOCK_MS,
  DIG_MAX_MS,
  FAIL_TOTAL_MS,
  HIT_STOP_MS,
  REVEAL_MS,
  STRIKE_SHAKE_MIN_PX,
  SWING_MS,
  TIER_PAYOFF,
  type TierPayoff,
} from "./motion";

export interface DigPlan {
  kind: "dig" | "fail";
  fromMetres: number;
  toMetres: number;
  /** Strikes of the tool; each one digs one step. */
  blocks: number;
  /** Layers entered on the way down, with the progress (0 to 1) of the strike that breaks in. */
  crossings: { layer: LayerId; name: string; at: number }[];
  /** True only when the round ends inside the core. */
  breaksTool: boolean;
  durationMs: number;
  /** Progress (0 to 1) at which each strike lands, in order. Empty for a fail. */
  strikeAt: number[];
  /** Progress at which the build-up beat before the final strike starts; null without one. */
  buildUpAt: number | null;
  /** What the tier adds to the dig; null for a fail. */
  payoff: TierPayoff | null;
}

/**
 * The wait before each strike lands, in ms: slow first, faster each strike, and for a tier with a
 * build-up the last 20% of strikes at the fastest beat. The build-up hold is added before the last.
 */
export function strikeGaps(tier: Tier): number[] {
  const n = BLOCKS_BY_TIER[tier];
  const { fastMs, buildUpMs } = TIER_PAYOFF[tier];
  const fastCount = buildUpMs > 0 ? Math.max(1, Math.ceil(n * 0.2)) : 1;
  const rampEnd = n - fastCount;
  return Array.from({ length: n }, (_, i) => {
    const gap = i >= rampEnd ? fastMs : DIG_BLOCK_MS - ((DIG_BLOCK_MS - fastMs) * i) / rampEnd;
    return i === n - 1 ? gap + buildUpMs : gap;
  });
}

/** Whole metres for each of `n` strikes, adding up to `total`; the first strikes take the rest. */
export function strikeShares(total: number, n: number): number[] {
  if (n <= 0) return [];
  const base = Math.floor(total / n);
  const remainder = total % n;
  return Array.from({ length: n }, (_, i) => base + (i < remainder ? 1 : 0));
}

const failPlan = (at: number): DigPlan => ({
  kind: "fail",
  fromMetres: at,
  toMetres: at,
  blocks: 0,
  crossings: [],
  breaksTool: false,
  durationMs: FAIL_TOTAL_MS,
  strikeAt: [],
  buildUpAt: null,
  payoff: null,
});

/** What the dig scene plays for one result. Pure: the scene only reads it. */
export function planDig(result: RunResult, previousTotal: number): DigPlan {
  if (result.tier === null || result.metres <= 0) return failPlan(previousTotal);
  const tier = result.tier;
  const from = previousTotal;
  const to = result.totalMetres;
  const payoff = TIER_PAYOFF[tier];
  const gaps = strikeGaps(tier);
  const reveal = REVEAL_MS[tier];
  const natural = gaps.reduce((a, b) => a + b, 0);
  // Squeeze the strikes, never the reveal, if the dig would run past the budget.
  const squeeze = Math.min(1, (DIG_MAX_MS - reveal) / natural);
  const durationMs = Math.round(natural * squeeze + reveal);
  let elapsed = 0;
  const strikeMs = gaps.map((gap) => {
    elapsed += gap * squeeze;
    return elapsed;
  });
  const strikeAt = strikeMs.map((ms) => ms / durationMs);
  const shares = strikeShares(to - from, gaps.length);
  const depthAfter: number[] = [];
  shares.reduce((sum, share, i) => {
    depthAfter[i] = sum + share;
    return sum + share;
  }, from);
  const crossings = LAYERS.filter((l) => l.fromMetres > from && l.fromMetres <= to).map((l) => {
    const k = depthAfter.findIndex((d) => d >= l.fromMetres);
    return { layer: l.id, name: l.name, at: strikeAt[k] ?? 1 };
  });
  const lastBefore = strikeMs.at(-2) ?? 0;
  return {
    kind: "dig",
    fromMetres: from,
    toMetres: to,
    blocks: gaps.length,
    crossings,
    breaksTool: to >= CORE_METRES,
    durationMs,
    strikeAt,
    buildUpAt:
      payoff.buildUpMs > 0 ? (lastBefore + (HIT_STOP_MS + SWING_MS) * squeeze) / durationMs : null,
    payoff,
  };
}

/** The depth and strikes landed at `progress` (0 to 1): depth moves only when a strike lands. */
export function digAt(plan: DigPlan, progress: number): { metres: number; blocksBroken: number } {
  const p = Math.min(1, Math.max(0, progress));
  const blocksBroken = plan.strikeAt.filter((at) => at <= p).length;
  const shares = strikeShares(plan.toMetres - plan.fromMetres, plan.blocks);
  const dug = shares.slice(0, blocksBroken).reduce((a, b) => a + b, 0);
  return { metres: plan.fromMetres + dug, blocksBroken };
}

/** True from the start of the build-up beat until the final strike lands. */
export function inBuildUp(plan: DigPlan, progress: number): boolean {
  const last = plan.strikeAt.at(-1);
  return (
    plan.buildUpAt !== null && last !== undefined && progress >= plan.buildUpAt && progress < last
  );
}

/** The discrete moments of a dig: the scene only redraws when one of these changes. */
export interface DigBeat {
  /** Strikes landed so far. */
  strikes: number;
  buildUp: boolean;
  /** The final strike has landed and the reveal plays. True for a fail from the start. */
  landed: boolean;
  /** The reveal has finished. */
  done: boolean;
}

export function beatAt(plan: DigPlan, progress: number): DigBeat {
  const { blocksBroken } = digAt(plan, progress);
  return {
    strikes: blocksBroken,
    buildUp: inBuildUp(plan, progress),
    landed: blocksBroken === plan.blocks,
    done: progress >= 1,
  };
}

export const sameBeat = (a: DigBeat, b: DigBeat): boolean =>
  a.strikes === b.strikes && a.buildUp === b.buildUp && a.landed === b.landed && a.done === b.done;

/** Shake of strike `k` (1-based), in px: from `STRIKE_SHAKE_MIN_PX` up to the tier's peak. */
export function strikeShakePx(plan: DigPlan, k: number): number {
  const peak = plan.payoff?.shakePx ?? STRIKE_SHAKE_MIN_PX;
  const ramp = plan.blocks <= 1 ? 1 : (k - 1) / (plan.blocks - 1);
  return STRIKE_SHAKE_MIN_PX + (peak - STRIKE_SHAKE_MIN_PX) * Math.min(1, Math.max(0, ramp));
}
