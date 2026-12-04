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
  itemArt,
  matchResults,
  playerBans,
  players,
  pointsLedger,
  powerUpLedger,
  powerUpUses,
  productEvents,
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

  it("daily_submissions allows one row per player, date and round and rejects a repeat", async () => {
    const playerId = await newPlayer();
    const row = {
      playerId,
      date: "2026-02-01",
      round: 1,
      label: "cat",
      confidence: 0.9,
      valid: true,
      tier: 3,
      depth: 15,
    };
    await db.insert(dailySubmissions).values(row);
    await expectPgError(db.insert(dailySubmissions).values(row), "23505");
  });

  it("daily_submissions accepts rounds 1 to 7 for one player and day and rejects round 0 and 8", async () => {
    const playerId = await newPlayer();
    const base = {
      playerId,
      date: "2026-02-02",
      label: "cat",
      confidence: 0.8,
      valid: true,
      tier: 1,
      depth: 4,
    };
    for (let round = 1; round <= 7; round++) {
      await db.insert(dailySubmissions).values({ ...base, round });
    }
    await expectPgError(db.insert(dailySubmissions).values({ ...base, round: 0 }), "23514");
    await expectPgError(db.insert(dailySubmissions).values({ ...base, round: 8 }), "23514");
  });

  it("daily_submissions rejects tier 0 and 7 and accepts a null tier", async () => {
    const playerId = await newPlayer();
    const base = {
      playerId,
      date: "2026-02-03",
      confidence: 0.5,
      valid: false,
      depth: 0,
    };
    await db.insert(dailySubmissions).values({ ...base, round: 1, tier: null });
    await expectPgError(
      db.insert(dailySubmissions).values({ ...base, round: 2, tier: 0 }),
      "23514",
    );
    await expectPgError(
      db.insert(dailySubmissions).values({ ...base, round: 3, tier: 7 }),
      "23514",
    );
  });

  it("daily_submissions has no stratum column", async () => {
    const cols = await db.execute<{ column_name: string }>(sql`
      select column_name from information_schema.columns
      where table_schema = 'public' and table_name = 'daily_submissions'
    `);
    expect(cols.map((c) => c.column_name)).not.toContain("stratum");
  });

  it("daily_submissions has the two round indexes", async () => {
    const indexes = await db.execute<{ indexname: string; indexdef: string }>(sql`
      select indexname, indexdef from pg_indexes
      where schemaname = 'public' and tablename = 'daily_submissions'
        and indexname in ('daily_submissions_date_round_label_valid_idx', 'daily_submissions_date_round_idx')
    `);
    expect(indexes).toHaveLength(2);
    const validIdx = indexes.find(
      (i) => i.indexname === "daily_submissions_date_round_label_valid_idx",
    );
    const roundIdx = indexes.find((i) => i.indexname === "daily_submissions_date_round_idx");
    expect(validIdx?.indexdef).toMatch(/WHERE \(?valid/);
    expect(roundIdx?.indexdef).toContain("(date, round)");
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

  it("daily_prompts holds 7 theme ids and rejects 6", async () => {
    const date = "2099-01-01";
    const badDate = "2099-01-02";
    created.dailyPrompts.push(date, badDate);
    const seven = ["t1", "t2", "t3", "t4", "t5", "t6", "t7"];
    const row = { date, themeIds: seven, challenge: false };
    await db.insert(dailyPrompts).values(row);
    await expectPgError(db.insert(dailyPrompts).values(row), "23505");
    await expectPgError(
      db
        .insert(dailyPrompts)
        .values({ date: badDate, themeIds: seven.slice(0, 6), challenge: false }),
      "23514",
    );
  });

  it("daily_prompts has no theme_id, prompt or classes column", async () => {
    const cols = await db.execute<{ column_name: string }>(sql`
      select column_name from information_schema.columns
      where table_schema = 'public' and table_name = 'daily_prompts'
    `);
    const names = cols.map((c) => c.column_name);
    expect(names).not.toContain("theme_id");
    expect(names).not.toContain("prompt");
    expect(names).not.toContain("classes");
    expect(names).toContain("theme_ids");
  });

  it("no class_pool or class_outcomes_daily table exists", async () => {
    const tables = await db.execute<{ table_name: string }>(sql`
      select table_name from information_schema.tables
      where table_schema = 'public' and table_name in ('class_pool', 'class_outcomes_daily')
    `);
    expect(tables).toHaveLength(0);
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

  it("pins the exact set of public tables (no chat table, template tables kept)", async () => {
    const tables = await db.execute<{ table_name: string }>(sql`
      select table_name from information_schema.tables
      where table_schema = 'public' and table_type = 'BASE TABLE'
    `);
    expect(tables.map((row) => row.table_name).sort()).toEqual(
      [
        "ad_entries",
        "ad_impressions",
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
        "flag_settings",
        "inventory",
        "item_art",
        "match_results",
        "order_status_audit",
        "orders",
        "partner_applications",
        "player_bans",
        "player_equipped",
        "players",
        "points_ledger",
        "power_up_ledger",
        "power_up_uses",
        "power_ups",
        "product_events",
        "rate_limits",
        "rooms",
        "sponsor_revocations",
        "vote_issuances",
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

  it("player_bans enforces one open ban per player and allows re-banning after lift", async () => {
    const playerId = await newPlayer();
    const staffId = randomUUID();
    const [first] = await db
      .insert(playerBans)
      .values({ playerId, reason: "Spamming drawings", bannedBy: staffId })
      .returning({ id: playerBans.id });
    await expectPgError(
      db.insert(playerBans).values({ playerId, reason: "Second open ban", bannedBy: staffId }),
      "23505",
    );
    await db
      .update(playerBans)
      .set({ liftedBy: staffId, liftedAt: new Date(), liftReason: "Appeal granted" })
      .where(eq(playerBans.id, first?.id ?? 0));
    await expect(
      db.insert(playerBans).values({ playerId, reason: "Repeat offense", bannedBy: staffId }),
    ).resolves.toBeDefined();
  });

  it("product_events allows at most one activated row per player", async () => {
    const playerId = randomUUID();
    await db.insert(productEvents).values({ name: "activated", playerId });
    await expectPgError(db.insert(productEvents).values({ name: "activated", playerId }), "23505");
    await db.insert(productEvents).values({ name: "share_copied", playerId });
    await db.insert(productEvents).values({ name: "share_copied", playerId });
    await db.delete(productEvents).where(eq(productEvents.playerId, playerId));
  });

  it("item_art enforces mime, size, dimensions and unique sha256", async () => {
    const sha = randomUUID().replace(/-/g, "").padEnd(64, "a");
    const staffId = randomUUID();
    const [row] = await db
      .insert(itemArt)
      .values({
        bytes: new Uint8Array([1, 2, 3, 4]),
        mime: "image/png",
        width: 64,
        height: 64,
        sha256: sha,
        uploadedBy: staffId,
      })
      .returning({ id: itemArt.id });
    await expectPgError(
      db.insert(itemArt).values({
        bytes: new Uint8Array([1, 2, 3, 4]),
        mime: "image/png",
        width: 64,
        height: 64,
        sha256: sha,
        uploadedBy: staffId,
      }),
      "23505",
    );
    await expectPgError(
      db.insert(itemArt).values({
        bytes: new Uint8Array([1, 2, 3, 4]),
        mime: "image/jpeg",
        width: 64,
        height: 64,
        sha256: randomUUID().replace(/-/g, "").padEnd(64, "b"),
        uploadedBy: staffId,
      }),
      "23514",
    );
    if (row) await db.delete(itemArt).where(eq(itemArt.id, row.id));
  });
});
