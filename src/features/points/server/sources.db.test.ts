import { randomUUID } from "node:crypto";
import {
  DAILY_POINTS_CAP,
  ROOM_POINTS_DAILY_MAX,
  VOTE_POINTS_DAILY_MAX,
} from "@repo/shared/contract";
import { eq, sql } from "drizzle-orm";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { db } from "~/server/db";
import { players, pointsLedger } from "~/server/db/schema";
import { balanceOf, earnPoints, spendPoints } from "./ledger";
import { earnPlayPoints, POINT_SOURCES, type PointSource } from "./sources";

const newPlayer = async () => {
  const id = randomUUID();
  await db.insert(players).values({ id, handle: "Cap Tester" });
  return id;
};

const earn = (playerId: string, source: PointSource, amount: number, refKey?: string) =>
  db.transaction((tx) => earnPlayPoints(tx, { playerId, source, amount, refKey }));

const ledgerSum = async (playerId: string) => {
  const [row] = await db
    .select({ total: sql<number>`coalesce(sum(${pointsLedger.delta}), 0)::int` })
    .from(pointsLedger)
    .where(eq(pointsLedger.playerId, playerId));
  return row?.total ?? 0;
};

describe("earnPlayPoints", () => {
  it("registers the seven play sources in their cap groups", () => {
    expect(POINT_SOURCES).toEqual({
      daily: "daily",
      daily_streak: "daily",
      room_answer: "room",
      room_win: "room",
      ad_approved: "request",
      ad_place: "request",
      ad_vote: "vote",
    });
  });

  it("refuses an unregistered source", async () => {
    const id = await newPlayer();
    await expect(earn(id, "shop_purchase" as PointSource, 5)).rejects.toThrow(/point source/);
  });

  it("caps the room group at ROOM_POINTS_DAILY_MAX and credits only the part that fits", async () => {
    const id = await newPlayer();
    expect(await earn(id, "room_answer", ROOM_POINTS_DAILY_MAX - 10)).toEqual({
      credited: ROOM_POINTS_DAILY_MAX - 10,
    });
    expect(await earn(id, "room_win", 25)).toEqual({ credited: 10 });
    expect(await earn(id, "room_answer", 5)).toEqual({ credited: 0 });
    expect(await balanceOf(db, id)).toBe(ROOM_POINTS_DAILY_MAX);
  });

  it("caps the vote group at VOTE_POINTS_DAILY_MAX", async () => {
    const id = await newPlayer();
    for (let vote = 0; vote < VOTE_POINTS_DAILY_MAX; vote++) await earn(id, "ad_vote", 2);
    expect(await balanceOf(db, id)).toBe(VOTE_POINTS_DAILY_MAX);
  });

  it("caps all play points at DAILY_POINTS_CAP across groups", async () => {
    const id = await newPlayer();
    await earn(id, "daily", 700);
    await earn(id, "room_answer", 250);
    expect(await earn(id, "ad_approved", 200)).toEqual({ credited: DAILY_POINTS_CAP - 950 });
    expect(await earn(id, "daily_streak", 50)).toEqual({ credited: 0 });
    expect(await balanceOf(db, id)).toBe(DAILY_POINTS_CAP);
  });

  it("a retry with the same refKey returns the first credit and credits nothing new", async () => {
    const id = await newPlayer();
    expect(await earn(id, "daily", 40, "2026-12-01")).toEqual({ credited: 40 });
    expect(await earn(id, "daily", 40, "2026-12-01")).toEqual({ credited: 40 });
    expect(await balanceOf(db, id)).toBe(40);
  });

  it("sponsor bonus rows count toward no cap", async () => {
    const id = await newPlayer();
    await db.transaction((tx) =>
      earnPoints(tx, { playerId: id, amount: 5000, reason: "sponsor_bonus", refKey: randomUUID() }),
    );
    expect(await earn(id, "daily", 100)).toEqual({ credited: 100 });
  });
});

const sources = Object.keys(POINT_SOURCES) as PointSource[];

describe("earning properties", () => {
  it("the balance equals the sum of ledger rows and stays at or above zero", async () => {
    const step = fc.oneof(
      fc.record({
        kind: fc.constant("earn" as const),
        source: fc.constantFrom(...sources),
        amount: fc.integer({ min: 1, max: 400 }),
      }),
      fc.record({ kind: fc.constant("spend" as const), amount: fc.integer({ min: 1, max: 400 }) }),
    );
    await fc.assert(
      fc.asyncProperty(fc.array(step, { maxLength: 15 }), async (steps) => {
        const id = await newPlayer();
        for (const s of steps) {
          if (s.kind === "earn") await earn(id, s.source, s.amount);
          else
            await db.transaction((tx) =>
              spendPoints(tx, { playerId: id, cost: s.amount, reason: "shop_purchase" }),
            );
        }
        const balance = await balanceOf(db, id);
        expect(balance).toBe(await ledgerSum(id));
        expect(balance).toBeGreaterThanOrEqual(0);
      }),
      { numRuns: 15 },
    );
  });

  it("a day's play points never pass any cap", async () => {
    const credit = fc.record({
      source: fc.constantFrom(...sources),
      amount: fc.integer({ min: 1, max: 600 }),
    });
    await fc.assert(
      fc.asyncProperty(fc.array(credit, { minLength: 1, maxLength: 20 }), async (credits) => {
        const id = await newPlayer();
        const totals: Record<string, number> = {};
        let all = 0;
        for (const c of credits) {
          const { credited } = await earn(id, c.source, c.amount);
          const group = POINT_SOURCES[c.source];
          totals[group] = (totals[group] ?? 0) + credited;
          all += credited;
        }
        expect(all).toBeLessThanOrEqual(DAILY_POINTS_CAP);
        expect(totals.room ?? 0).toBeLessThanOrEqual(ROOM_POINTS_DAILY_MAX);
        expect(totals.vote ?? 0).toBeLessThanOrEqual(VOTE_POINTS_DAILY_MAX);
        expect(await balanceOf(db, id)).toBe(all);
      }),
      { numRuns: 15 },
    );
  });
});
