import { randomUUID } from "node:crypto";
import { and, eq, inArray } from "drizzle-orm";
import { afterEach, describe, expect, it } from "vitest";
import { makeFakeDrawing } from "~/features/canvas-engine";
import { appRouter } from "~/server/api/root";
import { aal2Session, callerAs, grantStaffForTest } from "~/server/api/test-session";
import type { SessionUser } from "~/server/auth";
import { db } from "~/server/db";
import { adEntries, adReports, campaigns, players, votes } from "~/server/db/schema";

const tracked = {
  players: [] as string[],
  campaigns: [] as string[],
};

afterEach(async () => {
  if (tracked.campaigns.length > 0) {
    await db.delete(votes).where(inArray(votes.campaignId, tracked.campaigns));
    const campaignAds = await db
      .select({ id: adEntries.id })
      .from(adEntries)
      .where(inArray(adEntries.campaignId, tracked.campaigns));
    const adIds = campaignAds.map((a) => a.id);
    if (adIds.length > 0) {
      await db.delete(adReports).where(inArray(adReports.adId, adIds));
    }
    await db.delete(adEntries).where(inArray(adEntries.campaignId, tracked.campaigns));
    await db.delete(campaigns).where(inArray(campaigns.id, tracked.campaigns));
    tracked.campaigns = [];
  }
  if (tracked.players.length > 0) {
    await db.delete(adReports).where(inArray(adReports.reporterId, tracked.players));
    await db.delete(votes).where(inArray(votes.voterId, tracked.players));
    await db.delete(adEntries).where(inArray(adEntries.playerId, tracked.players));
    await db.delete(players).where(inArray(players.id, tracked.players));
    tracked.players = [];
  }
});

const guest = (id: string): SessionUser => ({
  id,
  aal: "aal1",
  totpAt: null,
  linked: false,
  provider: null,
});

const linked = (id: string): SessionUser => ({
  id,
  aal: "aal1",
  totpAt: null,
  linked: true,
  provider: "google",
});

const adminUser = (id: string): SessionUser => aal2Session(id);

async function createPlayer(overrides: Partial<typeof players.$inferInsert> = {}): Promise<string> {
  const id = overrides.id ?? randomUUID();
  tracked.players.push(id);
  await db.insert(players).values({
    id,
    handle: `player-${id.slice(0, 8)}`,
    character: "ghost",
    ...overrides,
  });
  return id;
}

async function createCampaign(overrides: Partial<typeof campaigns.$inferInsert> = {}) {
  const startsAt = overrides.startsAt ?? new Date(Date.now() - 60_000);
  const endsAt = overrides.endsAt ?? new Date(startsAt.getTime() + 10 * 24 * 60 * 60 * 1000);
  const votingEndsAt =
    overrides.votingEndsAt ?? new Date(endsAt.getTime() + 2 * 24 * 60 * 60 * 1000);

  const [row] = await db
    .insert(campaigns)
    .values({
      brand: "Acme Fizz",
      brief: "Draw a fizzy ghost",
      link: "https://acme.example.test",
      prize: "$100",
      startsAt,
      endsAt,
      votingEndsAt,
      slots: 3,
      status: "live",
      ...overrides,
    })
    .returning();

  if (!row) {
    throw new Error("Failed to insert campaign");
  }
  tracked.campaigns.push(row.id);
  return row;
}

async function createAd(
  campaignId: string,
  playerId: string,
  overrides: Partial<typeof adEntries.$inferInsert> = {},
) {
  const [row] = await db
    .insert(adEntries)
    .values({
      campaignId,
      playerId,
      strokes: makeFakeDrawing(1),
      moderationState: "approved",
      elo: 1000,
      pinned: false,
      ...overrides,
    })
    .returning();

  if (!row) {
    throw new Error("Failed to insert ad entry");
  }
  return row;
}

describe("ad-bounties routers db tests", () => {
  it("ads.list works with a null session", async () => {
    const campaign = await createCampaign({ status: "live" });
    const caller = callerAs(null);

    const res = await caller.ads.list({ campaignId: campaign.id });
    expect(res.campaigns).toHaveLength(1);
    expect(res.campaigns[0]?.id).toBe(campaign.id);
    expect(res.ads).toEqual([]);
  });

  it("ads.submit, ads.report, votes.duel and votes.cast as a guest are FORBIDDEN 'Link your account to do this' and run no body", async () => {
    const guestId = await createPlayer();
    const authorId = await createPlayer();
    const liveCampaign = await createCampaign({ status: "live" });
    const votingCampaign = await createCampaign({ status: "voting" });
    const ad1 = await createAd(votingCampaign.id, authorId);
    const ad2 = await createAd(votingCampaign.id, await createPlayer());

    const caller = callerAs(guest(guestId));

    await expect(
      caller.ads.submit({
        campaignId: liveCampaign.id,
        strokes: makeFakeDrawing(2),
      }),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: "Link your account to do this",
    });

    await expect(caller.ads.report({ adId: ad1.id })).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: "Link your account to do this",
    });

    await expect(caller.votes.duel({ campaignId: votingCampaign.id })).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: "Link your account to do this",
    });

    await expect(
      caller.votes.cast({
        campaignId: votingCampaign.id,
        winnerId: ad1.id,
        loserId: ad2.id,
      }),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: "Link your account to do this",
    });

    const submitted = await db
      .select()
      .from(adEntries)
      .where(and(eq(adEntries.campaignId, liveCampaign.id), eq(adEntries.playerId, guestId)));
    expect(submitted).toHaveLength(0);

    const reports = await db.select().from(adReports).where(eq(adReports.reporterId, guestId));
    expect(reports).toHaveLength(0);

    const castVotes = await db.select().from(votes).where(eq(votes.voterId, guestId));
    expect(castVotes).toHaveLength(0);
  });

  it("every non-public route with no session is UNAUTHORIZED", async () => {
    const caller = callerAs(null);
    const id = randomUUID();

    await expect(
      caller.ads.submit({ campaignId: id, strokes: makeFakeDrawing(1) }),
    ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    await expect(caller.ads.report({ adId: id })).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    });
    await expect(caller.votes.duel({ campaignId: id })).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    });
    await expect(
      caller.votes.cast({ campaignId: id, winnerId: id, loserId: randomUUID() }),
    ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    await expect(
      caller.admin.seedCampaign({
        brand: "Brand",
        brief: "Brief",
        link: "https://example.test",
        prize: "$50",
        startsAt: "2026-01-01T00:00:00Z",
        endsAt: "2026-01-02T00:00:00Z",
        votingEndsAt: "2026-01-03T00:00:00Z",
        slots: 1,
      }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(caller.admin.advanceCampaign({ campaignId: id })).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    await expect(caller.admin.approveAd({ adId: id })).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    await expect(caller.admin.rejectAd({ adId: id })).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    await expect(caller.admin.hideAd({ adId: id })).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    await expect(caller.admin.reviewReports()).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });

  it("every admin route as a linked non-admin is NOT_FOUND", async () => {
    const playerId = await createPlayer();
    const caller = callerAs(linked(playerId));
    const id = randomUUID();

    await expect(
      caller.admin.seedCampaign({
        brand: "Brand",
        brief: "Brief",
        link: "https://example.test",
        prize: "$50",
        startsAt: "2026-01-01T00:00:00Z",
        endsAt: "2026-01-02T00:00:00Z",
        votingEndsAt: "2026-01-03T00:00:00Z",
        slots: 1,
      }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(caller.admin.advanceCampaign({ campaignId: id })).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    await expect(caller.admin.approveAd({ adId: id })).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    await expect(caller.admin.rejectAd({ adId: id })).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    await expect(caller.admin.hideAd({ adId: id })).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    await expect(caller.admin.reviewReports()).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });

  it("the 6th ads.submit in an hour is TOO_MANY_REQUESTS and stores nothing", async () => {
    const playerId = await createPlayer();
    const caller = callerAs(linked(playerId));

    const liveCampaigns = await Promise.all(
      Array.from({ length: 6 }, () => createCampaign({ status: "live" })),
    );

    for (let i = 0; i < 5; i++) {
      const c = liveCampaigns[i];
      if (!c) throw new Error("Missing campaign");
      const res = await caller.ads.submit({
        campaignId: c.id,
        strokes: makeFakeDrawing(i + 1),
      });
      expect(res.adId).toBeTruthy();
    }

    const sixthCampaign = liveCampaigns[5];
    if (!sixthCampaign) throw new Error("Missing sixth campaign");

    await expect(
      caller.ads.submit({
        campaignId: sixthCampaign.id,
        strokes: makeFakeDrawing(6),
      }),
    ).rejects.toMatchObject({ code: "TOO_MANY_REQUESTS" });

    const stored = await db
      .select()
      .from(adEntries)
      .where(and(eq(adEntries.campaignId, sixthCampaign.id), eq(adEntries.playerId, playerId)));
    expect(stored).toHaveLength(0);
  });

  it("the 31st votes.cast in a minute is TOO_MANY_REQUESTS", async () => {
    const voterId = await createPlayer();
    const votingCampaign = await createCampaign({ status: "voting" });
    const adsList = [];
    for (let i = 0; i < 9; i++) {
      const authorId = await createPlayer();
      adsList.push(await createAd(votingCampaign.id, authorId));
    }

    const pairs: Array<[string, string]> = [];
    for (let i = 0; i < adsList.length; i++) {
      for (let j = i + 1; j < adsList.length; j++) {
        const a = adsList[i];
        const b = adsList[j];
        if (a && b) pairs.push([a.id, b.id]);
      }
    }

    const caller = callerAs(linked(voterId));
    for (let i = 0; i < 30; i++) {
      const pair = pairs[i];
      if (!pair) throw new Error("Missing pair");
      const res = await caller.votes.cast({
        campaignId: votingCampaign.id,
        winnerId: pair[0],
        loserId: pair[1],
      });
      expect(res).toEqual({ ok: true });
    }

    const pair31 = pairs[30];
    if (!pair31) throw new Error("Missing 31st pair");
    await expect(
      caller.votes.cast({
        campaignId: votingCampaign.id,
        winnerId: pair31[0],
        loserId: pair31[1],
      }),
    ).rejects.toMatchObject({ code: "TOO_MANY_REQUESTS" });
  });

  it("ads.list and votes.duel share one read bucket", async () => {
    const playerId = await createPlayer();
    const votingCampaign = await createCampaign({ status: "voting" });
    const caller = callerAs(linked(playerId));

    for (let i = 0; i < 60; i++) {
      await caller.ads.list({ campaignId: votingCampaign.id });
      await caller.votes.duel({ campaignId: votingCampaign.id });
    }

    await expect(caller.votes.duel({ campaignId: votingCampaign.id })).rejects.toMatchObject({
      code: "TOO_MANY_REQUESTS",
    });
  });

  it("an input with a playerId, elo or moderationState key is rejected", async () => {
    const playerId = await createPlayer();
    const liveCampaign = await createCampaign({ status: "live" });
    const caller = callerAs(linked(playerId));

    const submit = caller.ads.submit as unknown as (
      input: Record<string, unknown>,
    ) => Promise<unknown>;

    await expect(
      submit({
        campaignId: liveCampaign.id,
        strokes: makeFakeDrawing(1),
        playerId: randomUUID(),
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });

    await expect(
      submit({
        campaignId: liveCampaign.id,
        strokes: makeFakeDrawing(1),
        elo: 9999,
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });

    await expect(
      submit({
        campaignId: liveCampaign.id,
        strokes: makeFakeDrawing(1),
        moderationState: "approved",
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it("a submit stores the session player id, not an input one", async () => {
    const sessionPlayerId = await createPlayer();
    const liveCampaign = await createCampaign({ status: "live" });
    const caller = callerAs(linked(sessionPlayerId));

    const res = await caller.ads.submit({
      campaignId: liveCampaign.id,
      strokes: makeFakeDrawing(3),
    });

    const [row] = await db.select().from(adEntries).where(eq(adEntries.id, res.adId));
    expect(row?.playerId).toBe(sessionPlayerId);
  });

  it("ads, votes and the Request admin routes are exactly these, with no claim, prize or spend route", () => {
    const requestAdmin = new Set([
      "admin.advanceCampaign",
      "admin.approveAd",
      "admin.hideAd",
      "admin.rejectAd",
      "admin.reviewReports",
      "admin.seedCampaign",
    ]);
    const procedures = Object.keys(appRouter._def.procedures)
      .filter((p) => p.startsWith("ads.") || p.startsWith("votes.") || requestAdmin.has(p))
      .sort();

    expect(procedures).toEqual([
      "admin.advanceCampaign",
      "admin.approveAd",
      "admin.hideAd",
      "admin.rejectAd",
      "admin.reviewReports",
      "admin.seedCampaign",
      "ads.list",
      "ads.report",
      "ads.submit",
      "votes.cast",
      "votes.duel",
    ]);

    for (const p of procedures) {
      expect(p).not.toMatch(/claim|prize|spend/i);
    }
  });

  it("admin lifecycle and moderation routes execute against services", async () => {
    const adminId = await createPlayer();
    const authorId = await createPlayer();
    await grantStaffForTest(adminId);
    const caller = callerAs(adminUser(adminId));

    const seeded = await caller.admin.seedCampaign({
      brand: "Orbit Soda",
      brief: "Draw a cosmic can",
      link: "https://orbitsoda.example.test",
      prize: "$250",
      startsAt: new Date(Date.now() - 60_000).toISOString(),
      endsAt: new Date(Date.now() + 3600_000).toISOString(),
      votingEndsAt: new Date(Date.now() + 7200_000).toISOString(),
      slots: 2,
    });
    tracked.campaigns.push(seeded.id);

    const live = await caller.admin.advanceCampaign({
      campaignId: seeded.id,
      expectedStatus: "draft",
    });
    expect(live).toEqual({ status: "live" });

    const pendingAd = await createAd(seeded.id, authorId, { moderationState: "pending" });
    await expect(caller.admin.approveAd({ adId: pendingAd.id })).resolves.toEqual({ ok: true });

    const pendingAd2 = await createAd(seeded.id, await createPlayer(), {
      moderationState: "pending",
    });
    await expect(caller.admin.rejectAd({ adId: pendingAd2.id })).resolves.toEqual({ ok: true });

    const reportsBefore = await caller.admin.reviewReports();
    expect(Array.isArray(reportsBefore)).toBe(true);

    await expect(caller.admin.hideAd({ adId: pendingAd.id })).resolves.toEqual({ ok: true });
  });

  it("admin.seedCampaign stores the ISO timestamps it is given", async () => {
    const adminId = await createPlayer();
    await grantStaffForTest(adminId);
    const caller = callerAs(adminUser(adminId));

    const startsAt = new Date("2026-12-01T10:00:00.000Z");
    const endsAt = new Date("2026-12-05T18:30:00.000Z");
    const votingEndsAt = new Date("2026-12-07T23:59:59.000Z");

    const seeded = await caller.admin.seedCampaign({
      brand: "Date Check Soda",
      brief: "Draw a clockwork can",
      link: "https://datecheck.example.test",
      prize: "$150",
      startsAt: startsAt.toISOString(),
      endsAt: endsAt.toISOString(),
      votingEndsAt: votingEndsAt.toISOString(),
      slots: 2,
    });
    tracked.campaigns.push(seeded.id);

    const [row] = await db.select().from(campaigns).where(eq(campaigns.id, seeded.id));
    expect(row).toBeDefined();
    expect(row?.startsAt.getTime()).toBe(startsAt.getTime());
    expect(row?.endsAt.getTime()).toBe(endsAt.getTime());
    expect(row?.votingEndsAt.getTime()).toBe(votingEndsAt.getTime());
  });
});
