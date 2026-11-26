import { eq, sql } from "drizzle-orm";
import type { db as database } from "~/server/db";
import { players, pointsLedger } from "~/server/db/schema";

export type Db = typeof database;
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

/** Every reason a ledger row may carry. Pillars pass one of these; nothing else is accepted. */
export const LEDGER_REASONS = [
  "daily",
  "daily_streak",
  "ad_pinned",
  "ad_approved",
  "room_answer",
  "room_win",
  "shop_purchase",
] as const;

export type LedgerReason = (typeof LEDGER_REASONS)[number];

const assertReason = (reason: string) => {
  if (!(LEDGER_REASONS as readonly string[]).includes(reason)) {
    throw new Error(`Unknown ledger reason: ${reason}`);
  }
};

const assertPositiveInteger = (name: string, value: number) => {
  if (!Number.isInteger(value) || value <= 0) {
    throw new Error(`${name} must be a positive integer`);
  }
};

/** The player's balance: the sum of their ledger deltas. 0 when there are no rows. */
export async function balanceOf(tx: Tx | Db, playerId: string): Promise<number> {
  const [row] = await tx
    .select({ total: sql<number>`coalesce(sum(${pointsLedger.delta}), 0)::int` })
    .from(pointsLedger)
    .where(eq(pointsLedger.playerId, playerId));
  return row?.total ?? 0;
}

/**
 * Award points. With a `refKey`, a retry for the same player, reason and key records nothing
 * and returns `inserted: false`.
 */
export async function earnPoints(
  tx: Tx,
  a: { playerId: string; amount: number; reason: LedgerReason; refKey?: string },
): Promise<{ inserted: boolean }> {
  assertPositiveInteger("amount", a.amount);
  assertReason(a.reason);
  const rows = await tx
    .insert(pointsLedger)
    .values({
      playerId: a.playerId,
      delta: a.amount,
      reason: a.reason,
      refKey: a.refKey ?? null,
    })
    .onConflictDoNothing()
    .returning({ id: pointsLedger.id });
  return { inserted: rows.length > 0 };
}

/**
 * Spend points. Locks the player's row for the rest of the transaction, so two spends for one
 * player run one after another. Inserts nothing when the balance is below `cost`.
 */
export async function spendPoints(
  tx: Tx,
  a: { playerId: string; cost: number; reason: LedgerReason; refKey?: string },
): Promise<{ ok: true; balance: number } | { ok: false; balance: number }> {
  assertPositiveInteger("cost", a.cost);
  assertReason(a.reason);
  await tx.select({ id: players.id }).from(players).where(eq(players.id, a.playerId)).for("update");
  const balance = await balanceOf(tx, a.playerId);
  if (balance < a.cost) return { ok: false, balance };
  await tx.insert(pointsLedger).values({
    playerId: a.playerId,
    delta: -a.cost,
    reason: a.reason,
    refKey: a.refKey ?? null,
  });
  return { ok: true, balance: balance - a.cost };
}
