import { randomUUID } from "node:crypto";
import { inArray } from "drizzle-orm";
import { afterEach, describe, expect, it } from "vitest";
import { aal2Session, callerAs, grantStaffForTest } from "~/server/api/test-session";
import { db } from "~/server/db";
import {
  adEntries,
  campaigns,
  dailySubmissions,
  matchResults,
  players,
  productEvents,
  votes,
  webhookEvents,
} from "~/server/db/schema";

const cleanup = {
  players: [] as string[],
  dates: [] as string[],
  campaigns: [] as string[],
  matches: [] as string[],
  slots: [] as string[],
  webhooks: [] as string[],
};

afterEach(async () => {
  if (cleanup.campaigns.length > 0) {
    await db.delete(votes).where(inArray(votes.campaignId, cleanup.campaigns));
    await db.delete(adEntries).where(inArray(adEntries.campaignId, cleanup.campaigns));
    await db.delete(campaigns).where(inArray(campaigns.id, cleanup.campaigns));
    cleanup.campaigns.length = 0;
  }
  if (cleanup.matches.length > 0) {
    await db.delete(matchResults).where(inArray(matchResults.matchId, cleanup.matches));
    cleanup.matches.length = 0;
  }
  if (cleanup.dates.length > 0) {
    await db.delete(dailySubmissions).where(inArray(dailySubmissions.date, cleanup.dates));
    cleanup.dates.length = 0;
  }
  if (cleanup.players.length > 0) {
    await db.delete(productEvents).where(inArray(productEvents.playerId, cleanup.players));
    await db.delete(players).where(inArray(players.id, cleanup.players));
    cleanup.players.length = 0;
  }
  if (cleanup.slots.length > 0) {
    await db.delete(productEvents).where(inArray(productEvents.slot, cleanup.slots));
    cleanup.slots.length = 0;
  }
  if (cleanup.webhooks.length > 0) {
    await db.delete(webhookEvents).where(inArray(webhookEvents.eventId, cleanup.webhooks));
    cleanup.webhooks.length = 0;
  }
});

async function staffCaller() {
  const staffId = randomUUID();
  await grantStaffForTest(staffId);
  return callerAs(aal2Session(staffId));
}

describe("admin analytics and revenue routes", () => {
  it("computes daily diggers, activation rate, share rate, matches, votes, and returns null for empty days", async () => {
    const caller = await staffCaller();
    const emptyDay = "2028-06-01";
    const activeDay = "2028-06-02";
    const activeAt = new Date(`${activeDay}T10:00:00.000Z`);
    cleanup.dates.push(emptyDay, activeDay);

    const p1 = randomUUID();
    const p2 = randomUUID();
    cleanup.players.push(p1, p2);
    await db.insert(players).values([
      { id: p1, handle: "Analytics P1", createdAt: activeAt },
      { id: p2, handle: "Analytics P2", createdAt: activeAt },
    ]);

    // 2 distinct diggers on activeDay (p1 submits 2 rounds, p2 submits 1)
    await db.insert(dailySubmissions).values([
      {
        playerId: p1,
        date: activeDay,
        round: 1,
        label: "pizza",
        confidence: 0.9,
        valid: true,
        tier: 1,
        depth: 4,
        createdAt: activeAt,
      },
      {
        playerId: p1,
        date: activeDay,
        round: 2,
        label: "cat",
        confidence: 0.9,
        valid: true,
        tier: 2,
        depth: 10,
        createdAt: activeAt,
      },
      {
        playerId: p2,
        date: activeDay,
        round: 1,
        label: "pizza",
        confidence: 0.8,
        valid: true,
        tier: 1,
        depth: 4,
        createdAt: activeAt,
      },
    ]);

    // 1 of 2 players activated; 1 share copied -> activationRate = 0.5, shareRate = 0.5
    await db.insert(productEvents).values([
      { name: "activated", playerId: p1, createdAt: activeAt },
      { name: "share_copied", playerId: p1, createdAt: activeAt },
    ]);

    // 1 match finished
    const matchId = `m-${randomUUID()}`;
    cleanup.matches.push(matchId);
    await db.insert(matchResults).values({
      matchId,
      roomCode: "ANLY",
      endedAt: activeAt,
      winnerId: p1,
      standings: [],
    });

    const overview = await caller.admin.analytics.overview({ from: emptyDay, to: activeDay });
    expect(overview).toEqual([
      {
        date: emptyDay,
        dailyDiggers: null,
        firstTimePlayers: null,
        activationRate: null,
        shareRate: null,
        roomMatchesFinished: null,
        requestVotesCast: null,
      },
      {
        date: activeDay,
        dailyDiggers: 2,
        firstTimePlayers: 2,
        activationRate: 0.5,
        shareRate: 0.5,
        roomMatchesFinished: 1,
        requestVotesCast: null,
      },
    ]);

    const labels = await caller.admin.analytics.topLabels({ date: activeDay, round: 1 });
    expect(labels).toEqual([{ label: "pizza", count: 2 }]);
  });

  it("computes ad slot impressions, house cards and house-card rate", async () => {
    const caller = await staffCaller();
    const day = "2028-06-05";
    const at = new Date(`${day}T12:00:00.000Z`);
    const slot = `home-${randomUUID().slice(0, 6)}`;
    cleanup.slots.push(slot);

    await db.insert(productEvents).values([
      { name: "impression", slot, createdAt: at },
      { name: "impression", slot, createdAt: at },
      { name: "impression", slot, createdAt: at },
      { name: "house_card_shown", slot, createdAt: at },
    ]);

    const rows = await caller.admin.analytics.ads({ from: day, to: day });
    expect(rows.find((r) => r.slot === slot)).toEqual({
      date: day,
      slot,
      impressions: 3,
      houseCards: 1,
      houseCardRate: 0.25,
    });
  });

  it("computes monthly revenue by sponsor tier and returns empty array for months with no orders", async () => {
    const caller = await staffCaller();
    const emptyFrom = "2028-07-01";
    const emptyTo = "2028-07-31";
    expect(await caller.admin.analytics.revenue({ from: emptyFrom, to: emptyTo })).toEqual([]);

    const day = "2028-08-15";
    const at = new Date(`${day}T12:00:00.000Z`);
    const ev1 = `evt_${randomUUID()}`;
    const ev2 = `evt_${randomUUID()}`;
    const ev3 = `evt_${randomUUID()}`;
    const evUnpaid = `evt_${randomUUID()}`;
    const evAsync = `evt_${randomUUID()}`;
    cleanup.webhooks.push(ev1, ev2, ev3, evUnpaid, evAsync);

    await db.insert(webhookEvents).values([
      {
        provider: "stripe",
        eventId: ev1,
        type: "checkout.session.completed",
        status: "processed",
        createdAt: at,
        payload: {
          data: {
            object: {
              payment_status: "paid",
              amount_total: 1500,
              currency: "sgd",
              metadata: { tier: "usd-4" },
            },
          },
        },
      },
      {
        provider: "stripe",
        eventId: ev2,
        type: "checkout.session.async_payment_succeeded",
        status: "processed",
        createdAt: at,
        payload: {
          data: {
            object: {
              payment_status: "paid",
              amount_total: 1500,
              currency: "sgd",
              metadata: { tier: "usd-4" },
            },
          },
        },
      },
      {
        provider: "stripe",
        eventId: evUnpaid,
        type: "checkout.session.completed",
        status: "processed",
        createdAt: at,
        payload: {
          data: {
            object: {
              payment_status: "unpaid",
              amount_total: 1500,
              currency: "sgd",
              metadata: { tier: "usd-4" },
            },
          },
        },
      },
      {
        provider: "stripe",
        eventId: evAsync,
        type: "checkout.session.async_payment_succeeded",
        status: "processed",
        createdAt: at,
        payload: {
          data: {
            object: {
              payment_status: "unpaid",
              amount_total: 500,
              currency: "sgd",
              metadata: { tier: "usd-2" },
            },
          },
        },
      },
      {
        provider: "stripe",
        eventId: ev3,
        type: "charge.refunded",
        status: "processed",
        createdAt: at,
        payload: {
          data: {
            object: { amount_refunded: 1500, currency: "sgd", metadata: { tier: "usd-4" } },
          },
        },
      },
    ]);

    const rev = await caller.admin.analytics.revenue({ from: "2028-08-01", to: "2028-08-31" });
    expect(rev.find((r) => r.month === "2028-08" && r.tier === "usd-2")).toBeUndefined();
    expect(rev).toContainEqual({
      month: "2028-08",
      tier: "usd-4",
      currency: "SGD",
      paidCount: 2,
      paidMinor: 3000,
      refundedCount: 1,
      refundedMinor: 1500,
      disputedCount: 0,
      disputedMinor: 0,
      netMinor: 1500,
    });
  });

  it("deduplicates cumulative amount_refunded events on the same Stripe charge", async () => {
    const caller = await staffCaller();
    const day = "2028-09-10";
    const chargeId = `ch_${randomUUID().slice(0, 8)}`;
    const evPaid = `evt_${randomUUID()}`;
    const evRef1 = `evt_${randomUUID()}`;
    const evRef2 = `evt_${randomUUID()}`;
    cleanup.webhooks.push(evPaid, evRef1, evRef2);

    await db.insert(webhookEvents).values([
      {
        provider: "stripe",
        eventId: evPaid,
        type: "checkout.session.completed",
        status: "processed",
        createdAt: new Date(`${day}T10:00:00.000Z`),
        payload: {
          data: {
            object: {
              payment_status: "paid",
              amount_total: 5000,
              currency: "sgd",
              metadata: { tier: "usd-10" },
            },
          },
        },
      },
      {
        provider: "stripe",
        eventId: evRef1,
        type: "charge.refunded",
        status: "processed",
        createdAt: new Date(`${day}T10:05:00.000Z`),
        payload: {
          data: {
            object: {
              id: chargeId,
              refunded: false,
              amount_refunded: 500,
              currency: "sgd",
              metadata: { tier: "usd-10" },
            },
          },
        },
      },
      {
        provider: "stripe",
        eventId: evRef2,
        type: "charge.refunded",
        status: "processed",
        createdAt: new Date(`${day}T10:10:00.000Z`),
        payload: {
          data: {
            object: {
              id: chargeId,
              refunded: true,
              amount_refunded: 1500,
              currency: "sgd",
              metadata: { tier: "usd-10" },
            },
          },
        },
      },
    ]);

    const rev = await caller.admin.analytics.revenue({ from: "2028-09-01", to: "2028-09-30" });
    expect(rev).toContainEqual({
      month: "2028-09",
      tier: "usd-10",
      currency: "SGD",
      paidCount: 1,
      paidMinor: 5000,
      refundedCount: 1,
      refundedMinor: 1500,
      disputedCount: 0,
      disputedMinor: 0,
      netMinor: 3500,
    });
  });
});

describe("admin revenue disputes and ordering", () => {
  it("counts a dispute at its disputed amount and orders tiers within a month", async () => {
    const caller = await staffCaller();
    const day = "2028-10-05";
    const evA = `evt_${randomUUID()}`;
    const evB = `evt_${randomUUID()}`;
    const evD = `evt_${randomUUID()}`;
    cleanup.webhooks.push(evA, evB, evD);
    const paid = (tier: string, amount: number) => ({
      payment_status: "paid",
      amount_total: amount,
      currency: "sgd",
      metadata: { tier },
    });

    await db.insert(webhookEvents).values([
      {
        provider: "stripe",
        eventId: evA,
        type: "checkout.session.completed",
        status: "processed",
        createdAt: new Date(`${day}T10:00:00.000Z`),
        payload: { data: { object: paid("usd-4", 1000) } },
      },
      {
        provider: "stripe",
        eventId: evB,
        type: "checkout.session.completed",
        status: "processed",
        createdAt: new Date(`${day}T11:00:00.000Z`),
        payload: { data: { object: paid("usd-10", 5000) } },
      },
      {
        provider: "stripe",
        eventId: evD,
        type: "charge.dispute.created",
        status: "processed",
        createdAt: new Date(`${day}T12:00:00.000Z`),
        payload: {
          data: {
            object: {
              id: `dp_${randomUUID().slice(0, 8)}`,
              amount: 1000,
              currency: "sgd",
              metadata: { tier: "usd-4" },
            },
          },
        },
      },
    ]);

    const rows = (await caller.admin.analytics.revenue({ from: day, to: day })).filter(
      (r) => r.month === "2028-10",
    );
    expect(rows).toEqual([
      {
        month: "2028-10",
        tier: "usd-10",
        currency: "SGD",
        paidCount: 1,
        paidMinor: 5000,
        refundedCount: 0,
        refundedMinor: 0,
        disputedCount: 0,
        disputedMinor: 0,
        netMinor: 5000,
      },
      {
        month: "2028-10",
        tier: "usd-4",
        currency: "SGD",
        paidCount: 1,
        paidMinor: 1000,
        refundedCount: 0,
        refundedMinor: 0,
        disputedCount: 1,
        disputedMinor: 1000,
        netMinor: 1000,
      },
    ]);
  });
});
