import { sponsorTierIdSchema } from "@repo/shared/contract";
import { and, eq, inArray, isNotNull, isNull } from "drizzle-orm";
import { z } from "zod";
import { balanceOf, earnPoints, spendPoints, type Tx } from "~/features/points";
import { db } from "~/server/db";
import { inventory, orders, players, pointsLedger, sponsorRevocations } from "~/server/db/schema";
import type { EntitlementHook, OrderRecord } from "~/server/payments/port/types";
import type { NormalizedPaymentEvent } from "~/server/payments/types";
import { SPONSOR_TIERS, type SponsorTier, sponsorTier } from "../sponsor-tiers";
import { reequipStarter } from "./service";

/** One sponsor Order: who paid, for which tier, under which order id. */
export interface SponsorOrder {
  orderId: string;
  playerId: string;
  tier: SponsorTier["tier"];
}

/** What a payment event does to a sponsor Order's item and bonus points. */
export type SponsorEvent =
  | "paid"
  | "refunded"
  | "partially_refunded"
  | "dispute_opened"
  | "dispute_won"
  | "dispute_lost";

const lockPlayer = (tx: Tx, playerId: string) =>
  tx.select({ id: players.id }).from(players).where(eq(players.id, playerId)).for("update");

const ownedRow = (order: SponsorOrder) =>
  and(
    eq(inventory.playerId, order.playerId),
    eq(inventory.cosmeticId, sponsorTier(order.tier).cosmeticId),
    eq(inventory.orderId, order.orderId),
  );

/** Paid: the tier's item with source `sponsor` and the bonus points, once per order. A revoked order grants nothing. */
async function grant(tx: Tx, order: SponsorOrder): Promise<void> {
  const tier = sponsorTier(order.tier);
  await lockPlayer(tx, order.playerId);
  const [revoked] = await tx
    .select({ orderId: sponsorRevocations.orderId })
    .from(sponsorRevocations)
    .where(eq(sponsorRevocations.orderId, order.orderId));
  if (revoked) return;
  await tx
    .insert(inventory)
    .values({
      playerId: order.playerId,
      cosmeticId: tier.cosmeticId,
      source: "sponsor",
      orderId: order.orderId,
    })
    .onConflictDoUpdate({
      target: [inventory.playerId, inventory.cosmeticId],
      set: { source: "sponsor", orderId: order.orderId, revokedAt: null, suspendedAt: null },
      setWhere: isNotNull(inventory.revokedAt),
    });
  await earnPoints(tx, {
    playerId: order.playerId,
    amount: tier.bonusPoints,
    reason: "sponsor_bonus",
    refKey: order.orderId,
  });
}

/**
 * Full refund or lost dispute: record the revocation, revoke the item and take back the unspent
 * bonus, once. A revocation recorded before `paid` arrives stops that order from ever granting.
 */
async function revoke(tx: Tx, order: SponsorOrder): Promise<void> {
  const tier = sponsorTier(order.tier);
  await lockPlayer(tx, order.playerId);
  const recorded = await tx
    .insert(sponsorRevocations)
    .values({ orderId: order.orderId, playerId: order.playerId })
    .onConflictDoNothing()
    .returning({ orderId: sponsorRevocations.orderId });
  if (recorded.length === 0) return;

  const revoked = await tx
    .update(inventory)
    .set({ revokedAt: new Date(), suspendedAt: null })
    .where(and(ownedRow(order), isNull(inventory.revokedAt)))
    .returning({ id: inventory.id });
  if (revoked.length > 0) await reequipStarter(tx, order.playerId, tier.cosmeticId);

  const [bonus] = await tx
    .select({ id: pointsLedger.id })
    .from(pointsLedger)
    .where(
      and(
        eq(pointsLedger.playerId, order.playerId),
        eq(pointsLedger.reason, "sponsor_bonus"),
        eq(pointsLedger.refKey, order.orderId),
      ),
    );
  if (!bonus) return;
  const amount = Math.min(tier.bonusPoints, await balanceOf(tx, order.playerId));
  if (amount > 0) {
    await spendPoints(tx, {
      playerId: order.playerId,
      cost: amount,
      reason: "sponsor_bonus_revoke",
      refKey: order.orderId,
    });
  }
}

/** Dispute opened: hide the item and put the starter back; points stay. */
async function suspend(tx: Tx, order: SponsorOrder): Promise<void> {
  const updated = await tx
    .update(inventory)
    .set({ suspendedAt: new Date() })
    .where(and(ownedRow(order), isNull(inventory.revokedAt), isNull(inventory.suspendedAt)))
    .returning({ id: inventory.id });
  if (updated.length > 0) {
    await reequipStarter(tx, order.playerId, sponsorTier(order.tier).cosmeticId);
  }
}

/** Dispute won: the item comes back. */
async function restore(tx: Tx, order: SponsorOrder): Promise<void> {
  await tx
    .update(inventory)
    .set({ suspendedAt: null })
    .where(and(ownedRow(order), isNull(inventory.revokedAt)));
}

/**
 * The sponsor entitlement hook. The payment port calls it inside the webhook transaction.
 * Every branch is idempotent per order, so a repeated event changes nothing.
 */
export async function applySponsorEvent(
  tx: Tx,
  event: SponsorEvent,
  order: SponsorOrder,
): Promise<void> {
  switch (event) {
    case "paid":
      return grant(tx, order);
    case "refunded":
    case "dispute_lost":
      return revoke(tx, order);
    case "dispute_opened":
      return suspend(tx, order);
    case "dispute_won":
      return restore(tx, order);
    case "partially_refunded":
      return;
  }
}

/** The Order status each sponsor event moves to, and the statuses it may move from (payments-provider-port 3.6). */
/** A payment that never completed. It moves the Order only; there is nothing to grant or revoke. */
type UnpaidEvent = "expired" | "failed";

const ORDER_MOVE: Record<SponsorEvent | UnpaidEvent, { to: string; from: string[] }> = {
  // `failed` is a source of `paid` because a card decline can be followed by a retry in the same checkout.
  paid: { to: "paid", from: ["pending", "failed", "disputed"] },
  expired: { to: "expired", from: ["pending"] },
  failed: { to: "failed", from: ["pending"] },
  refunded: { to: "refunded", from: ["paid", "partially_refunded"] },
  partially_refunded: { to: "partially_refunded", from: ["paid"] },
  dispute_opened: { to: "disputed", from: ["paid", "partially_refunded"] },
  dispute_won: { to: "paid", from: ["disputed"] },
  dispute_lost: { to: "refunded", from: ["disputed"] },
};

/** Moves the Order forward only; a stale or repeated event leaves it as it is. */
async function moveOrder(
  tx: Tx,
  orderId: string,
  event: SponsorEvent | UnpaidEvent,
): Promise<void> {
  const move = ORDER_MOVE[event];
  await tx
    .update(orders)
    .set({ status: move.to, updatedAt: new Date() })
    .where(and(eq(orders.id, orderId), inArray(orders.status, move.from)));
}

const sponsorMetadataSchema = z.object({
  orderId: z.uuid(),
  playerId: z.uuid(),
  tier: sponsorTierIdSchema,
  productKey: z.string(),
});

/** Stripe events that end a checkout without payment. They arrive as `unhandled`, so the raw type decides. */
const unpaidEventOf = (event: NormalizedPaymentEvent): UnpaidEvent | null => {
  switch (event.rawType) {
    case "checkout.session.expired":
      return "expired";
    case "payment_intent.payment_failed":
    case "checkout.session.async_payment_failed":
      return "failed";
    default:
      return null;
  }
};

const sponsorEventOf = (event: NormalizedPaymentEvent): SponsorEvent | null => {
  switch (event.type) {
    case "checkout.completed":
      return "paid";
    case "payment.refunded":
      return event.refund === "full" ? "refunded" : "partially_refunded";
    case "payment.disputed":
      if (event.dispute === "won") return "dispute_won";
      if (event.dispute === "lost") return "dispute_lost";
      return "dispute_opened";
    default:
      return null;
  }
};

/**
 * The payment port's entitlement hook. Turns a verified payment event for a sponsor checkout
 * into a sponsor event for its order; any other event changes nothing.
 */
export async function sponsorPaymentHook(tx: Tx, event: NormalizedPaymentEvent): Promise<void> {
  const sponsorEvent = sponsorEventOf(event);
  const unpaid = unpaidEventOf(event);
  const metadata = sponsorMetadataSchema.safeParse(event.metadata);
  if ((sponsorEvent === null && unpaid === null) || !metadata.success) return;
  const { orderId, playerId, tier, productKey } = metadata.data;
  if (sponsorTier(tier).productKey !== productKey) return;
  if (sponsorEvent === null) {
    if (unpaid) await moveOrder(tx, orderId, unpaid);
    return;
  }
  await applySponsorEvent(tx, sponsorEvent, { orderId, playerId, tier });
  await moveOrder(tx, orderId, sponsorEvent);
}

/**
 * The payment port's hook for sponsor orders. The port passes no transaction, so each call opens
 * its own; every branch is idempotent per order. An order for a product that is not a sponsor
 * tier changes nothing.
 * shortcut: not in the status change's transaction; if the status commit fails after a grant,
 * the retry grants again with no effect. Upgrade when the port hands the hook its `tx`.
 */
const portHook =
  (event: SponsorEvent) =>
  async (order: OrderRecord): Promise<void> => {
    const tier = SPONSOR_TIERS.find((entry) => entry.productKey === order.productKey);
    if (!tier) return;
    await db.transaction((tx) =>
      applySponsorEvent(tx, event, {
        orderId: order.id,
        playerId: order.playerId,
        tier: tier.tier,
      }),
    );
  };

export const sponsorEntitlementHook: EntitlementHook = {
  grant: portHook("paid"),
  revoke: portHook("refunded"),
  suspend: portHook("dispute_opened"),
  restore: portHook("dispute_won"),
};
