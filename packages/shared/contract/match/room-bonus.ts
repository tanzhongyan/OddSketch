import { TIER_ROOM_BONUS, type Tier } from "../prompt-tiers";

/** Points for any accepted answer before its rarity bonus. */
export const ANSWER_POINTS = 100;

/** The rarity bonus of a label's fixed tier. */
export function roomBonus(tier: Tier): number {
  return TIER_ROOM_BONUS[tier];
}
