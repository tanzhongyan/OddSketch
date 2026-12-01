import { and, eq, isNotNull, isNull } from "drizzle-orm";
import { balanceOf, earnPoints, spendPoints, type Tx } from "~/features/points";
import { inventory, players, pointsLedger } from "~/server/db/schema";
import { type SponsorTier, sponsorTier } from "../sponsor-tiers";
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

/** Paid: the tier's item with source `sponsor` and the bonus points, once per order. */
async function grant(tx: Tx, order: SponsorOrder): Promise<void> {
  const tier = sponsorTier(order.tier);
  await lockPlayer(tx, order.playerId);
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

/** Full refund or lost dispute: revoke the item and take back the unspent bonus, once. */
async function revoke(tx: Tx, order: SponsorOrder): Promise<void> {
  const tier = sponsorTier(order.tier);
  await lockPlayer(tx, order.playerId);
  const revoked = await tx
    .update(inventory)
    .set({ revokedAt: new Date(), suspendedAt: null })
    .where(and(ownedRow(order), isNull(inventory.revokedAt)))
    .returning({ id: inventory.id });
  if (revoked.length > 0) await reequipStarter(tx, order.playerId, tier.cosmeticId);

  const [taken] = await tx
    .select({ id: pointsLedger.id })
    .from(pointsLedger)
    .where(
      and(
        eq(pointsLedger.playerId, order.playerId),
        eq(pointsLedger.reason, "sponsor_bonus_revoke"),
        eq(pointsLedger.refKey, order.orderId),
      ),
    );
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
  if (taken || !bonus) return;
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
