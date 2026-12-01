import type { SponsorTierId } from "@repo/shared/contract";

export interface SponsorTier {
  tier: SponsorTierId;
  productKey: "sponsor_sgd_5" | "sponsor_sgd_15" | "sponsor_sgd_50";
  cosmeticId: string;
  bonusPoints: number;
}

/** Each one-off sponsor payment grants one exclusive cosmetic and bonus points. */
export const SPONSOR_TIERS: readonly SponsorTier[] = [
  { tier: "sgd-5", productKey: "sponsor_sgd_5", cosmeticId: "gold-sticker-pack", bonusPoints: 500 },
  { tier: "sgd-15", productKey: "sponsor_sgd_15", cosmeticId: "goldie", bonusPoints: 1500 },
  { tier: "sgd-50", productKey: "sponsor_sgd_50", cosmeticId: "golden-spoon", bonusPoints: 5000 },
];

export function sponsorTier(tier: SponsorTierId): SponsorTier {
  const found = SPONSOR_TIERS.find((entry) => entry.tier === tier);
  if (!found) throw new Error(`Unknown sponsor tier: ${tier}`);
  return found;
}
