import { CORE_METRES, LAYERS, type LayerId } from "../layers";
import type { RunResult } from "../run/model";
import {
  BLOCKS_BY_TIER,
  DIG_BLOCK_MS,
  DIG_MAX_MS,
  DIG_SETTLE_MS,
  FAIL_TOTAL_MS,
  REVEAL_MS,
} from "./motion";

export interface DigPlan {
  kind: "dig" | "fail";
  fromMetres: number;
  toMetres: number;
  blocks: number;
  /** Layers entered on the way down, with the progress (0 to 1) of the dig at which each is crossed. */
  crossings: { layer: LayerId; name: string; at: number }[];
  /** True only when the round ends inside the core. */
  breaksTool: boolean;
  durationMs: number;
}

/** What the dig scene plays for one result. Pure: the scene only reads it. */
export function planDig(result: RunResult, previousTotal: number): DigPlan {
  if (result.tier === null || result.metres <= 0) {
    return {
      kind: "fail",
      fromMetres: previousTotal,
      toMetres: previousTotal,
      blocks: 0,
      crossings: [],
      breaksTool: false,
      durationMs: FAIL_TOTAL_MS,
    };
  }
  const from = previousTotal;
  const to = result.totalMetres;
  const crossings = LAYERS.filter((l) => l.fromMetres > from && l.fromMetres <= to).map((l) => ({
    layer: l.id,
    name: l.name,
    at: (l.fromMetres - from) / Math.max(1, to - from),
  }));
  const blocks = BLOCKS_BY_TIER[result.tier];
  const natural = blocks * DIG_BLOCK_MS + DIG_SETTLE_MS + REVEAL_MS[result.tier];
  return {
    kind: "dig",
    fromMetres: from,
    toMetres: to,
    blocks,
    crossings,
    breaksTool: to >= CORE_METRES,
    durationMs: Math.min(DIG_MAX_MS, natural),
  };
}

/** Eased metre counter and blocks broken at `progress` (0 to 1) of a dig. */
export function digAt(plan: DigPlan, progress: number): { metres: number; blocksBroken: number } {
  const p = Math.min(1, Math.max(0, progress));
  return {
    metres: Math.round(plan.fromMetres + (plan.toMetres - plan.fromMetres) * p),
    blocksBroken: Math.floor(p * plan.blocks),
  };
}
