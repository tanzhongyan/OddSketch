/**
 * Calculates the rarity bonus points for an accepted answer based on its all-time share.
 *
 * Share is in [0, 1] (or null when no data exists).
 * Returns an integer bonus in [0, 200]: null gives 0, otherwise round(200 * (1 - clamp(share, 0, 1))).
 */
export function rarityBonus(share: number | null): number {
  if (share === null || Number.isNaN(share)) {
    return 0;
  }
  const clamped = Math.min(Math.max(share, 0), 1);
  return Math.round(200 * (1 - clamped));
}
