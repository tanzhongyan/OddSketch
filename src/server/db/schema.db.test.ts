import { randomUUID } from "node:crypto";
import { eq, inArray, sql } from "drizzle-orm";
import { afterEach, describe, expect, it } from "vitest";
import { db } from "~/server/db";
import {
  adEntries,
  adReports,
  campaigns,
  cosmetics,
  dailyPrompts,
  dailySubmissions,
  inventory,
  matchResults,
  players,
  pointsLedger,
  powerUpLedger,
  powerUpUses,
  rooms,
  votes,
} from "./schema";

const created = {
  players: [] as string[],
  campaigns: [] as string[],
  dailyPrompts: [] as string[],
  rooms: [] as string[],
  matches: [] as string[],
};

afterEach(async () => {
  // Order matters: children before the rows they reference. Ledger rows are never deleted
  // because a later migration makes points_ledger append-only.
  const campaignIds = created.campaigns;
  if (campaignIds.length > 0) {
    await db.delete(votes).where(inArray(votes.campaignId, campaignIds));
    await db.delete(adEntries).where(inArray(adEntries.campaignId, campaignIds));
    await db.delete(campaigns).where(inArray(campaigns.id, campaignIds));
  }
  if (created.players.length > 0) {
    await db.delete(adReports).where(inArray(adReports.reporterId, created.players));
    await db.delete(dailySubmissions).where(inArray(dailySubmissions.playerId, created.players));
    await db.delete(inventory).where(inArray(inventory.playerId, created.players));
    await db.delete(rooms).where(inArray(rooms.hostId, created.players));
    await db.delete(matchResults).where(inArray(matchResults.winnerId, created.players));
  }
  if (created.rooms.length > 0) {
    await db.delete(rooms).where(inArray(rooms.code, created.rooms));
  }
  if (created.matches.length > 0) {
    await db.delete(matchResults).where(inArray(matchResults.matchId, created.matches));
  }
  if (created.dailyPrompts.length > 0) {
    await db.delete(dailyPrompts).where(inArray(dailyPrompts.date, created.dailyPrompts));
  }
  if (created.players.length > 0) {
    await db.delete(players).where(inArray(players.id, created.players));
  }
  created.players = [];
  created.campaigns = [];
  created.dailyPrompts = [];
  created.rooms = [];
  created.matches = [];
});

/** Postgres error codes: 23502 not null, 23503 foreign key, 23505 unique, 23514 check. */
const expectPgError = (promise: Promise<unknown>, code: string) =>
  expect(promise).rejects.toMatchObject({ cause: { code } });

const newPlayer = async () => {
  const id = randomUUID();
  created.players.push(id);
  await db.insert(players).values({ id, handle: `schema-test-${id.slice(0, 8)}` });
  return id;
};

const newCampaign = async (overrides: Partial<typeof campaigns.$inferInsert> = {}) => {
  const [row] = await db
    .insert(campaigns)
    .values({
      description: "Draw a test cup",
      requesterName: "Test Requester",
      link: "https://example.com",
      startsAt: new Date("2026-01-01T00:00:00Z"),
      endsAt: new Date("2026-01-10T00:00:00Z"),
      votingEndsAt: new Date("2026-01-12T00:00:00Z"),
      slots: 3,
      ...overrides,
    })
    .returning();
  if (!row) throw new Error("campaign insert returned no row");
  created.campaigns.push(row.id);
  return row;
};

const newAd = async (campaignId: string, playerId: string) => {
  const [row] = await db
    .insert(adEntries)
    .values({ campaignId, playerId, strokes: [] })
    .returning();
  if (!row) throw new Error("ad insert returned no row");
  return row;
};

const testCosmetic = {
  id: "test-crayon",
  kind: "pen",
  name: "Test Crayon",
  description: "A crayon for tests",
  image: "/cosmetics/test-crayon.svg",
  rarity: "common",
  obtain: "points",
  pricePoints: 300,
};

describe("core schema", () => {
  it("campaigns.id and ad_entries.id are uuid with a default", async () => {
    const result = await db.execute<{
      table_name: string;
      data_type: string;
      column_default: string | null;
    }>(sql`
      select table_name, data_type, column_default
      from information_schema.columns
      where table_schema = 'public' and column_name = 'id'
        and table_name in ('campaigns', 'ad_entries')
    `);
    expect(result).toHaveLength(2);
    for (const row of result) {
      expect(row.data_type).toBe("uuid");
      expect(row.column_default).not.toBeNull();
    }
  });

  it("daily_submissions stores one row per player and date", async () => {
    const playerId = await newPlayer();
    const row = {
      playerId,
      date: "2026-02-01",
      confidence: 0.9,
      valid: true,
      depth: 120,
      stratum: "shallow",
    };
    await db.insert(dailySubmissions).values(row);
    await expectPgError(db.insert(dailySubmissions).values(row), "23505");
  });

  it("daily_submissions.stratum is not null", async () => {
    const playerId = await newPlayer();
    await expectPgError(
      db.insert(dailySubmissions).values({
        playerId,
        date: "2026-02-02",
        confidence: 0.5,
        valid: false,
        depth: 10,
        stratum: null as unknown as string,
      }),
      "23502",
    );
  });

  it("daily_submissions has partial indexes on (date, label) and (label) where valid", async () => {
    const indexes = await db.execute<{ indexdef: string }>(sql`
      select indexdef from pg_indexes
      where schemaname = 'public' and tablename = 'daily_submissions'
        and indexname in ('daily_submissions_date_label_valid_idx', 'daily_submissions_label_valid_idx')
    `);
    expect(indexes).toHaveLength(2);
    for (const row of indexes) {
      expect(row.indexdef).toMatch(/WHERE \(?valid/);
    }
  });

  it("rooms.code is unique and matches four capital letters", async () => {
    const hostId = await newPlayer();
    const code = "ZQXV";
    created.rooms.push(code);
    const row = { code, hostId, visibility: "public", lastActivityAt: new Date() };
    await db.insert(rooms).values(row);
    await expectPgError(db.insert(rooms).values(row), "23505");
    await expectPgError(db.insert(rooms).values({ ...row, code: "abc1" }), "23514");
  });

  it("daily_prompts keeps one row per date", async () => {
    const date = "2099-01-01";
    created.dailyPrompts.push(date);
    const row = {
      date,
      themeId: "theme",
      prompt: "draw a cat",
      challenge: false,
      classes: ["cat"],
    };
    await db.insert(dailyPrompts).values(row);
    await expectPgError(db.insert(dailyPrompts).values(row), "23505");
  });

  it("inventory keeps one row per player and cosmetic", async () => {
    const playerId = await newPlayer();
    await db.insert(cosmetics).values(testCosmetic).onConflictDoNothing();
    const owned = { playerId, cosmeticId: testCosmetic.id, source: "shop" };
    await db.insert(inventory).values(owned);
    await expectPgError(db.insert(inventory).values(owned), "23505");
  });

  it("cosmetics rejects a row that breaks a catalogue rule", async () => {
    const id = `schema-bad-${randomUUID().slice(0, 8)}`;
    await expectPgError(
      db.insert(cosmetics).values({ ...testCosmetic, id, pricePoints: null }),
      "23514",
    );
    await expectPgError(
      db.insert(cosmetics).values({ ...testCosmetic, id, rarity: "limited" }),
      "23514",
    );
    await expectPgError(
      db.insert(cosmetics).values({ ...testCosmetic, id, obtain: "sponsor", pricePoints: null }),
      "23514",
    );
  });

  it("match_results keeps one row per match id and requires a winner", async () => {
    const winnerId = await newPlayer();
    const matchId = `schema-test-match-${randomUUID()}`;
    created.matches.push(matchId);
    const row = {
      matchId,
      roomCode: "ABCD",
      endedAt: new Date(),
      winnerId,
      standings: [],
    };
    await db.insert(matchResults).values(row);
    await expectPgError(db.insert(matchResults).values(row), "23505");
    await expectPgError(
      db.insert(matchResults).values({
        ...row,
        matchId: `${matchId}-x`,
        winnerId: null as unknown as string,
      }),
      "23502",
    );
  });

  it("campaigns require ends_at after starts_at and voting_ends_at after ends_at", async () => {
    await expectPgError(newCampaign({ endsAt: new Date("2025-12-31T00:00:00Z") }), "23514");
    await expectPgError(newCampaign({ votingEndsAt: new Date("2026-01-05T00:00:00Z") }), "23514");
  });

  it("ad_entries keeps one ad per campaign and player", async () => {
    const campaign = await newCampaign();
    const playerId = await newPlayer();
    await newAd(campaign.id, playerId);
    await expectPgError(newAd(campaign.id, playerId), "23505");
  });

  it("ad_reports keeps one report per ad and reporter", async () => {
    const campaign = await newCampaign();
    const authorId = await newPlayer();
    const reporterId = await newPlayer();
    const ad = await newAd(campaign.id, authorId);
    await db.insert(adReports).values({ adId: ad.id, reporterId });
    await expectPgError(db.insert(adReports).values({ adId: ad.id, reporterId }), "23505");
  });

  it("votes keep one row per voter and pair, with the pair ordered and the winner in it", async () => {
    const campaign = await newCampaign();
    const voterId = await newPlayer();
    const authorA = await newPlayer();
    const authorB = await newPlayer();
    const first = await newAd(campaign.id, authorA);
    const second = await newAd(campaign.id, authorB);
    const [low, high] = [first.id, second.id].sort();
    if (!low || !high) throw new Error("ads missing");
    const row = {
      campaignId: campaign.id,
      voterId,
      adLowId: low,
      adHighId: high,
      winnerId: low,
      winnerSide: "left",
    };
    await db.insert(votes).values(row);
    await expectPgError(db.insert(votes).values(row), "23505");
    await expectPgError(db.insert(votes).values({ ...row, adLowId: high, adHighId: low }), "23514");
    await expectPgError(db.insert(votes).values({ ...row, winnerId: randomUUID() }), "23514");
  });

  it("deleting an ad cascades to its votes and reports", async () => {
    const campaign = await newCampaign();
    const voterId = await newPlayer();
    const authorA = await newPlayer();
    const authorB = await newPlayer();
    const first = await newAd(campaign.id, authorA);
    const second = await newAd(campaign.id, authorB);
    const [low, high] = [first.id, second.id].sort();
    if (!low || !high) throw new Error("ads missing");
    await db.insert(votes).values({
      campaignId: campaign.id,
      voterId,
      adLowId: low,
      adHighId: high,
      winnerId: low,
      winnerSide: "left",
    });
    await db.insert(adReports).values({ adId: first.id, reporterId: voterId });
    await db.delete(adEntries).where(eq(adEntries.id, first.id));
    const remainingVotes = await db.select().from(votes).where(eq(votes.campaignId, campaign.id));
    const remainingReports = await db.select().from(adReports).where(eq(adReports.adId, first.id));
    expect(remainingVotes).toHaveLength(0);
    expect(remainingReports).toHaveLength(0);
  });

  it("points_ledger rejects a zero delta and allows repeated null ref keys", async () => {
    const playerId = randomUUID();
    await expectPgError(
      db.insert(pointsLedger).values({ playerId, delta: 0, reason: "daily" }),
      "23514",
    );
    await db.insert(pointsLedger).values({ playerId, delta: 5, reason: "daily" });
    await db.insert(pointsLedger).values({ playerId, delta: 5, reason: "daily" });
  });

  it("points_ledger keeps one row per player, reason and non-null ref key", async () => {
    const playerId = randomUUID();
    const refKey = `match:${randomUUID()}:${playerId}`;
    const row = { playerId, delta: 10, reason: "room_win", refKey };
    await db.insert(pointsLedger).values(row);
    await expectPgError(db.insert(pointsLedger).values(row), "23505");
  });

  it("creates no chat table and keeps the template tables", async () => {
    const tables = await db.execute<{ table_name: string }>(sql`
      select table_name from information_schema.tables
      where table_schema = 'public' and table_type = 'BASE TABLE'
    `);
    expect(tables.map((row) => row.table_name).sort()).toEqual(
      [
        "ad_entries",
        "ad_reports",
        "admin_allowlist",
        "admin_audit",
        "campaign_images",
        "campaign_places",
        "campaigns",
        "cosmetics",
        "daily_prompts",
        "daily_submissions",
        "examples",
        "feedback",
        "inventory",
        "match_results",
        "player_equipped",
        "players",
        "points_ledger",
        "power_up_ledger",
        "power_up_uses",
        "power_ups",
        "rooms",
        "sponsor_revocations",
        "votes",
        "webhook_events",
      ].sort(),
    );
  });

  it("power_up_ledger is append-only and holds only +1 or -1 rows", async () => {
    const playerId = randomUUID();
    const refKey = randomUUID();
    await db
      .insert(powerUpLedger)
      .values({ playerId, powerUpId: "hint", delta: 1, reason: "buy", refKey });
    await expect(
      db.update(powerUpLedger).set({ delta: -1 }).where(eq(powerUpLedger.refKey, refKey)),
    ).rejects.toThrow();
    await expect(
      db.delete(powerUpLedger).where(eq(powerUpLedger.refKey, refKey)),
    ).rejects.toThrow();
    await expectPgError(
      db
        .insert(powerUpLedger)
        .values({ playerId, powerUpId: "hint", delta: 2, reason: "buy", refKey: randomUUID() }),
      "23514",
    );
  });

  it("power_up_uses allows one use per ranked round and one per room turn", async () => {
    const base = {
      playerId: randomUUID(),
      powerUpId: "hint",
      useDay: "2026-12-01",
      paidWith: "points",
    };
    const ranked = { ...base, mode: "ranked", date: "2026-12-01", round: 3 };
    await db.insert(powerUpUses).values({ ...ranked, idempotencyKey: randomUUID() });
    await expectPgError(
      db.insert(powerUpUses).values({ ...ranked, idempotencyKey: randomUUID() }),
      "23505",
    );
    const room = { ...base, mode: "room", roomCode: "ABCD", turnId: "t-1" };
    await db.insert(powerUpUses).values({ ...room, idempotencyKey: randomUUID() });
    await expectPgError(
      db.insert(powerUpUses).values({ ...room, idempotencyKey: randomUUID() }),
      "23505",
    );
    await expectPgError(
      db.insert(powerUpUses).values({ ...base, mode: "ranked", idempotencyKey: randomUUID() }),
      "23514",
    );
  });
});
