import {
  EXTRA_TIME_MS,
  type PowerUpId,
  type PowerUpOffer,
  TIER_METRES,
  TIER_NAMES,
  type Tier,
} from "@repo/shared/contract";

/** Default Daily round duration in milliseconds. */
export const DAILY_ROUND_MS = 30_000;

export interface HintRow {
  label: string;
  tier: Tier;
  tierName: string;
  metres: number;
  used: boolean;
}

export type PowerUpCost =
  | { kind: "points"; price: number }
  | { kind: "free" }
  | { kind: "held"; held: number };

/**
 * The highest-tier class that is not a tombstone. Ties go to the earlier class in the theme.
 * @public
 */
export function peekClassOf(
  classes: readonly { label: string; tier: Tier }[],
  tombstones?: ReadonlySet<string>,
): string | null {
  let best: { label: string; tier: Tier } | null = null;
  for (const entry of classes) {
    if (tombstones?.has(entry.label)) continue;
    if (!best || entry.tier > best.tier) {
      best = entry;
    }
  }
  return best?.label ?? null;
}

/**
 * Every class with its tier name and metres, deepest first, tombstones marked as used.
 * @public
 */
export function hintRows(
  classes: readonly { label: string; tier: Tier }[],
  tombstones?: ReadonlySet<string>,
): HintRow[] {
  return classes
    .map((entry) => ({
      label: entry.label,
      tier: entry.tier,
      tierName: TIER_NAMES[entry.tier],
      metres: TIER_METRES[entry.tier],
      used: tombstones?.has(entry.label) ?? false,
    }))
    .sort((a, b) => b.tier - a.tier);
}

/**
 * Round duration after applying a power-up: `ROUND_MS + EXTRA_TIME_MS` for `extra_time`,
 * otherwise `ROUND_MS`.
 * @public
 */
export function roundMsAfter(id: PowerUpId, baseRoundMs = DAILY_ROUND_MS): number {
  return id === "extra_time" ? baseRoundMs + EXTRA_TIME_MS : baseRoundMs;
}

/**
 * Maps an offer to the payment source the server will consume first: free, then held, then points.
 * @public
 */
export function costOf(
  offer: Pick<PowerUpOffer, "freeToday" | "held" | "pricePoints">,
): PowerUpCost {
  if (offer.freeToday > 0) return { kind: "free" };
  if (offer.held > 0) return { kind: "held", held: offer.held };
  return { kind: "points", price: offer.pricePoints };
}
