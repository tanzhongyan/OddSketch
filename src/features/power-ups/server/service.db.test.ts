import { randomUUID } from "node:crypto";
import {
  createProofKey,
  POWERUP_DAILY_USES_MAX,
  POWERUP_HELD_MAX,
  type PowerUpContext,
  verifyProof,
} from "@repo/shared/contract";
import { and, eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { seedCatalogue } from "~/features/cosmetics/server";
import { balanceOf, earnPoints } from "~/features/points";
import { db } from "~/server/db";
import {
  dailySubmissions,
  inventory,
  players,
  pointsLedger,
  powerUpUses,
} from "~/server/db/schema";
import { env } from "~/shared/config/env";
import { seedPowerUps } from "./seed";
import { buyPowerUp, freeGrantsOf, heldOf, redeemPowerUpUse } from "./service";

const now = new Date();
const today = now.toISOString().slice(0, 10);
const practice: PowerUpContext = { mode: "practice" };
const ranked = (round: number): PowerUpContext => ({ mode: "ranked", date: today, round });
const room = (turnId: string): PowerUpContext => ({ mode: "room", roomCode: "ABCD", turnId });

async function player(points = 0) {
  const id = randomUUID();
  await db.insert(players).values({ id, handle: "Power Tester" });
  if (points > 0) {
    await db.transaction((tx) =>
      earnPoints(tx, { playerId: id, amount: points, reason: "daily", refKey: randomUUID() }),
    );
  }
  return id;
}

const buy = (
  playerId: string,
  powerUpId: "peek" | "hint" | "extra_time" = "hint",
  key = randomUUID(),
) => buyPowerUp(db, { playerId, powerUpId, idempotencyKey: key });

const use = (
  playerId: string,
  context: PowerUpContext,
  powerUpId: "peek" | "hint" | "extra_time" = "hint",
  key = randomUUID(),
) => redeemPowerUpUse(db, { playerId, powerUpId, context, idempotencyKey: key, now });

const appCodeOf = (promise: Promise<unknown>) =>
  promise.then(
    () => null,
    (error: unknown) => (error as { cause?: { appCode?: string } }).cause?.appCode ?? String(error),
  );

beforeAll(async () => {
  await seedCatalogue(db);
  await seedPowerUps(db);
});

describe("buyPowerUp", () => {
  it("debits the price and adds one held unit", async () => {
    const id = await player(250);
    await expect(buy(id)).resolves.toEqual({ balance: 150, held: 1 });
  });

  it("refuses insufficient_points and writes nothing", async () => {
    const id = await player(50);
    expect(await appCodeOf(buy(id))).toBe("insufficient_points");
    expect(await heldOf(db, id, "hint")).toBe(0);
  });

  it("a repeated key charges once", async () => {
    const id = await player(500);
    const key = randomUUID();
    await buy(id, "hint", key);
    await expect(buy(id, "hint", key)).resolves.toEqual({ balance: 400, held: 1 });
  });

  it("a buy and a use that share one key each charge once and both succeed", async () => {
    const id = await player(500);
    const key = randomUUID();
    await expect(use(id, practice, "hint", key)).resolves.toMatchObject({
      paidWith: "points",
      balance: 400,
    });
    await expect(buy(id, "hint", key)).resolves.toEqual({ balance: 300, held: 1 });
    await expect(buy(id, "hint", key)).resolves.toEqual({ balance: 300, held: 1 });
  });

  it("a key already charged with no held unit behind it is CONFLICT, not a server error", async () => {
    const id = await player(500);
    const key = randomUUID();
    await db.insert(pointsLedger).values({
      playerId: id,
      delta: -100,
      reason: "powerup_purchase",
      refKey: `buy:${key}`,
    });
    await expect(buy(id, "hint", key)).rejects.toMatchObject({ code: "CONFLICT" });
  });

  it("refuses held_limit at POWERUP_HELD_MAX held units", async () => {
    const id = await player(100 * (POWERUP_HELD_MAX + 1));
    for (let i = 0; i < POWERUP_HELD_MAX; i++) await buy(id);
    expect(await appCodeOf(buy(id))).toBe("held_limit");
    expect(await balanceOf(db, id)).toBe(100);
  });
});

describe("redeemPowerUpUse", () => {
  it("pays with a free grant, then a held unit, then points", async () => {
    const id = await player(500);
    await db.insert(inventory).values({ playerId: id, cosmeticId: "map-trowel", source: "shop" });
    await buy(id);
    expect((await use(id, practice)).paidWith).toBe("free");
    expect((await use(id, practice)).paidWith).toBe("held");
    const third = await use(id, practice);
    expect(third).toMatchObject({ paidWith: "points", held: 0, balance: 300 });
  });

  it("refuses insufficient_points when nothing pays", async () => {
    const id = await player(10);
    expect(await appCodeOf(use(id, practice))).toBe("insufficient_points");
  });

  it("refuses power_up_not_allowed outside the power-up's modes", async () => {
    const id = await player(500);
    expect(await appCodeOf(use(id, ranked(1), "extra_time"))).toBe("power_up_not_allowed");
  });

  it("allows one use per ranked round", async () => {
    const id = await player(1000);
    await use(id, ranked(2));
    expect(await appCodeOf(use(id, ranked(2)))).toBe("power_up_limit");
  });

  it("allows one use per room turn and signs a proof for it", async () => {
    const id = await player(1000);
    const first = await use(id, room("t-1"), "peek");
    expect(first.proof).not.toBeNull();
    const key = await createProofKey(env.POWERUP_PROOF_SECRET ?? "");
    const checked = await verifyProof(first.proof ?? "", { key, now: now.getTime() + 1000 });
    expect(checked).toMatchObject({
      ok: true,
      claims: { sub: id, room: "ABCD", turn: "t-1", pu: "peek" },
    });
    expect(await appCodeOf(use(id, room("t-1"), "peek"))).toBe("power_up_limit");
  });

  it("refuses round_closed for another date or a submitted day", async () => {
    const id = await player(1000);
    expect(await appCodeOf(use(id, { mode: "ranked", date: "2020-01-01", round: 1 }))).toBe(
      "round_closed",
    );
    await db.insert(dailySubmissions).values({
      playerId: id,
      date: today,
      round: 1,
      label: "cat",
      confidence: 0.9,
      valid: true,
      tier: 1,
      depth: 4,
    });
    expect(await appCodeOf(use(id, ranked(1)))).toBe("round_closed");
    expect((await use(id, ranked(2))).paidWith).toBe("points");
  });

  it("refuses the fourth use of a day, counts a free use and not a voided one", async () => {
    const id = await player(2000);
    await db.insert(inventory).values({ playerId: id, cosmeticId: "map-trowel", source: "shop" });
    expect((await use(id, practice)).paidWith).toBe("free");
    await use(id, practice);
    const voided = randomUUID();
    await use(id, practice, "hint", voided);
    await db
      .update(powerUpUses)
      .set({ voidedAt: new Date() })
      .where(and(eq(powerUpUses.playerId, id), eq(powerUpUses.idempotencyKey, voided)));
    await use(id, practice);
    expect(POWERUP_DAILY_USES_MAX).toBe(3);
    expect(await appCodeOf(use(id, practice))).toBe("power_up_daily_limit");
  });

  it("a repeated key returns the same result and proof and pays once", async () => {
    const id = await player(500);
    const key = randomUUID();
    const first = await use(id, room("t-9"), "hint", key);
    const second = await use(id, room("t-9"), "hint", key);
    expect(second).toEqual(first);
    expect(await balanceOf(db, id)).toBe(400);
  });

  it("free grants lapse with the day and need no ledger row", async () => {
    const id = await player();
    await db.insert(inventory).values({ playerId: id, cosmeticId: "peekaboo-owl", source: "shop" });
    expect(await freeGrantsOf(db, id, today)).toEqual([
      { cosmeticId: "peekaboo-owl", powerUpId: "peek" },
    ]);
    await use(id, practice, "peek");
    expect(await freeGrantsOf(db, id, today)).toEqual([]);
    expect(await freeGrantsOf(db, id, "2099-01-01")).toHaveLength(1);
  });

  it("concurrent buys and uses never take the balance below zero", async () => {
    const id = await player(250);
    const calls = [buy(id), buy(id), use(id, practice), use(id, practice), buy(id, "peek")];
    await Promise.allSettled(calls);
    expect(await balanceOf(db, id)).toBeGreaterThanOrEqual(0);
    expect(await heldOf(db, id, "hint")).toBeGreaterThanOrEqual(0);
  });
});
