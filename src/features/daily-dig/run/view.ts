import {
  layerById,
  layerOf,
  MAX_TOTAL_METRES,
  type RunResult,
  type RunSummaryRound,
  TIER_METRES,
  TIER_NAMES,
  type Tier,
} from "./model";

export const TIER_SQUARE: Record<Tier, string> = {
  crumb: "🟫",
  pebble: "⬜",
  nugget: "🟨",
  crystal: "🟦",
  relic: "🟧",
  moonstone: "🟪",
};
export const FAIL_SQUARE = "⬛";

export interface ShareRound {
  round: number;
  tier: Tier | null;
  metres: number;
}

/** Tier and metres only. A label never reaches the share text or card (R11.3). */
export function toShareRounds(
  rounds: readonly Pick<RunSummaryRound, "round" | "tier" | "metres">[],
) {
  return rounds.map(({ round, tier, metres }): ShareRound => ({ round, tier, metres }));
}

export function totalOf(rounds: readonly Pick<ShareRound, "metres">[]): number {
  return Math.min(
    MAX_TOTAL_METRES,
    rounds.reduce((sum, r) => sum + r.metres, 0),
  );
}

/** One line: "Daily Dig #14 · 187 m · 🟫🟫⬜🟦🟨🟫⬜". */
export function buildRunShareText(input: {
  dayNumber: number;
  rounds: readonly ShareRound[];
}): string {
  const strip = input.rounds
    .map((r) => (r.tier === null ? FAIL_SQUARE : TIER_SQUARE[r.tier]))
    .join("");
  return `Daily Dig #${input.dayNumber} · ${totalOf(input.rounds)} m · ${strip}`;
}

/** The text a screen reader hears for one finished round. */
export function resultAnnouncement(result: RunResult): string {
  if (result.tier === null) return "Nothing dug up";
  return `${TIER_NAMES[result.tier]}, ${result.metres} metres, total ${result.totalMetres}, ${layerById(result.layer).name}`;
}

export function shaftLabel(totalMetres: number): string {
  return `Dug to ${totalMetres} metres, ${layerOf(totalMetres).name}`;
}

/** Cumulative depth at the end of each round; a failed round stays at the previous depth. */
export function cumulativeDepths(rounds: readonly Pick<ShareRound, "metres">[]): number[] {
  let sum = 0;
  return rounds.map((r) => {
    sum += r.metres;
    return Math.min(sum, MAX_TOTAL_METRES);
  });
}

/** The round with the highest tier, the earliest on a tie; null when every round failed. */
export function bestRound<T extends Pick<ShareRound, "tier" | "metres">>(
  rounds: readonly T[],
): T | null {
  let best: T | null = null;
  for (const r of rounds) {
    if (r.tier !== null && (best === null || r.metres > best.metres)) best = r;
  }
  return best;
}

/** Tier colour token name for the day's best round, brown when nothing was found. */
export function tierToken(tier: Tier | null): string {
  if (tier === null) return "muted-foreground";
  return `tier-${(Object.keys(TIER_METRES) as Tier[]).indexOf(tier) + 1}`;
}

/** "3h 05m 09s" until `target`, never negative. */
export function formatCountdown(targetMs: number, nowMs: number): string {
  const total = Math.max(0, Math.floor((targetMs - nowMs) / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const two = (n: number) => String(n).padStart(2, "0");
  return `${h}h ${two(m)}m ${two(s)}s`;
}

/** Deterministic 0..1 generator from a string seed (mulberry32 over an FNV-1a hash). */
export function seededRandom(seed: string): () => number {
  let h = 2166136261;
  for (const ch of seed) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const FAIL_LINES = [
  "Just dirt this time",
  "The hole stayed empty",
  "Shovel found a rock",
] as const;
