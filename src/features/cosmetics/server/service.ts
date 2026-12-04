import {
  type AdminRole,
  COSMETIC_KINDS,
  type Cosmetic,
  type CosmeticKind,
  type Equipped,
  type InventoryItem,
} from "@repo/shared/contract";
import { TRPCError } from "@trpc/server";
import { and, eq, inArray, isNull, or, sql } from "drizzle-orm";
import { balanceOf, spendPoints, type Tx } from "~/features/points";
import { appError } from "~/server/api/app-error";
import { recordAudit } from "~/server/auth/audit";
import type { Db } from "~/server/db";
import { cosmetics, inventory, playerEquipped, players, pointsLedger } from "~/server/db/schema";
import { STARTER_SET, saleState, validateCatalogueWrite } from "../rules";

type CosmeticRow = typeof cosmetics.$inferSelect;
type InventoryRow = typeof inventory.$inferSelect;

/** The contract view of a catalogue row. */
export function cosmeticOut(row: CosmeticRow): Cosmetic {
  return {
    id: row.id,
    kind: row.kind as CosmeticKind,
    name: row.name,
    description: row.description,
    image: row.image,
    rarity: row.rarity as Cosmetic["rarity"],
    obtain: row.obtain as Cosmetic["obtain"],
    pricePoints: row.pricePoints,
    sponsorTier: row.sponsorTier,
    stock: row.stock,
    endsAt: row.endsAt,
    grantsPowerUp: row.grantsPowerUp as Cosmetic["grantsPowerUp"],
  };
}

const inventoryOut = (row: InventoryRow, equipped: Equipped): InventoryItem => ({
  cosmeticId: row.cosmeticId,
  source: row.source as InventoryItem["source"],
  equipped: Object.values(equipped).includes(row.cosmeticId),
  revoked: row.revokedAt !== null,
  suspended: row.suspendedAt !== null,
});

/** The equipped item of each kind; a kind with no row shows its starter. */
export async function equippedOf(db: Tx | Db, playerId: string): Promise<Equipped> {
  const rows = await db.select().from(playerEquipped).where(eq(playerEquipped.playerId, playerId));
  const equipped: Equipped = { ...STARTER_SET };
  for (const row of rows) {
    if ((COSMETIC_KINDS as readonly string[]).includes(row.kind)) {
      equipped[row.kind as CosmeticKind] = row.cosmeticId;
    }
  }
  return equipped;
}

/** The catalogue a player sees (live items plus retired ones they own), their items and balance. */
export async function listFor(db: Db, playerId: string) {
  const items = async () => {
    const owned = await db.select().from(inventory).where(eq(inventory.playerId, playerId));
    const ownedIds = owned.map((row) => row.cosmeticId);
    const catalogue = await db
      .select()
      .from(cosmetics)
      .where(
        ownedIds.length > 0
          ? or(isNull(cosmetics.retiredAt), inArray(cosmetics.id, ownedIds))
          : isNull(cosmetics.retiredAt),
      )
      .orderBy(cosmetics.kind, sql`coalesce(${cosmetics.pricePoints}, 0)`, cosmetics.id);
    return { owned, catalogue };
  };
  const [{ owned, catalogue }, equipped, balance] = await Promise.all([
    items(),
    equippedOf(db, playerId),
    balanceOf(db, playerId),
  ]);
  return {
    catalogue: catalogue.map(cosmeticOut),
    inventory: owned.map((row) => inventoryOut(row, equipped)),
    balance,
  };
}

/**
 * Redeems points for a cosmetic in one transaction: the player row and the cosmetic row are
 * locked, so repeats and concurrent buys of one limited item never oversell or overdraw.
 */
export async function buyCosmetic(
  db: Db,
  input: { playerId: string; cosmeticId: string; idempotencyKey: string; today: string },
): Promise<{ balance: number; item: InventoryItem }> {
  const refKey = `${input.idempotencyKey}:${input.cosmeticId}`;
  return db.transaction(async (tx) => {
    await tx
      .select({ id: players.id })
      .from(players)
      .where(eq(players.id, input.playerId))
      .for("update");

    const owned = async () => {
      const [row] = await tx
        .select()
        .from(inventory)
        .where(
          and(eq(inventory.playerId, input.playerId), eq(inventory.cosmeticId, input.cosmeticId)),
        );
      return row;
    };

    const [repeat] = await tx
      .select({ id: pointsLedger.id })
      .from(pointsLedger)
      .where(
        and(
          eq(pointsLedger.playerId, input.playerId),
          eq(pointsLedger.reason, "shop_purchase"),
          eq(pointsLedger.refKey, refKey),
        ),
      );
    if (repeat) {
      const row = await owned();
      if (!row) {
        throw new TRPCError({ code: "CONFLICT", message: "That purchase key was already used" });
      }
      return {
        balance: await balanceOf(tx, input.playerId),
        item: inventoryOut(row, await equippedOf(tx, input.playerId)),
      };
    }

    const [item] = await tx
      .select()
      .from(cosmetics)
      .where(eq(cosmetics.id, input.cosmeticId))
      .for("update");
    if (!item) throw new TRPCError({ code: "NOT_FOUND", message: "No such item" });
    const state = saleState(item, input.today);
    if (state === "sold_out") throw appError("sold_out", "Sold out");
    if (state !== "on_sale") throw appError("not_for_sale", "Not for sale");
    if (await owned()) throw appError("already_owned", "You already own this");

    const spent = await spendPoints(tx, {
      playerId: input.playerId,
      cost: item.pricePoints ?? 0,
      reason: "shop_purchase",
      refKey,
    });
    if (!spent.ok) throw appError("insufficient_points", "Not enough points");

    if (item.stock !== null) {
      await tx
        .update(cosmetics)
        .set({ stock: item.stock - 1 })
        .where(eq(cosmetics.id, item.id));
    }
    const [row] = await tx
      .insert(inventory)
      .values({ playerId: input.playerId, cosmeticId: item.id, source: "shop" })
      .returning();
    if (!row) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
    return {
      balance: spent.balance,
      item: inventoryOut(row, await equippedOf(tx, input.playerId)),
    };
  });
}

/** Equips an owned item that is neither revoked nor suspended in its kind's slot. */
export async function equipCosmetic(
  db: Db,
  playerId: string,
  cosmeticId: string,
): Promise<Equipped> {
  const [row] = await db
    .select({ kind: cosmetics.kind })
    .from(inventory)
    .innerJoin(cosmetics, eq(cosmetics.id, inventory.cosmeticId))
    .where(
      and(
        eq(inventory.playerId, playerId),
        eq(inventory.cosmeticId, cosmeticId),
        isNull(inventory.revokedAt),
        isNull(inventory.suspendedAt),
      ),
    );
  if (!row) throw new TRPCError({ code: "BAD_REQUEST", message: "You do not have that item" });
  await db
    .insert(playerEquipped)
    .values({ playerId, kind: row.kind, cosmeticId })
    .onConflictDoUpdate({
      target: [playerEquipped.playerId, playerEquipped.kind],
      set: { cosmeticId },
    });
  return equippedOf(db, playerId);
}

/** Puts the starter back in the slot of an item that was just revoked or suspended. */
export async function reequipStarter(tx: Tx, playerId: string, cosmeticId: string): Promise<void> {
  const [item] = await tx
    .select({ kind: cosmetics.kind })
    .from(cosmetics)
    .where(eq(cosmetics.id, cosmeticId));
  if (!item) return;
  await tx
    .update(playerEquipped)
    .set({ cosmeticId: STARTER_SET[item.kind as CosmeticKind] })
    .where(
      and(
        eq(playerEquipped.playerId, playerId),
        eq(playerEquipped.kind, item.kind),
        eq(playerEquipped.cosmeticId, cosmeticId),
      ),
    );
}

/** Who makes a staff write, for its audit row. */
export interface StaffActor {
  id: string;
  role: AdminRole;
  requestId: string;
}

const refuse = (issues: string[]) =>
  new TRPCError({ code: "BAD_REQUEST", message: issues.join("; ") });

async function ownerCount(tx: Tx, cosmeticId: string): Promise<number> {
  const [row] = await tx
    .select({ count: sql<number>`count(*)::int` })
    .from(inventory)
    .where(eq(inventory.cosmeticId, cosmeticId));
  return row?.count ?? 0;
}

const changedFields = (before: Cosmetic | null, after: Cosmetic) => {
  const keys = (Object.keys(after) as (keyof Cosmetic)[]).filter(
    (key) => before === null || before[key] !== after[key],
  );
  return {
    before: before ? Object.fromEntries(keys.map((key) => [key, before[key]])) : null,
    after: Object.fromEntries(keys.map((key) => [key, after[key]])),
  };
};

/** Creates or edits a catalogue item under the catalogue rules, with its audit row. */
export async function upsertCosmetic(db: Db, actor: StaffActor, item: Cosmetic): Promise<Cosmetic> {
  return db.transaction(async (tx) => {
    const [row] = await tx.select().from(cosmetics).where(eq(cosmetics.id, item.id)).for("update");
    const before = row ? cosmeticOut(row) : null;
    const result = validateCatalogueWrite(before, item, before ? await ownerCount(tx, item.id) : 0);
    if (!result.ok) throw refuse(result.issues);
    const values = { ...item };
    const [stored] = before
      ? await tx.update(cosmetics).set(values).where(eq(cosmetics.id, item.id)).returning()
      : await tx.insert(cosmetics).values(values).returning();
    if (!stored) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
    await recordAudit(tx, {
      actorId: actor.id,
      actorRole: actor.role,
      action: before ? "item.update" : "item.create",
      targetType: "cosmetic",
      targetId: item.id,
      detail: changedFields(before, item),
      result: "ok",
      requestId: actor.requestId,
    });
    return cosmeticOut(stored);
  });
}

/** Stops selling an item and hides it from players who do not own it. Owners keep it. */
export async function retireCosmetic(
  db: Db,
  actor: StaffActor,
  input: { cosmeticId: string; reason: string },
): Promise<void> {
  await db.transaction(async (tx) => {
    const retired = await tx
      .update(cosmetics)
      .set({ retiredAt: new Date() })
      .where(and(eq(cosmetics.id, input.cosmeticId), isNull(cosmetics.retiredAt)))
      .returning({ id: cosmetics.id });
    if (retired.length === 0) {
      throw new TRPCError({ code: "BAD_REQUEST", message: "No live item has that id" });
    }
    await recordAudit(tx, {
      actorId: actor.id,
      actorRole: actor.role,
      action: "item.retire",
      targetType: "cosmetic",
      targetId: input.cosmeticId,
      detail: { reason: input.reason },
      result: "ok",
      requestId: actor.requestId,
    });
  });
}

/** Gives a player an `event` item, with its audit row. A second grant changes nothing. */
export async function grantEventItem(
  db: Db,
  actor: StaffActor,
  input: { playerId: string; cosmeticId: string; reason: string },
): Promise<void> {
  await db.transaction(async (tx) => {
    const [item] = await tx
      .select({ obtain: cosmetics.obtain })
      .from(cosmetics)
      .where(eq(cosmetics.id, input.cosmeticId));
    if (item?.obtain !== "event") {
      throw new TRPCError({ code: "BAD_REQUEST", message: "Only event items are granted" });
    }
    const [player] = await tx
      .select({ id: players.id })
      .from(players)
      .where(eq(players.id, input.playerId));
    if (!player) throw new TRPCError({ code: "BAD_REQUEST", message: "No player has that id" });
    const granted = await tx
      .insert(inventory)
      .values({ playerId: input.playerId, cosmeticId: input.cosmeticId, source: "event" })
      .onConflictDoNothing()
      .returning({ id: inventory.id });
    if (granted.length === 0) return;
    await recordAudit(tx, {
      actorId: actor.id,
      actorRole: actor.role,
      action: "item.grant",
      targetType: "user",
      targetId: input.playerId,
      detail: { cosmeticId: input.cosmeticId, reason: input.reason },
      result: "ok",
      requestId: actor.requestId,
    });
  });
}

/** Places that win the Request's prize item. */
const PRIZE_PLACES = 3;

/**
 * Gives each of a closed Request's top 3 their place's prize item, with source `campaign` and no
 * ledger charge. `winners` is in place order. An item a winner owns already stays as it is.
 */
export async function grantRequestPrizes(
  tx: Tx,
  requestId: string,
  winners: readonly { playerId: string; cosmeticId: string }[],
): Promise<{ granted: number }> {
  const top = winners.slice(0, PRIZE_PLACES);
  if (top.length === 0) return { granted: 0 };
  const ids = [...new Set(top.map((winner) => winner.cosmeticId))];
  const items = await tx
    .select({ id: cosmetics.id, obtain: cosmetics.obtain })
    .from(cosmetics)
    .where(inArray(cosmetics.id, ids));
  for (const id of ids) {
    if (items.find((item) => item.id === id)?.obtain !== "request") {
      throw new Error(`Request ${requestId} names ${id}, which is not a Request prize item`);
    }
  }
  const rows = await tx
    .insert(inventory)
    .values(top.map((winner) => ({ ...winner, source: "campaign" })))
    .onConflictDoNothing()
    .returning({ id: inventory.id });
  return { granted: rows.length };
}
