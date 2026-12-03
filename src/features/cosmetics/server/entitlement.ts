import { and, eq, isNotNull, isNull } from "drizzle-orm";
import { balanceOf, earnPoints, spendPoints, type Tx } from "~/features/points";
import { inventory, players, pointsLedger, sponsorRevocations } from "~/server/db/schema";
import type { EntitlementHook, OrderRecord } from "~/server/payments/port/types";
import { pickedCosmeticOf, SPONSOR_TIERS, type SponsorTier, sponsorTier } from "../sponsor-tiers";
import { reequipStarter } from "./service";

/** One sponsor Order: who paid, for which tier, under which order id. */
export interface SponsorOrder {
  orderId: string;
  playerId: string;
  tier: SponsorTier["tier"];
  /** The item the buyer picked. Null for orders placed before picks existed. */
  cosmeticId: string | null;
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

/** The item this order grants: the buyer's pick, or the tier's first item for an old order. */
const itemOf = (order: SponsorOrder): string =>
  pickedCosmeticOf(sponsorTier(order.tier), order.cosmeticId);

const ownedRow = (order: SponsorOrder) =>
  and(
    eq(inventory.playerId, order.playerId),
    eq(inventory.cosmeticId, itemOf(order)),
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
      cosmeticId: itemOf(order),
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
  if (revoked.length > 0) await reequipStarter(tx, order.playerId, itemOf(order));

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
    await reequipStarter(tx, order.playerId, itemOf(order));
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
 * The sponsor entitlement effects. Every branch is idempotent per order, so a repeated event
 * changes nothing. `partially_refunded` keeps the item and the points.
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

/**
 * The payment port's hook for sponsor orders. It writes through the transaction the port passes,
 * the same one that changes the order status, so a failed commit leaves no grant. Every branch is
 * idempotent per order. An order for a product that is not a sponsor tier changes nothing.
 */
const portHook =
  (event: SponsorEvent) =>
  async (order: OrderRecord, tx: Tx): Promise<void> => {
    const tier = SPONSOR_TIERS.find((entry) => entry.productKey === order.productKey);
    if (!tier) return;
    await applySponsorEvent(tx, event, {
      orderId: order.id,
      playerId: order.playerId,
      tier: tier.tier,
      cosmeticId: order.cosmeticId,
    });
  };

export const sponsorEntitlementHook: EntitlementHook = {
  grant: portHook("paid"),
  revoke: portHook("refunded"),
  suspend: portHook("dispute_opened"),
  restore: portHook("dispute_won"),
};
