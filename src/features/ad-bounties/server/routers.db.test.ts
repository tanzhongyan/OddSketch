import { randomUUID } from "node:crypto";
import type { RouteInput, SeedCampaignInput } from "@repo/shared/contract";
import { and, eq } from "drizzle-orm";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ZodError } from "zod";
import { makeFakeDrawing } from "~/features/canvas-engine";
import { appCodeOf } from "~/server/api/app-error";
import { appRouter } from "~/server/api/root";
import { aal2Session, callerAs, grantStaffForTest } from "~/server/api/test-session";
import { createCallerFactory } from "~/server/api/trpc";
import type { SessionUser } from "~/server/auth";
import { db } from "~/server/db";
import {
  adEntries,
  adImpressions,
  adminAudit,
  adReports,
  campaigns,
  votes,
} from "~/server/db/schema";
import { requestRows } from "../testing/db-fixtures";
import { adsRouter } from "./ads-router";

const rows = requestRows();
type SubmitStrokes = RouteInput<"ads.submit">["strokes"];
const fakeStrokes = (seed: number): SubmitStrokes =>
  makeFakeDrawing(seed) as unknown as SubmitStrokes;

afterEach(async () => {
  vi.useRealTimers();
  await rows.cleanup();
});

// Rate limits count in fixed windows. Freezing Date keeps a burst inside one window, so a run that
// crosses a minute or hour boundary cannot split it across two buckets.
const freezeClock = () => vi.useFakeTimers({ now: new Date(), toFake: ["Date"] });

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

const validSeedInput = (extra: Partial<SeedCampaignInput> = {}): SeedCampaignInput => ({
  description: "Draw a cosmic can for Orbit Soda",
  requesterName: "Orbit Soda",
  link: "https://orbitsoda.example.test",
  prizes: {
    entryPoints: 50,
    places: [{ place: 1, cosmeticId: "espresso-auger", points: 250 }],
  },
  referenceImage: null,
  startsAt: new Date(Date.now() - 60_000).toISOString(),
  endsAt: new Date(Date.now() + 3600_000).toISOString(),
  votingEndsAt: new Date(Date.now() + 7200_000).toISOString(),
  slots: 2,
  ...extra,
});

describe("ad-bounties routers db tests", () => {
  it("ads.view is public, counts a viewer once per hour and stores the drawing id", async () => {
    const campaign = await rows.campaign({ status: "pinned" });
    const ad = await rows.ad(campaign.id, undefined, { pinned: true, pinRank: 1 });
    const input = { slotId: "home-billboard", adEntryId: ad.id };

    await expect(callerAs(null, adsRouter).view(input)).resolves.toEqual({ counted: true });
    await expect(callerAs(null, adsRouter).view(input)).resolves.toEqual({ counted: false });
    await expect(callerAs(guest(await rows.player()), adsRouter).view(input)).resolves.toEqual({
      counted: true,
    });
    const stored = await db.select().from(adImpressions).where(eq(adImpressions.adEntryId, ad.id));
    expect(stored).toHaveLength(2);
  });

  it("ads.view caps a long x-forwarded-for address to 64 characters in the viewer key", async () => {
    const campaign = await rows.campaign({ status: "pinned" });
    const ad = await rows.ad(campaign.id, undefined, { pinned: true, pinRank: 1 });
    const headers = new Headers({ "x-forwarded-for": "9".repeat(300) });
    const caller = createCallerFactory(adsRouter)({
      db,
      session: null,
      ownerId: null,
      requestId: "test",
      headers,
    });
    await expect(caller.view({ slotId: "home-billboard", adEntryId: ad.id })).resolves.toEqual({
      counted: true,
    });
    const [stored] = await db
      .select()
      .from(adImpressions)
      .where(eq(adImpressions.adEntryId, ad.id));
    expect(stored?.viewerKey).toBe(`ip:${"9".repeat(64)}`);
  });

  it("ads.list works with a null session and returns the contract shape", async () => {
    const campaign = await rows.campaign({ status: "live" });
    const caller = callerAs(null);

    const res = await caller.ads.list({ campaignId: campaign.id });
    expect(res.requests).toHaveLength(1);
    expect(res.requests[0]?.id).toBe(campaign.id);
    expect(res.pinned).toEqual([]);
  });

  it("ads.submit, ads.report, votes.duel and votes.cast as a guest are FORBIDDEN with link_required and run no body", async () => {
    const guestId = await rows.player();
    const liveCampaign = await rows.campaign({ status: "live" });
    const votingCampaign = await rows.campaign({ status: "voting" });
    const ad1 = await rows.ad(votingCampaign.id);
    const ad2 = await rows.ad(votingCampaign.id);

    const caller = callerAs(guest(guestId));

    const calls = [
      () => caller.ads.submit({ campaignId: liveCampaign.id, strokes: fakeStrokes(2) }),
      () => caller.ads.report({ adId: ad1.id }),
      () => caller.votes.duel({ campaignId: votingCampaign.id }),
      () => caller.votes.cast({ campaignId: votingCampaign.id, winnerId: ad1.id, loserId: ad2.id }),
    ];

    for (const invoke of calls) {
      const err = await invoke().catch((e: unknown) => e);
      expect(err).toMatchObject({
        code: "FORBIDDEN",
        message: "Link your account to do this",
      });
      expect(appCodeOf(err)).toBe("link_required");
    }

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

  it("every non-public route with no session is UNAUTHORIZED (and admin routes are NOT_FOUND)", async () => {
    const caller = callerAs(null);
    const id = randomUUID();

    await expect(
      caller.ads.submit({ campaignId: id, strokes: fakeStrokes(1) }),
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
    await expect(caller.admin.seedCampaign(validSeedInput())).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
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
    const playerId = await rows.player();
    const caller = callerAs(linked(playerId));
    const id = randomUUID();

    await expect(caller.admin.seedCampaign(validSeedInput())).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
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
    freezeClock();
    const playerId = await rows.player();
    const caller = callerAs(linked(playerId));

    const liveCampaigns = await Promise.all(
      Array.from({ length: 6 }, () => rows.campaign({ status: "live" })),
    );

    for (let i = 0; i < 5; i++) {
      const c = liveCampaigns[i];
      if (!c) throw new Error("Missing campaign");
      const res = await caller.ads.submit({
        campaignId: c.id,
        strokes: fakeStrokes(i + 1),
      });
      expect(res.adId).toBeTruthy();
    }

    const sixthCampaign = liveCampaigns[5];
    if (!sixthCampaign) throw new Error("Missing sixth campaign");

    await expect(
      caller.ads.submit({
        campaignId: sixthCampaign.id,
        strokes: fakeStrokes(6),
      }),
    ).rejects.toMatchObject({ code: "TOO_MANY_REQUESTS" });

    const stored = await db
      .select()
      .from(adEntries)
      .where(and(eq(adEntries.campaignId, sixthCampaign.id), eq(adEntries.playerId, playerId)));
    expect(stored).toHaveLength(0);
  });

  it("the 31st votes.cast in a minute is TOO_MANY_REQUESTS", async () => {
    freezeClock();
    const voterId = await rows.player();
    const votingCampaign = await rows.campaign({ status: "voting" });
    const adsList = [];
    for (let i = 0; i < 9; i++) {
      adsList.push(await rows.ad(votingCampaign.id));
    }

    const pairs: Array<[string, string]> = [];
    for (let i = 0; i < adsList.length; i++) {
      for (let j = i + 1; j < adsList.length; j++) {
        const a = adsList[i];
        const b = adsList[j];
        if (a && b) pairs.push([a.id, b.id]);
      }
    }

    for (const [a, b] of pairs.slice(0, 31)) await rows.issue(votingCampaign.id, voterId, a, b);

    // Only 15 votes fit in a Request, so later casts end in vote_cap_reached; each still uses the bucket.
    const caller = callerAs(linked(voterId));
    for (let i = 0; i < 30; i++) {
      const pair = pairs[i];
      if (!pair) throw new Error("Missing pair");
      const outcome = await caller.votes
        .cast({ campaignId: votingCampaign.id, winnerId: pair[0], loserId: pair[1] })
        .catch((e: unknown) => e);
      if (i < 15) expect(outcome).toEqual({ ok: true });
      else expect(appCodeOf(outcome)).toBe("vote_cap_reached");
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
    freezeClock();
    const playerId = await rows.player();
    const votingCampaign = await rows.campaign({ status: "voting" });
    const caller = callerAs(linked(playerId));

    for (let i = 0; i < 60; i++) {
      await caller.ads.list({ campaignId: votingCampaign.id });
      await caller.votes.duel({ campaignId: votingCampaign.id });
    }

    await expect(caller.votes.duel({ campaignId: votingCampaign.id })).rejects.toMatchObject({
      code: "TOO_MANY_REQUESTS",
    });
  });

  it("rejects extra playerId, rating, moderationState or side keys in input", async () => {
    const playerId = await rows.player();
    const liveCampaign = await rows.campaign({ status: "live" });
    const votingCampaign = await rows.campaign({ status: "voting" });
    const ad1 = await rows.ad(votingCampaign.id);
    const ad2 = await rows.ad(votingCampaign.id);
    const caller = callerAs(linked(playerId));

    const submit = caller.ads.submit as unknown as (
      input: Record<string, unknown>,
    ) => Promise<unknown>;
    const cast = caller.votes.cast as unknown as (
      input: Record<string, unknown>,
    ) => Promise<unknown>;

    await expect(
      submit({
        campaignId: liveCampaign.id,
        strokes: fakeStrokes(1),
        playerId: randomUUID(),
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });

    await expect(
      submit({
        campaignId: liveCampaign.id,
        strokes: fakeStrokes(1),
        mu: 99,
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });

    await expect(
      submit({
        campaignId: liveCampaign.id,
        strokes: fakeStrokes(1),
        moderationState: "approved",
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });

    await expect(
      cast({
        campaignId: votingCampaign.id,
        winnerId: ad1.id,
        loserId: ad2.id,
        winnerSide: "left",
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });

    await expect(
      cast({
        campaignId: votingCampaign.id,
        winnerId: ad1.id,
        loserId: ad2.id,
        side: "right",
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it("names the invalid seed field in the Zod issue path", async () => {
    const adminId = await rows.player();
    await grantStaffForTest(adminId);
    const caller = callerAs(adminUser(adminId));

    const cases: [string, SeedCampaignInput, PropertyKey[]][] = [
      [
        "endsAt before startsAt",
        validSeedInput({
          startsAt: "2026-12-05T00:00:00.000Z",
          endsAt: "2026-12-01T00:00:00.000Z",
          votingEndsAt: "2026-12-07T00:00:00.000Z",
        }),
        ["endsAt"],
      ],
      [
        "more places than slots",
        validSeedInput({
          slots: 1,
          prizes: {
            entryPoints: 50,
            places: [
              { place: 1, cosmeticId: "espresso-auger", points: null },
              { place: 2, cosmeticId: "spoke-pick", points: null },
            ],
          },
        }),
        ["prizes", "places"],
      ],
      [
        "link without requesterName",
        validSeedInput({ requesterName: null, link: "https://example.test" }),
        ["link"],
      ],
    ];

    for (const [label, body, expectedPath] of cases) {
      const err = (await caller.admin.seedCampaign(body).catch((e: unknown) => e)) as {
        code?: string;
        cause?: unknown;
      };
      expect(err.code, label).toBe("BAD_REQUEST");
      expect(err.cause, label).toBeInstanceOf(ZodError);
      const paths = (err.cause as ZodError).issues.map((issue) => issue.path);
      expect(paths, label).toContainEqual(expectedPath);
    }
  });

  it("raises contract app codes through the routers", async () => {
    const playerId = await rows.player();
    const adminId = await rows.player();
    await grantStaffForTest(adminId);
    const voterCaller = callerAs(linked(playerId));
    const adminCaller = callerAs(adminUser(adminId));

    const voting = await rows.campaign({ status: "voting" });
    const live = await rows.campaign({ status: "live" });

    const submitErr = await voterCaller.ads
      .submit({ campaignId: voting.id, strokes: fakeStrokes(1) })
      .catch((e: unknown) => e);
    expect(appCodeOf(submitErr)).toBe("request_not_open");

    const duelErr = await voterCaller.votes.duel({ campaignId: live.id }).catch((e: unknown) => e);
    expect(appCodeOf(duelErr)).toBe("request_not_open");

    const badImgErr = await adminCaller.admin
      .seedCampaign(
        validSeedInput({
          referenceImage: {
            base64: Buffer.from("<svg/>").toString("base64"),
            alt: "bad svg",
          },
        }),
      )
      .catch((e: unknown) => e);
    expect(appCodeOf(badImgErr)).toBe("reference_image_invalid");
  });

  it("a submit stores the session player id, not an input one", async () => {
    const sessionPlayerId = await rows.player();
    const liveCampaign = await rows.campaign({ status: "live" });
    const caller = callerAs(linked(sessionPlayerId));

    const res = await caller.ads.submit({
      campaignId: liveCampaign.id,
      strokes: fakeStrokes(3),
    });

    const [row] = await db.select().from(adEntries).where(eq(adEntries.id, res.adId));
    expect(row?.playerId).toBe(sessionPlayerId);
  });

  it("ads, votes and the Request admin routes are exactly these, with no claim, reward, prize or spend route", () => {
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
      "ads.view",
      "votes.cast",
      "votes.duel",
    ]);

    for (const p of procedures) {
      expect(p).not.toMatch(/claim|reward|prize|spend/i);
    }
  });

  it("admin lifecycle and moderation routes execute against services, match contract outputs and write audit rows", async () => {
    const adminId = await rows.player();
    await grantStaffForTest(adminId);
    const caller = callerAs(adminUser(adminId));

    const seeded = await caller.admin.seedCampaign(validSeedInput());
    rows.track(seeded.campaignId);
    expect(Object.keys(seeded)).toEqual(["campaignId"]);

    const live = await caller.admin.advanceCampaign({
      campaignId: seeded.campaignId,
      expectedStatus: "draft",
    });
    expect(live).toEqual({ campaignId: seeded.campaignId, status: "live" });

    const pendingAd = await rows.ad(seeded.campaignId, undefined, { moderationState: "pending" });
    await expect(caller.admin.approveAd({ adId: pendingAd.id })).resolves.toEqual({ ok: true });

    const pendingAd2 = await rows.ad(seeded.campaignId, undefined, { moderationState: "pending" });
    await expect(caller.admin.rejectAd({ adId: pendingAd2.id })).resolves.toEqual({ ok: true });

    const reportsBefore = await caller.admin.reviewReports();
    expect(Array.isArray(reportsBefore.items)).toBe(true);

    await expect(caller.admin.hideAd({ adId: pendingAd.id })).resolves.toEqual({ ok: true });

    const audits = await db
      .select({
        action: adminAudit.action,
        targetId: adminAudit.targetId,
        result: adminAudit.result,
      })
      .from(adminAudit)
      .where(eq(adminAudit.actorId, adminId));
    expect(audits).toEqual(
      expect.arrayContaining([
        { action: "request.create", targetId: seeded.campaignId, result: "ok" },
        { action: "request.advance", targetId: seeded.campaignId, result: "ok" },
        { action: "entry.approve", targetId: pendingAd.id, result: "ok" },
        { action: "entry.reject", targetId: pendingAd2.id, result: "ok" },
        { action: "entry.hide", targetId: pendingAd.id, result: "ok" },
      ]),
    );
  });

  it("admin.seedCampaign stores the ISO timestamps it is given", async () => {
    const adminId = await rows.player();
    await grantStaffForTest(adminId);
    const caller = callerAs(adminUser(adminId));

    const startsAt = new Date("2026-12-01T10:00:00.000Z");
    const endsAt = new Date("2026-12-05T18:30:00.000Z");
    const votingEndsAt = new Date("2026-12-07T23:59:59.000Z");

    const seeded = await caller.admin.seedCampaign(
      validSeedInput({
        startsAt: startsAt.toISOString(),
        endsAt: endsAt.toISOString(),
        votingEndsAt: votingEndsAt.toISOString(),
      }),
    );
    rows.track(seeded.campaignId);

    const [row] = await db.select().from(campaigns).where(eq(campaigns.id, seeded.campaignId));
    expect(row).toBeDefined();
    expect(row?.startsAt.getTime()).toBe(startsAt.getTime());
    expect(row?.endsAt.getTime()).toBe(endsAt.getTime());
    expect(row?.votingEndsAt.getTime()).toBe(votingEndsAt.getTime());
  });
});
