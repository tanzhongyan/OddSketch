import { createHash } from "node:crypto";
import type { SponsorTierId, SponsorTierView } from "@repo/shared/contract";
import { TRPCError } from "@trpc/server";
import { and, eq, inArray, isNull, or } from "drizzle-orm";
import { appError } from "~/server/api/app-error";
import type { Db } from "~/server/db";
import { cosmetics, inventory, orders } from "~/server/db/schema";
import { getOrderProvider } from "~/server/payments/port/registry";
import { PRODUCTS } from "~/server/payments/products";
import { site } from "~/shared/config/site";
import { SPONSOR_TIERS, sponsorTier } from "../sponsor-tiers";
import { cosmeticOut } from "./service";

const CHECKOUT_BUCKET_MS = 10 * 60 * 1000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The cosmetics a player holds through a sponsor payment that is not revoked. */
async function sponsorItemsOf(db: Db, playerId: string): Promise<Set<string>> {
  const rows = await db
    .select({ cosmeticId: inventory.cosmeticId })
    .from(inventory)
    .where(
      and(
        eq(inventory.playerId, playerId),
        eq(inventory.source, "sponsor"),
        isNull(inventory.revokedAt),
      ),
    );
  return new Set(rows.map((row) => row.cosmeticId));
}

function checkoutOpen(): boolean {
  return getOrderProvider()?.isConfigured() ?? false;
}

/** The three tiers with their price, exclusive item, bonus points and whether the caller owns it. */
export async function sponsorTiersFor(
  db: Db,
  playerId: string | null,
): Promise<{ tiers: SponsorTierView[]; open: boolean }> {
  const items = await db
    .select()
    .from(cosmetics)
    .where(
      inArray(
        cosmetics.id,
        SPONSOR_TIERS.flatMap((tier) => [...tier.cosmeticIds]),
      ),
    );
  const owned = playerId ? await sponsorItemsOf(db, playerId) : new Set<string>();
  const tiers: SponsorTierView[] = [];
  for (const tier of SPONSOR_TIERS) {
    const product = PRODUCTS[tier.productKey];
    const tierItems = tier.cosmeticIds.flatMap((id) => {
      const item = items.find((row) => row.id === id);
      return item ? [{ cosmetic: cosmeticOut(item), owned: owned.has(id) }] : [];
    });
    tiers.push({
      tier: tier.tier,
      priceMinor: product.amountMinor,
      currency: product.currency,
      items: tierItems,
      bonusPoints: tier.bonusPoints,
    });
  }
  return { tiers, open: checkoutOpen() };
}

/** A uuid fixed by player, product, picked item and a 10-minute bucket, so a double click reuses one checkout. */
export function checkoutOrderId(
  playerId: string,
  productKey: string,
  cosmeticId: string,
  now: number,
): string {
  const bucket = Math.floor(now / CHECKOUT_BUCKET_MS);
  const hex = createHash("sha256")
    .update(`${playerId}:${productKey}:${cosmeticId}:${bucket}`)
    .digest("hex");
  const variant = ((Number.parseInt(hex[16] ?? "0", 16) & 0x3) | 0x8).toString(16);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-${variant}${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

/** Starts the hosted checkout for one tier. The webhook later grants the item and bonus. */
export async function startSponsorCheckout(
  db: Db,
  input: { playerId: string; tier: SponsorTierId; cosmeticId: string; now: number },
): Promise<{ url: string }> {
  const tier = sponsorTier(input.tier);
  if (!tier.cosmeticIds.includes(input.cosmeticId)) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "That item is not in this price" });
  }
  if ((await sponsorItemsOf(db, input.playerId)).has(input.cosmeticId)) {
    throw appError("already_owned", "You already have this item");
  }
  const provider = getOrderProvider();
  if (!provider?.isConfigured()) {
    throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Checkout is not available" });
  }
  const product = PRODUCTS[tier.productKey];
  const orderId = checkoutOrderId(input.playerId, tier.productKey, input.cosmeticId, input.now);
  // The Order exists before the provider is called, so a webhook for it always finds a row.
  await db
    .insert(orders)
    .values({
      id: orderId,
      provider: provider.name,
      providerRef: null,
      playerId: input.playerId,
      productKey: tier.productKey,
      cosmeticId: input.cosmeticId,
      amountMinor: product.amountMinor,
      currency: product.currency,
    })
    .onConflictDoNothing({ target: orders.id });
  const result = await provider.createCheckout({
    orderId,
    productName: product.name,
    amountMinor: product.amountMinor,
    currency: product.currency,
    returnUrl: `${site.url}/sponsor?checkout=done&session_id=${orderId}`,
    cancelUrl: `${site.url}/sponsor?checkout=cancelled`,
    idempotencyKey: orderId,
    metadata: {
      orderId,
      playerId: input.playerId,
      tier: tier.tier,
      productKey: tier.productKey,
      cosmeticId: input.cosmeticId,
    },
  });
  await db
    .update(orders)
    .set({ providerRef: result.providerRef, updatedAt: new Date() })
    .where(and(eq(orders.id, orderId), eq(orders.status, "pending")));
  return { url: result.checkoutUrl };
}

/**
 * What the buyer sees for a checkout session. Reads the Order the webhook confirmed, never the
 * return URL. An unknown session, or one that belongs to another player, reads as pending.
 */
export async function sponsorCheckoutStatus(
  db: Db,
  playerId: string,
  sessionId: string,
): Promise<{ status: "pending" | "paid" | "failed" }> {
  // The return URL carries the order id; a providerRef is accepted too for links made before the change.
  const byId = UUID.test(sessionId) ? eq(orders.id, sessionId) : undefined;
  const match = byId
    ? or(byId, eq(orders.providerRef, sessionId))
    : eq(orders.providerRef, sessionId);
  const [order] = await db
    .select({ status: orders.status })
    .from(orders)
    .where(and(match, eq(orders.playerId, playerId)));
  if (!order || order.status === "pending") return { status: "pending" };
  return { status: order.status === "failed" || order.status === "expired" ? "failed" : "paid" };
}
