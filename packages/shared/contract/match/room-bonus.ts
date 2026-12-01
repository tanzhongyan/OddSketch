import type { Tier } from "./room-themes";

/** Points for any accepted answer before its rarity bonus. */
export const ANSWER_POINTS = 100;

/** Rarity bonus in a room by tier: Crumb, Pebble, Nugget, Crystal, Relic, Moonstone. */
export const TIER_ROOM_BONUS: Readonly<Record<Tier, number>> = {
  1: 0,
  2: 40,
  3: 80,
  4: 120,
  5: 160,
  6: 200,
};

/** The rarity bonus of a label's fixed tier. */
export function roomBonus(tier: Tier): number {
  return TIER_ROOM_BONUS[tier];
}
