import type { SponsorTierId } from "@repo/shared/contract";

export interface SponsorTier {
  tier: SponsorTierId;
  productKey: "sponsor_usd_2" | "sponsor_usd_4" | "sponsor_usd_10";
  /** The items this price offers. A buyer picks exactly one. */
  cosmeticIds: readonly string[];
  bonusPoints: number;
}

/** Each one-off sponsor payment grants the one item the buyer picked and bonus points. */
export const SPONSOR_TIERS: readonly SponsorTier[] = [
  {
    tier: "usd-2",
    productKey: "sponsor_usd_2",
    cosmeticIds: ["gold-sticker-pack", "gold-leaf-crayon", "cobweb-corner", "bat-trail"],
    bonusPoints: 200,
  },
  {
    tier: "usd-4",
    productKey: "sponsor_usd_4",
    cosmeticIds: ["goldie", "sir-coinsworth", "chesty", "count-boo"],
    bonusPoints: 500,
  },
  {
    tier: "usd-10",
    productKey: "sponsor_usd_10",
    cosmeticIds: ["golden-spoon", "reaper-scoop"],
    bonusPoints: 1500,
  },
];

export function sponsorTier(tier: SponsorTierId): SponsorTier {
  const found = SPONSOR_TIERS.find((entry) => entry.tier === tier);
  if (!found) throw new Error(`Unknown sponsor tier: ${tier}`);
  return found;
}

/** The tier's item for a product, or the tier's first item for an order placed before picks existed. */
export function pickedCosmeticOf(tier: SponsorTier, cosmeticId: string | null): string {
  return cosmeticId ?? tier.cosmeticIds[0] ?? "";
}
