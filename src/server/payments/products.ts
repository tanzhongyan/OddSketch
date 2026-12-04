import {
  formatUsdMinor,
  SPONSOR_TIER_PRICE_MINOR,
  type SponsorTierId,
} from "@repo/shared/contract";

const sponsorProduct = (tier: SponsorTierId) => ({
  amountMinor: SPONSOR_TIER_PRICE_MINOR[tier],
  currency: "USD" as const,
  name: `OddSketch sponsor: ${formatUsdMinor(SPONSOR_TIER_PRICE_MINOR[tier])}`,
});

/** The server-side Product catalogue. Clients send a product key only, never an amount. */
export const PRODUCTS = {
  sponsor_usd_2: sponsorProduct("usd-2"),
  sponsor_usd_4: sponsorProduct("usd-4"),
  sponsor_usd_10: sponsorProduct("usd-10"),
} as const satisfies Record<string, { amountMinor: number; currency: string; name: string }>;

export type ProductKey = keyof typeof PRODUCTS;
