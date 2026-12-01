import { randomUUID } from "node:crypto";
import { TRPCError } from "@trpc/server";
import { eq, sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { callerAs } from "~/server/api/test-session";
import type { SessionUser } from "~/server/auth";
import { db } from "~/server/db";
import { inventory, pointsLedger } from "~/server/db/schema";
import { earnPoints } from "./ledger";
import { pointsRouter } from "./router";

const guest = (id: string): SessionUser => ({
  id,
  linked: false,
  provider: null,
  aal: "aal1",
  totpAt: null,
});
const linked = (id: string): SessionUser => ({
  id,
  aal: "aal1",
  totpAt: null,
  linked: true,
  provider: "google",
});

const fund = (playerId: string, amount: number) =>
  db.transaction((tx) => earnPoints(tx, { playerId, amount, reason: "daily" }));

const balanceFromLedger = async (playerId: string) => {
  const [row] = await db
    .select({ total: sql<number>`coalesce(sum(${pointsLedger.delta}), 0)::int` })
    .from(pointsLedger)
    .where(eq(pointsLedger.playerId, playerId));
  return row?.total ?? 0;
};

const ownedItems = (playerId: string) =>
  db.select().from(inventory).where(eq(inventory.playerId, playerId));

describe("points router", () => {
  it("a guest can read their balance", async () => {
    const id = randomUUID();
    await fund(id, 20);
    await expect(callerAs(guest(id)).points.balance()).resolves.toEqual({ balance: 20 });
  });

  it("a guest cannot spend: FORBIDDEN", async () => {
    const id = randomUUID();
    await fund(id, 500);
    await expect(callerAs(guest(id)).points.spend({ item: "pen-neon" })).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
  });

  it("spend charges the catalog price and records ledger and inventory together", async () => {
    const id = randomUUID();
    await fund(id, 300);
    await expect(callerAs(linked(id)).points.spend({ item: "ghost-hat-classic" })).resolves.toEqual(
      { balance: 200 },
    );
    expect(await balanceFromLedger(id)).toBe(200);
    const items = await ownedItems(id);
    expect(items.map((row) => row.item)).toEqual(["ghost-hat-classic"]);
    const spends = await db
      .select({ delta: pointsLedger.delta, reason: pointsLedger.reason })
      .from(pointsLedger)
      .where(eq(pointsLedger.playerId, id));
    expect(spends).toContainEqual({ delta: -100, reason: "shop_purchase" });
  });

  it("an unknown item is BAD_REQUEST and spends nothing", async () => {
    const id = randomUUID();
    await fund(id, 300);
    await expect(
      callerAs(linked(id)).points.spend({ item: "not-in-catalog" }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(await balanceFromLedger(id)).toBe(300);
  });

  it("a client-supplied price is ignored", async () => {
    const id = randomUUID();
    await fund(id, 300);
    const caller = callerAs(linked(id));
    await expect(
      caller.points.spend({ item: "ghost-hat-classic", price: 1 } as { item: string }),
    ).resolves.toEqual({ balance: 200 });
  });

  it("too little balance is BAD_REQUEST 'Not enough points' and writes no inventory row", async () => {
    const id = randomUUID();
    await fund(id, 50);
    const error = await callerAs(linked(id))
      .points.spend({ item: "ghost-hat-classic" })
      .catch((reason: unknown) => reason as TRPCError);
    expect(error).toBeInstanceOf(TRPCError);
    if (!(error instanceof TRPCError)) throw new Error("expected a TRPCError");
    expect(error.code).toBe("BAD_REQUEST");
    expect(error.message).toBe("Not enough points");
    expect(await ownedItems(id)).toEqual([]);
    expect(await balanceFromLedger(id)).toBe(50);
  });

  it("a second buy of the same item is CONFLICT and the balance is unchanged", async () => {
    const id = randomUUID();
    await fund(id, 500);
    const caller = callerAs(linked(id));
    await expect(caller.points.spend({ item: "pen-neon" })).resolves.toEqual({ balance: 350 });
    await expect(caller.points.spend({ item: "pen-neon" })).rejects.toMatchObject({
      code: "CONFLICT",
    });
    expect(await balanceFromLedger(id)).toBe(350);
    expect(await ownedItems(id)).toHaveLength(1);
  });

  it("the points router has exactly balance and spend", () => {
    expect(Object.keys(pointsRouter._def.procedures).sort()).toEqual(["balance", "spend"]);
  });
});
