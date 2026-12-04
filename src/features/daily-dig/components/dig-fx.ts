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

/**
 * Build-up for hit `k` of `n` (R5): x1.0 on the first hit rising linearly to x1.5 on the last,
 * and the last hit gets a further x1.3. A dig of one hit gets x1.0 x1.3.
 */
export function powerFor(k: number, n: number): number {
  const ramp = n <= 1 ? 0 : (k - 1) / (n - 1);
  return (1 + 0.5 * ramp) * (k === n ? 1.3 : 1);
}

/** Scale that keeps a shake of `peakPx` from uncovering an edge of a view `viewWidth` wide. */
export function coverScaleFor(peakPx: number, viewWidth: number): number {
  return 1 + (2 * peakPx) / viewWidth;
}

export interface Crumb {
  /** Sideways offset in px at the top of the arc. */
  dx: number;
  /** Height of the arc's top, in px above the dig face (negative is up). */
  apexY: number;
  /** Where the crumb lands, in px below the dig face. */
  fallY: number;
  rotateDeg: number;
  sizePx: number;
}

/**
 * Dirt crumbs for one hit: 25 to 35 at power 1, scaled by `power` (R3, R5). The same seed,
 * hit and power give the same crumbs.
 */
export function crumbsFor(seed: string, hit: number, power = 1): Crumb[] {
  const random = seededRandom(`${seed}:crumbs:${hit}`);
  const count = Math.round((25 + Math.floor(random() * 11)) * power);
  return Array.from({ length: count }, () => ({
    dx: (random() * 2 - 1) * 60 * power,
    apexY: -(20 + random() * 30) * power,
    fallY: 20 + random() * 40,
    rotateDeg: random() * 360,
    sizePx: 6 + random() * 8,
  }));
}

export interface Rock {
  dx: number;
  dy: number;
  rotateDeg: number;
  sizePx: number;
}

/** 6 to 10 rocks that blast out when the dig enters layer `crossing`. Same seed, same rocks. */
export function rocksFor(seed: string, crossing: number): Rock[] {
  const random = seededRandom(`${seed}:rocks:${crossing}`);
  const count = 6 + Math.floor(random() * 5);
  return Array.from({ length: count }, () => ({
    dx: (random() * 2 - 1) * 120,
    dy: -(40 + random() * 80),
    rotateDeg: random() * 360,
    sizePx: 6 + random() * 6,
  }));
}
