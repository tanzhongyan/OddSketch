import { z } from "zod";
import { cosmeticSchema } from "./cosmetics";

/** The three sponsor prices, named by their price in US dollars. */
export const SPONSOR_TIER_IDS = ["usd-2", "usd-4", "usd-10"] as const;
export const sponsorTierIdSchema = z.enum(SPONSOR_TIER_IDS);
export type SponsorTierId = z.infer<typeof sponsorTierIdSchema>;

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
