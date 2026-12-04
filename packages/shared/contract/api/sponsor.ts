import { z } from "zod";
import { cosmeticSchema } from "./cosmetics";

/** The three sponsor prices, named by their price in US dollars. */
export const SPONSOR_TIER_IDS = ["usd-2", "usd-4", "usd-10"] as const;
export const sponsorTierIdSchema = z.enum(SPONSOR_TIER_IDS);
export type SponsorTierId = z.infer<typeof sponsorTierIdSchema>;

/** Each tier's price in US cents. Checkout, the shop and the sponsor page all read it here. */
export const SPONSOR_TIER_PRICE_MINOR: Record<SponsorTierId, number> = {
  "usd-2": 200,
  "usd-4": 400,
  "usd-10": 1000,
};

/** US cents as `USD 2`, or `USD 2.50` when there are cents. Integer maths only. */
export function formatUsdMinor(amountMinor: number): string {
  if (!Number.isSafeInteger(amountMinor) || amountMinor < 0) {
    throw new RangeError(`Not a USD minor amount: ${amountMinor}`);
  }
  const major = Math.trunc(amountMinor / 100).toLocaleString("en-US");
  const cents = amountMinor % 100;
  return cents === 0 ? `USD ${major}` : `USD ${major}.${String(cents).padStart(2, "0")}`;
}

/** The price of a tier id such as `usd-4`, or null for an id outside the contract. */
export function sponsorTierPrice(tier: string): string | null {
  const parsed = sponsorTierIdSchema.safeParse(tier);
  return parsed.success ? formatUsdMinor(SPONSOR_TIER_PRICE_MINOR[parsed.data]) : null;
}

export const sponsorTierViewSchema = z.strictObject({
  tier: sponsorTierIdSchema,
  /** Price in minor units of `currency`. */
  priceMinor: z.number().int().min(1),
  currency: z.string().regex(/^[A-Z]{3}$/),
  /** The items this price offers. The buyer picks one at checkout. */
  items: z.array(z.strictObject({ cosmetic: cosmeticSchema, owned: z.boolean() })),
  bonusPoints: z.number().int().min(0),
});

export const sponsorTiersOutputSchema = z.strictObject({
  tiers: z.array(sponsorTierViewSchema),
  /** False while checkout is closed, for example with no payment provider configured. */
  open: z.boolean(),
});

/** A call without the age tick fails the schema, so no Order is ever created for it. */
export const sponsorCheckoutInputSchema = z.strictObject({
  tier: sponsorTierIdSchema,
  /** The one item the buyer picked from this tier. The server refuses an item outside the tier. */
  cosmeticId: z.string().min(1).max(64),
  ageConfirmed: z.literal(true),
});
export const sponsorCheckoutOutputSchema = z.strictObject({ url: z.url() });

/** `session_id` comes back on the success URL; the status is read from the webhook-confirmed Order, never from the URL. */
export const sponsorCheckoutStatusInputSchema = z.strictObject({
  sessionId: z.string().min(1).max(256),
});
export const sponsorCheckoutStatusOutputSchema = z.strictObject({
  status: z.enum(["pending", "paid", "failed"]),
});

export type SponsorTierView = z.infer<typeof sponsorTierViewSchema>;
export type SponsorTiersOutput = z.infer<typeof sponsorTiersOutputSchema>;
export type SponsorCheckoutInput = z.infer<typeof sponsorCheckoutInputSchema>;
