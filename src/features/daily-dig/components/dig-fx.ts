import { seededRandom } from "@repo/shared/contract";
import type { DigPlan } from "./dig-plan";

/** How a tool moves on each hit (the R5 table). */
export type MoveStyle = "scoop" | "pick" | "drill" | "hammer" | "truck";

const STYLE_BY_TOOL: Record<string, MoveStyle> = {
  "wobble-spade": "scoop",
  "big-spoon": "scoop",
  "duck-scoop": "scoop",
  "sandcastle-scoop": "scoop",
  "map-trowel": "scoop",
  "golden-spoon": "scoop",
  "suds-scoop": "scoop",
  "pointy-pete": "pick",
  "moon-rock-pick": "pick",
  "candy-corn-pick": "pick",
  "spoke-pick": "pick",
  "reaper-scoop": "pick",
  "twirly-drill": "drill",
  "espresso-auger": "drill",
  "brrrt-hammer": "hammer",
  "chonk-digger": "truck",
};

/** A tool that is not in the table moves as a scoop. */
export function moveStyleOf(toolId: string): MoveStyle {
  return STYLE_BY_TOOL[toolId] ?? "scoop";
}

/** Progress (0 to 1) at which hit `k` (1-based) lands. Matches `digAt`'s blocks broken. */
export function hitAt(plan: DigPlan, k: number): number {
  return k / plan.blocks;
}

/**
 * Metres for each hit. The shares add up to the round's metres; the first hits take the remainder.
 * Empty for a fail.
 */
export function metresPerHit(plan: DigPlan): number[] {
  if (plan.kind === "fail" || plan.blocks === 0) return [];
  const total = plan.toMetres - plan.fromMetres;
  const base = Math.floor(total / plan.blocks);
  const remainder = total % plan.blocks;
  return Array.from({ length: plan.blocks }, (_, i) => base + (i < remainder ? 1 : 0));
}

export interface Crumb {
  /** Offset in px from the dig face, at the end of the fly-out. */
  dx: number;
  dy: number;
  rotateDeg: number;
  sizePx: number;
}

/** 10 to 16 dirt crumbs for one hit. The same seed and hit give the same crumbs. */
export function crumbsFor(seed: string, hit: number): Crumb[] {
  const random = seededRandom(`${seed}:crumbs:${hit}`);
  const count = 10 + Math.floor(random() * 7);
  return Array.from({ length: count }, () => ({
    dx: (random() * 2 - 1) * 90,
    dy: -16 - random() * 64,
    rotateDeg: random() * 360,
    sizePx: 5 + random() * 5,
  }));
}
