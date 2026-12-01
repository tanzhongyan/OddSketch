import {
  newProofNonce,
  POWER_UP_DEFS,
  POWERUP_DAILY_USES_MAX,
  POWERUP_HELD_MAX,
  POWERUP_PROOF_TTL_MS,
  type PowerUpContext,
  type PowerUpId,
  type PowerUpsUseOutput,
} from "@repo/shared/contract";
import { TRPCError } from "@trpc/server";
import { and, eq, inArray, isNotNull, isNull, sql } from "drizzle-orm";
import { balanceOf, spendPoints, type Tx } from "~/features/points";
import { appError } from "~/server/api/app-error";
import type { Db } from "~/server/db";
import { isUniqueViolation } from "~/server/db/errors";
import {
  cosmetics,
  dailySubmissions,
  inventory,
  players,
  powerUpLedger,
  powerUps,
  powerUpUses,
} from "~/server/db/schema";
import { issueProof } from "./proof";

type Executor = Tx | Db;
type UseRow = typeof powerUpUses.$inferSelect;

const utcDay = (now: Date) => now.toISOString().slice(0, 10);

const lockPlayer = (tx: Tx, playerId: string) =>
  tx.select({ id: players.id }).from(players).where(eq(players.id, playerId)).for("update");

/** Held_Stock: the sum of the player's power-up ledger deltas for one power-up. */
export async function heldOf(
  db: Executor,
  playerId: string,
  powerUpId: PowerUpId,
): Promise<number> {
  const [row] = await db
    .select({ total: sql<number>`coalesce(sum(${powerUpLedger.delta}), 0)::int` })
    .from(powerUpLedger)
    .where(and(eq(powerUpLedger.playerId, playerId), eq(powerUpLedger.powerUpId, powerUpId)));
  return row?.total ?? 0;
}

/** Daily_Uses: the player's uses on the UTC day that are not voided, free grants included. */
async function dailyUsesOf(db: Executor, playerId: string, day: string): Promise<number> {
  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(powerUpUses)
    .where(
      and(
        eq(powerUpUses.playerId, playerId),
        eq(powerUpUses.useDay, day),
        isNull(powerUpUses.voidedAt),
      ),
    );
  return row?.count ?? 0;
}

/**
 * The unused Free_Grants of the day: one per owned, live cosmetic whose `grants_power_up` is set,
 * less those already spent by a free use that is not voided. Ordered by cosmetic id.
 */
export async function freeGrantsOf(
  db: Executor,
  playerId: string,
  day: string,
): Promise<{ cosmeticId: string; powerUpId: PowerUpId }[]> {
  const owned = await db
    .select({ cosmeticId: cosmetics.id, powerUpId: cosmetics.grantsPowerUp })
    .from(inventory)
    .innerJoin(cosmetics, eq(cosmetics.id, inventory.cosmeticId))
    .where(
      and(
        eq(inventory.playerId, playerId),
        isNull(inventory.revokedAt),
        isNull(inventory.suspendedAt),
        isNotNull(cosmetics.grantsPowerUp),
      ),
    )
    .orderBy(cosmetics.id);
  const spent = await db
    .select({ cosmeticId: powerUpUses.grantCosmeticId })
    .from(powerUpUses)
    .where(
      and(
        eq(powerUpUses.playerId, playerId),
        eq(powerUpUses.useDay, day),
        eq(powerUpUses.paidWith, "free"),
        isNull(powerUpUses.voidedAt),
      ),
    );
  const used = new Set(spent.map((row) => row.cosmeticId));
  return owned
    .filter((row) => !used.has(row.cosmeticId))
    .map((row) => ({ cosmeticId: row.cosmeticId, powerUpId: row.powerUpId as PowerUpId }));
}

async function enabledPowerUp(tx: Executor, powerUpId: PowerUpId) {
  const [row] = await tx.select().from(powerUps).where(eq(powerUps.id, powerUpId));
  if (!row?.enabled) throw appError("power_up_not_allowed", "That power-up is switched off");
  return row;
}

/** The list a player sees: every enabled power-up with its price, held stock and free grants. */
export async function listPowerUps(db: Db, playerId: string, now: Date) {
  const day = utcDay(now);
  const rows = await db
    .select()
    .from(powerUps)
    .where(eq(powerUps.enabled, true))
    .orderBy(powerUps.id);
  const grants = await freeGrantsOf(db, playerId, day);
  const offers = [];
  for (const row of rows) {
    const id = row.id as PowerUpId;
    const def = POWER_UP_DEFS[id];
    offers.push({
      id,
      name: def.name,
      effect: def.effect,
      modes: [...def.modes],
      pricePoints: row.pricePoints,
      held: await heldOf(db, playerId, id),
      freeToday: grants.filter((grant) => grant.powerUpId === id).length,
    });
  }
  return {
    powerUps: offers,
    balance: await balanceOf(db, playerId),
    usesLeftToday: Math.max(0, POWERUP_DAILY_USES_MAX - (await dailyUsesOf(db, playerId, day))),
  };
}

/**
 * Redeems points for one held unit. A repeated key returns the first result and charges once.
 * A key whose points were taken without a held unit to show for it is a CONFLICT.
 */
export async function buyPowerUp(
  db: Db,
  input: { playerId: string; powerUpId: PowerUpId; idempotencyKey: string },
): Promise<{ balance: number; held: number }> {
  try {
    return await buyOnce(db, input);
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new TRPCError({ code: "CONFLICT", message: "That purchase key was already used" });
    }
    throw error;
  }
}

function buyOnce(
  db: Db,
  input: { playerId: string; powerUpId: PowerUpId; idempotencyKey: string },
): Promise<{ balance: number; held: number }> {
  const refKey = `buy:${input.idempotencyKey}`;
  return db.transaction(async (tx) => {
    await lockPlayer(tx, input.playerId);
    const [repeat] = await tx
      .select({ id: powerUpLedger.id })
      .from(powerUpLedger)
      .where(
        and(
          eq(powerUpLedger.playerId, input.playerId),
          eq(powerUpLedger.reason, "buy"),
          eq(powerUpLedger.refKey, refKey),
        ),
      );
    if (!repeat) {
      const row = await enabledPowerUp(tx, input.powerUpId);
      if ((await heldOf(tx, input.playerId, input.powerUpId)) >= POWERUP_HELD_MAX) {
        throw appError("held_limit", "You hold the most of this power-up already");
      }
      if (row.pricePoints > 0) {
        const spent = await spendPoints(tx, {
          playerId: input.playerId,
          cost: row.pricePoints,
          reason: "powerup_purchase",
          refKey,
        });
        if (!spent.ok) throw appError("insufficient_points", "Not enough points");
      }
      await tx.insert(powerUpLedger).values({
        playerId: input.playerId,
        powerUpId: input.powerUpId,
        delta: 1,
        reason: "buy",
        refKey,
      });
    }
    return {
      balance: await balanceOf(tx, input.playerId),
      held: await heldOf(tx, input.playerId, input.powerUpId),
    };
  });
}

async function roundSubmitted(
  tx: Tx,
  playerId: string,
  date: string,
  round: number,
): Promise<boolean> {
  const [row] = await tx
    .select({ id: dailySubmissions.id })
    .from(dailySubmissions)
    .where(
      and(
        eq(dailySubmissions.playerId, playerId),
        eq(dailySubmissions.date, date),
        eq(dailySubmissions.round, round),
      ),
    );
  return row !== undefined;
}

async function proofFor(row: UseRow): Promise<string | null> {
  if (row.mode !== "room" || !row.roomCode || !row.turnId || !row.nonce || !row.issuedAt) {
    return null;
  }
  const iat = row.issuedAt.getTime();
  return issueProof({
    sub: row.playerId,
    room: row.roomCode,
    turn: row.turnId,
    pu: row.powerUpId as PowerUpId,
    iat,
    exp: iat + POWERUP_PROOF_TTL_MS,
    nonce: row.nonce,
  });
}

async function resultOf(tx: Tx, row: UseRow): Promise<PowerUpsUseOutput> {
  return {
    balance: await balanceOf(tx, row.playerId),
    held: await heldOf(tx, row.playerId, row.powerUpId as PowerUpId),
    paidWith: row.paidWith as PowerUpsUseOutput["paidWith"],
    proof: await proofFor(row),
  };
}

/**
 * Uses a power-up in one transaction, paid with a Free_Grant, then a held unit, then points.
 * A room use returns a signed Purchase_Proof. A repeated key returns the first result and pays once.
 */
export async function redeemPowerUpUse(
  db: Db,
  input: {
    playerId: string;
    powerUpId: PowerUpId;
    context: PowerUpContext;
    idempotencyKey: string;
    now: Date;
  },
): Promise<PowerUpsUseOutput> {
  try {
    return await db.transaction(async (tx) => {
      await lockPlayer(tx, input.playerId);
      const [repeat] = await tx
        .select()
        .from(powerUpUses)
        .where(
          and(
            eq(powerUpUses.playerId, input.playerId),
            eq(powerUpUses.idempotencyKey, input.idempotencyKey),
          ),
        );
      if (repeat) return resultOf(tx, repeat);

      const { context, powerUpId } = input;
      const row = await enabledPowerUp(tx, powerUpId);
      if (!POWER_UP_DEFS[powerUpId].modes.includes(context.mode)) {
        throw appError("power_up_not_allowed", "That power-up is not allowed here");
      }
      const day = utcDay(input.now);
      if ((await dailyUsesOf(tx, input.playerId, day)) >= POWERUP_DAILY_USES_MAX) {
        throw appError("power_up_daily_limit", "No power-ups left today");
      }
      if (context.mode === "ranked") {
        if (
          context.date !== day ||
          (await roundSubmitted(tx, input.playerId, context.date, context.round))
        ) {
          throw appError("round_closed", "That round is closed");
        }
      }

      let paidWith: UseRow["paidWith"] = "points";
      let pointsCost = 0;
      let grantCosmeticId: string | null = null;
      const grant = (await freeGrantsOf(tx, input.playerId, day)).find(
        (entry) => entry.powerUpId === powerUpId,
      );
      if (grant) {
        paidWith = "free";
        grantCosmeticId = grant.cosmeticId;
      } else if ((await heldOf(tx, input.playerId, powerUpId)) > 0) {
        paidWith = "held";
        await tx.insert(powerUpLedger).values({
          playerId: input.playerId,
          powerUpId,
          delta: -1,
          reason: "use",
          refKey: `use:${input.idempotencyKey}`,
        });
      } else if (row.pricePoints > 0) {
        const spent = await spendPoints(tx, {
          playerId: input.playerId,
          cost: row.pricePoints,
          reason: "powerup_purchase",
          refKey: `use:${input.idempotencyKey}`,
        });
        if (!spent.ok) throw appError("insufficient_points", "Not enough points");
        pointsCost = row.pricePoints;
      }

      const room = context.mode === "room";
      const [stored] = await tx
        .insert(powerUpUses)
        .values({
          playerId: input.playerId,
          powerUpId,
          mode: context.mode,
          useDay: day,
          date: context.mode === "ranked" ? context.date : null,
          round: context.mode === "ranked" ? context.round : null,
          roomCode: room ? context.roomCode : null,
          turnId: room ? context.turnId : null,
          paidWith,
          pointsCost,
          grantCosmeticId,
          nonce: room ? newProofNonce() : null,
          issuedAt: room ? input.now : null,
          idempotencyKey: input.idempotencyKey,
        })
        .returning();
      if (!stored) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      return resultOf(tx, stored);
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw appError("power_up_limit", "A power-up was used here already");
    }
    throw error;
  }
}

/** Live ranked uses of the player on one Daily date, by round. Voided uses do not count. */
export async function powerUpsByRound(
  db: Executor,
  playerId: string,
  date: string,
): Promise<Map<number, PowerUpId>> {
  const rows = await db
    .select({ round: powerUpUses.round, powerUpId: powerUpUses.powerUpId })
    .from(powerUpUses)
    .where(
      and(
        eq(powerUpUses.playerId, playerId),
        eq(powerUpUses.mode, "ranked"),
        eq(powerUpUses.date, date),
        isNull(powerUpUses.voidedAt),
      ),
    );
  const byRound = new Map<number, PowerUpId>();
  for (const row of rows) {
    if (row.round !== null) byRound.set(row.round, row.powerUpId as PowerUpId);
  }
  return byRound;
}

/** True when any ranked round of that Daily date used a power-up: the "Dug with help" mark. */
export async function assistedOn(db: Executor, playerId: string, date: string): Promise<boolean> {
  return (await powerUpsByRound(db, playerId, date)).size > 0;
}

/** UTC dates on which the player has at least one live (non-voided) ranked power-up use. */
export async function assistedDates(
  db: Executor,
  playerId: string,
  dates: readonly string[],
): Promise<Set<string>> {
  if (dates.length === 0) return new Set();
  const rows = await db
    .selectDistinct({ date: powerUpUses.date })
    .from(powerUpUses)
    .where(
      and(
        eq(powerUpUses.playerId, playerId),
        eq(powerUpUses.mode, "ranked"),
        inArray(powerUpUses.date, [...dates]),
        isNull(powerUpUses.voidedAt),
      ),
    );
  return new Set(rows.map((r) => r.date).filter((d): d is string => d !== null));
}
