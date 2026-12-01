import { randomUUID } from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import { db } from "~/server/db";
import { players, pointsLedger } from "~/server/db/schema";
import { balanceOf, earnPoints, LEDGER_REASONS, pointsEarnedOn, spendPoints } from "./ledger";

// Ledger rows cannot be deleted (append-only trigger), so each test uses fresh random player
// ids. Only the player rows are removed afterwards.
const created: string[] = [];

afterEach(async () => {
  if (created.length > 0) {
    await db.delete(players).where(inArray(players.id, created));
  }
  created.length = 0;
});

const newPlayer = async () => {
  const id = randomUUID();
  created.push(id);
  await db.insert(players).values({ id, handle: `ledger-test-${id.slice(0, 8)}` });
  return id;
};

const earn = (playerId: string, amount: number, refKey?: string) =>
  db.transaction((tx) => earnPoints(tx, { playerId, amount, reason: "daily", refKey }));

const spend = (playerId: string, cost: number, refKey?: string) =>
  db.transaction((tx) => spendPoints(tx, { playerId, cost, reason: "shop_purchase", refKey }));

const balance = (playerId: string) => db.transaction((tx) => balanceOf(tx, playerId));

describe("points ledger", () => {
  it("balance is the sum of deltas and 0 for a new player", async () => {
    const playerId = await newPlayer();
    await expect(balance(playerId)).resolves.toBe(0);
    await earn(playerId, 7);
    await earn(playerId, 5);
    await expect(balance(playerId)).resolves.toBe(12);
  });

  it.each([0, -1, 1.5, Number.NaN])("earn rejects amount %s", async (amount) => {
    const playerId = await newPlayer();
    await expect(earn(playerId, amount)).rejects.toThrow();
    await expect(balance(playerId)).resolves.toBe(0);
  });

  it("earn with a refKey twice records one row; the second call returns inserted false", async () => {
    const playerId = await newPlayer();
    const refKey = `match:${randomUUID()}:${playerId}`;
    await expect(earn(playerId, 10, refKey)).resolves.toEqual({ inserted: true });
    await expect(earn(playerId, 10, refKey)).resolves.toEqual({ inserted: false });
    await expect(balance(playerId)).resolves.toBe(10);
  });

  it("earn without a refKey records every call", async () => {
    const playerId = await newPlayer();
    await earn(playerId, 3);
    await earn(playerId, 3);
    await expect(balance(playerId)).resolves.toBe(6);
  });

  it("rejects a reason outside LEDGER_REASONS for earn and spend", async () => {
    const playerId = await newPlayer();
    await expect(
      db.transaction((tx) =>
        earnPoints(tx, { playerId, amount: 1, reason: "free_money" as never }),
      ),
    ).rejects.toThrow();
    await expect(
      db.transaction((tx) => spendPoints(tx, { playerId, cost: 1, reason: "free_money" as never })),
    ).rejects.toThrow();
  });

  it("spend of exactly the whole balance succeeds and leaves 0", async () => {
    const playerId = await newPlayer();
    await earn(playerId, 40);
    await expect(spend(playerId, 40)).resolves.toEqual({ ok: true, balance: 0 });
    await expect(balance(playerId)).resolves.toBe(0);
  });

  it("spend one over the balance inserts nothing and returns ok false with the balance", async () => {
    const playerId = await newPlayer();
    await earn(playerId, 40);
    await expect(spend(playerId, 41)).resolves.toEqual({ ok: false, balance: 40 });
    await expect(balance(playerId)).resolves.toBe(40);
  });

  it.each([0, -1, 1.5])("spend rejects cost %s", async (cost) => {
    const playerId = await newPlayer();
    await earn(playerId, 40);
    await expect(spend(playerId, cost)).rejects.toThrow();
    await expect(balance(playerId)).resolves.toBe(40);
  });

  it("LEDGER_REASONS contains every reason the pillars use", () => {
    expect([...LEDGER_REASONS]).toEqual([
      "daily",
      "daily_streak",
      "ad_approved",
      "ad_place",
      "ad_vote",
      "room_answer",
      "room_win",
      "shop_purchase",
      "powerup_purchase",
      "powerup_refund",
      "sponsor_bonus",
      "sponsor_bonus_revoke",
      "guest_merge",
      "admin_adjust",
    ]);
  });

  it("P1: the balance never goes below 0 for any sequence of earns and spends", async () => {
    const operations = fc.array(
      fc.tuple(fc.constantFrom("earn", "spend"), fc.integer({ min: 1, max: 500 })),
      { maxLength: 30 },
    );
    await fc.assert(
      fc.asyncProperty(operations, async (ops) => {
        const playerId = await newPlayer();
        let expected = 0;
        for (const [kind, amount] of ops) {
          if (kind === "earn") {
            await earn(playerId, amount);
            expected += amount;
          } else {
            const result = await spend(playerId, amount);
            const shouldFail = amount > expected;
            expect(result.ok).toBe(!shouldFail);
            if (!shouldFail) expected -= amount;
          }
          const current = await balance(playerId);
          expect(current).toBeGreaterThanOrEqual(0);
          expect(current).toBe(expected);
        }
      }),
      { numRuns: 20 },
    );
  });

  it("P2: concurrent spends never overdraw", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 0, max: 1000 }),
        fc.array(fc.integer({ min: 1, max: 600 }), { minLength: 2, maxLength: 8 }),
        async (start, costs) => {
          const playerId = await newPlayer();
          if (start > 0) await earn(playerId, start);
          const results = await Promise.all(costs.map((cost) => spend(playerId, cost)));
          const spent = costs.reduce(
            (sum, cost, index) => sum + (results[index]?.ok ? cost : 0),
            0,
          );
          const final = await balance(playerId);
          expect(final).toBeGreaterThanOrEqual(0);
          expect(final).toBe(start - spent);
        },
      ),
      { numRuns: 15 },
    );
  });

  it("P3: earn is idempotent per ref key", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 1, max: 1000 }),
        fc.constantFrom(...LEDGER_REASONS),
        fc.string({ minLength: 1, maxLength: 32 }),
        fc.integer({ min: 1, max: 5 }),
        async (amount, reason, key, calls) => {
          const playerId = await newPlayer();
          const refKey = `${key}:${randomUUID()}`;
          for (let call = 0; call < calls; call++) {
            await db.transaction((tx) => earnPoints(tx, { playerId, amount, reason, refKey }));
          }
          await expect(balance(playerId)).resolves.toBe(amount);
          const rows = await db
            .select({ id: pointsLedger.id })
            .from(pointsLedger)
            .where(eq(pointsLedger.playerId, playerId));
          expect(rows).toHaveLength(1);
        },
      ),
      { numRuns: 20 },
    );
  });
});

describe("pointsEarnedOn", () => {
  const addRow = (
    playerId: string,
    delta: number,
    reason: (typeof LEDGER_REASONS)[number],
    createdAt: string,
  ) => db.insert(pointsLedger).values({ playerId, delta, reason, createdAt: new Date(createdAt) });

  it("is 0 for a player with no rows", async () => {
    const playerId = await newPlayer();
    await expect(
      pointsEarnedOn(db, playerId, ["room_answer", "room_win"], "2026-12-01"),
    ).resolves.toBe(0);
  });

  it("sums only the listed reasons", async () => {
    const playerId = await newPlayer();
    await addRow(playerId, 5, "daily", "2026-12-01T10:00:00.000Z");
    await addRow(playerId, 7, "room_win", "2026-12-01T10:00:00.000Z");
    await expect(
      pointsEarnedOn(db, playerId, ["room_answer", "room_win"], "2026-12-01"),
    ).resolves.toBe(7);
  });

  it("counts rows from 00:00:00.000Z up to but not including the next 00:00Z", async () => {
    const playerId = await newPlayer();
    await addRow(playerId, 1, "room_answer", "2026-12-01T00:00:00.000Z");
    await addRow(playerId, 2, "room_answer", "2026-12-01T23:59:59.999Z");
    await addRow(playerId, 4, "room_answer", "2026-12-02T00:00:00.000Z");
    await expect(pointsEarnedOn(db, playerId, ["room_answer"], "2026-12-01")).resolves.toBe(3);
  });

  it("ignores other players", async () => {
    const playerId = await newPlayer();
    const otherId = await newPlayer();
    await addRow(playerId, 3, "room_win", "2026-12-01T12:00:00.000Z");
    await addRow(otherId, 50, "room_win", "2026-12-01T12:00:00.000Z");
    await expect(pointsEarnedOn(db, playerId, ["room_win"], "2026-12-01")).resolves.toBe(3);
  });

  it("includes negative deltas of a listed reason", async () => {
    const playerId = await newPlayer();
    await addRow(playerId, 10, "room_win", "2026-12-01T08:00:00.000Z");
    await addRow(playerId, -4, "room_win", "2026-12-01T09:00:00.000Z");
    await expect(pointsEarnedOn(db, playerId, ["room_win"], "2026-12-01")).resolves.toBe(6);
  });
});
