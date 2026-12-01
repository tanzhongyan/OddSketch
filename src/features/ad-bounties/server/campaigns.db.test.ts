import { randomUUID } from "node:crypto";
import {
  ONE_SIDED_MIN_VOTES,
  type SeedCampaignInput,
  VOTE_POINTS,
  VOTE_POINTS_DAILY_MAX,
} from "@repo/shared/contract";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import fc from "fast-check";
import { afterEach, describe, expect, it, vi } from "vitest";
import { balanceOf, earnPlayPoints } from "~/features/points";
import { appCodeOf } from "~/server/api/app-error";
import { db } from "~/server/db";
import {
  adEntries,
  campaignImages,
  campaignPlaces,
  campaigns,
  inventory,
  pointsLedger,
  votes,
} from "~/server/db/schema";
import { canonicalPair, duelSides } from "../lib/pairing";
import { replayVotes } from "../lib/ratings";
import { requestRows } from "../testing/db-fixtures";
import { pngHeader } from "../testing/image-headers";
import { advanceCampaign, closeCampaign, runCampaignTransitions, seedCampaign } from "./campaigns";

const rows = requestRows();
afterEach(async () => {
  vi.restoreAllMocks();
  await rows.cleanup();
});

type ModerateImage = (image: {
  bytes: Uint8Array;
  contentType: string;
}) => Promise<"clean" | "flagged">;

const clean = vi.fn<ModerateImage>(async () => "clean");
const base64Of = (bytes: Uint8Array) => Buffer.from(bytes).toString("base64");
const input = (extra: Partial<SeedCampaignInput> = {}): SeedCampaignInput => ({
  description: "Draw a cup of coffee for a skeleton",
  requesterName: "Grave Grounds Coffee",
  link: "https://example.com/grave-grounds",
  prizes: {
    entryPoints: 50,
    places: [
      { place: 1, cosmeticId: "espresso-auger", points: 300 },
      { place: 2, cosmeticId: "espresso-auger", points: null },
    ],
  },
  referenceImage: { base64: base64Of(pngHeader(400, 300)), alt: "A cup with a bone handle" },
  startsAt: "2026-11-20T00:00:00.000Z",
  endsAt: "2026-11-21T00:00:00.000Z",
  votingEndsAt: "2026-11-23T00:00:00.000Z",
  slots: 4,
  ...extra,
});
const seed = async (body: SeedCampaignInput, moderateImage: ModerateImage = clean) => {
  const result = await seedCampaign(db, body, { moderateImage });
  rows.track(result.campaignId);
  return result;
};
const counts = async () => {
  const [row] = await db.execute<{ c: number; p: number; i: number }>(sql`
    select (select count(*)::int from campaigns) as c,
           (select count(*)::int from campaign_places) as p,
           (select count(*)::int from campaign_images) as i
  `);
  return row;
};

describe("seedCampaign", () => {
  it("stores a draft Request with its places and picture", async () => {
    const { campaignId } = await seed(input());
    const [stored] = await db.select().from(campaigns).where(eq(campaigns.id, campaignId));
    expect(stored).toMatchObject({
      status: "draft",
      description: "Draw a cup of coffee for a skeleton",
      requesterName: "Grave Grounds Coffee",
      entryPoints: 50,
      slots: 4,
    });
    const places = await db
      .select()
      .from(campaignPlaces)
      .where(eq(campaignPlaces.campaignId, campaignId))
      .orderBy(campaignPlaces.place);
    expect(places.map((p) => [p.place, p.cosmeticId, p.points])).toEqual([
      [1, "espresso-auger", 300],
      [2, "espresso-auger", null],
    ]);
    const [image] = await db
      .select()
      .from(campaignImages)
      .where(eq(campaignImages.campaignId, campaignId));
    expect(image?.contentType).toBe("image/png");
    expect(image?.altText).toBe("A cup with a bone handle");
    expect([...(image?.bytes ?? [])]).toEqual([...pngHeader(400, 300)]);
    expect(clean).toHaveBeenCalledWith({ bytes: expect.any(Uint8Array), contentType: "image/png" });
  });

  it("stores a team Request with no requester and no picture without calling moderation", async () => {
    const moderate = vi.fn(async () => "clean" as const);
    const { campaignId } = await seed(
      input({ requesterName: null, link: null, referenceImage: null }),
      moderate,
    );
    const [stored] = await db.select().from(campaigns).where(eq(campaigns.id, campaignId));
    expect(stored?.requesterName).toBeNull();
    expect(stored?.link).toBeNull();
    expect(moderate).not.toHaveBeenCalled();
  });

  const failures: [string, SeedCampaignInput, ModerateImage, string][] = [
    [
      "an SVG picture",
      input({ referenceImage: { base64: base64Of(new TextEncoder().encode("<svg/>")), alt: "x" } }),
      clean,
      "reference_image_invalid",
    ],
    [
      "a picture 1025 px wide",
      input({ referenceImage: { base64: base64Of(pngHeader(1025, 10)), alt: "x" } }),
      clean,
      "reference_image_invalid",
    ],
    [
      "base64 that is not base64",
      input({ referenceImage: { base64: "%%%%", alt: "x" } }),
      clean,
      "reference_image_invalid",
    ],
    ["a flagged picture", input(), vi.fn(async () => "flagged" as const), "moderation_flagged"],
    [
      "a moderation timeout",
      input(),
      vi.fn(async () => {
        throw new Error("timeout");
      }),
      "moderation_unavailable",
    ],
  ];

  it.each(failures)("rejects %s with its app code", async (_name, body, moderate, code) => {
    const error = await seed(body, moderate).catch((e: unknown) => e);
    expect(appCodeOf(error)).toBe(code);
  });

  it("says a flagged picture was flagged", async () => {
    const error = await seed(
      input(),
      vi.fn(async () => "flagged" as const),
    ).catch((e: unknown) => e);
    expect((error as Error).message).toBe("That picture was flagged by moderation");
  });

  it("rejects a place cosmetic outside the catalogue with BAD_REQUEST", async () => {
    const body = input({
      prizes: {
        entryPoints: 0,
        places: [{ place: 1, cosmeticId: "no-such-cosmetic", points: null }],
      },
    });
    await expect(seed(body)).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it("P17: a rejected Request leaves no campaigns, places or picture rows", async () => {
    const before = await counts();
    await fc.assert(
      fc.asyncProperty(
        fc.constantFrom(...failures.map(([, body, moderate]) => ({ body, moderate }))),
        fc.boolean(),
        async ({ body, moderate }, badCosmetic) => {
          const withCosmetic = badCosmetic
            ? {
                ...input(),
                prizes: {
                  entryPoints: 10,
                  places: [{ place: 1, cosmeticId: "nope", points: null }],
                },
              }
            : body;
          await seed(withCosmetic, badCosmetic ? clean : moderate).catch(() => undefined);
          expect(await counts()).toEqual(before);
        },
      ),
      { numRuns: 25 },
    );
  });
});

/** Helper: seeds a voting Request with `adCount` entries where each entry beats every lower-indexed entry in `votersPerPair` honest votes. */
async function seedRankedVotingRequest(options: {
  slots: number;
  places: { cosmeticId?: string; points?: number | null }[];
  adCount: number;
  votersPerPair: number;
}) {
  const campaign = await rows.campaign(
    { status: "voting", slots: options.slots },
    { places: options.places },
  );
  const entries = [];
  for (let i = 0; i < options.adCount; i += 1) {
    entries.push(
      await rows.ad(campaign.id, undefined, {
        createdAt: new Date(Date.UTC(2026, 0, 1, 0, i)),
      }),
    );
  }
  const voters: string[] = [];
  for (let v = 0; v < options.votersPerPair; v += 1) {
    voters.push(await rows.player());
  }
  const votePayloads: (typeof votes.$inferInsert)[] = [];
  for (const voterId of voters) {
    for (let i = 0; i < entries.length; i += 1) {
      for (let j = i + 1; j < entries.length; j += 1) {
        const winner = entries[i];
        const loser = entries[j];
        if (!winner || !loser) continue;
        const { low, high } = canonicalPair(winner.id, loser.id);
        // Alternate sides so voters are never one-sided
        const side: "left" | "right" = (i + j) % 2 === 0 ? "left" : "right";
        votePayloads.push({
          campaignId: campaign.id,
          voterId,
          adLowId: low,
          adHighId: high,
          winnerId: winner.id,
          winnerSide: side,
        });
      }
    }
  }
  const insertedVotes =
    votePayloads.length > 0
      ? await db.insert(votes).values(votePayloads).returning({
          id: votes.id,
          winnerId: votes.winnerId,
          adLowId: votes.adLowId,
          adHighId: votes.adHighId,
          voterId: votes.voterId,
        })
      : [];
  const storedVotes = insertedVotes.map((row) => ({
    id: row.id,
    winnerId: row.winnerId,
    loserId: row.winnerId === row.adLowId ? row.adHighId : row.adLowId,
    voterId: row.voterId,
  }));
  return { campaign, entries, voters, storedVotes };
}

describe("closeCampaign", () => {
  it("replays counted votes, stores final mu/sigma, pins top slots, grants cosmetics, pays place and vote points, and sets pinned", async () => {
    // 5 entries -> 4 opponents each; 3 voters voting all 10 pairs -> 12 duels per entry (>= VOTE_MIN_DUELS)
    const { campaign, entries, voters, storedVotes } = await seedRankedVotingRequest({
      slots: 3,
      places: [
        { cosmeticId: "espresso-auger", points: 300 },
        { cosmeticId: "spoke-pick", points: null },
      ],
      adCount: 5,
      votersPerPair: 3,
    });
    // Also add one entry below VOTE_MIN_DUELS (0 votes) to ensure it is not pinned
    const unrankedEntry = await rows.ad(campaign.id);

    const result = await db.transaction((tx) => closeCampaign(tx, campaign.id));
    expect(result).toEqual({ pinned: 3 });

    const [updatedCampaign] = await db
      .select({ status: campaigns.status })
      .from(campaigns)
      .where(eq(campaigns.id, campaign.id));
    expect(updatedCampaign?.status).toBe("pinned");

    // Replayed ratings match stored mu/sigma
    const allEntryIds = [...entries.map((e) => e.id), unrankedEntry.id];
    const expectedRatings = replayVotes(allEntryIds, storedVotes, campaign.id);
    const storedEntries = await db
      .select()
      .from(adEntries)
      .where(eq(adEntries.campaignId, campaign.id));

    for (const stored of storedEntries) {
      const expected = expectedRatings.get(stored.id);
      expect(expected).toBeDefined();
      if (expected) {
        expect(stored.mu).toBeCloseTo(expected.mu, 10);
        expect(stored.sigma).toBeCloseTo(expected.sigma, 10);
      }
    }

    const pinnedEntries = storedEntries
      .filter((e) => e.pinned)
      .sort((a, b) => (a.pinRank ?? 0) - (b.pinRank ?? 0));
    expect(pinnedEntries.map((e) => [e.id, e.pinRank, e.place])).toEqual([
      [entries[0]?.id, 1, 1],
      [entries[1]?.id, 2, 2],
      [entries[2]?.id, 3, null],
    ]);

    const unpinnedIds = storedEntries.filter((e) => !e.pinned).map((e) => e.id);
    expect(unpinnedIds.sort()).toEqual(
      [entries[3]?.id, entries[4]?.id, unrankedEntry.id].filter(Boolean).sort(),
    );

    // Inventory rows for placed winners with source "campaign"
    const p1 = entries[0];
    const p2 = entries[1];
    const p3 = entries[2];
    if (!p1 || !p2 || !p3) throw new Error("expected 3 entries");

    const invRows = await db
      .select({
        playerId: inventory.playerId,
        cosmeticId: inventory.cosmeticId,
        source: inventory.source,
      })
      .from(inventory)
      .where(inArray(inventory.playerId, [p1.playerId, p2.playerId, p3.playerId]));
    expect(invRows.sort((a, b) => a.cosmeticId.localeCompare(b.cosmeticId))).toEqual([
      { playerId: p1.playerId, cosmeticId: "espresso-auger", source: "campaign" },
      { playerId: p2.playerId, cosmeticId: "spoke-pick", source: "campaign" },
    ]);

    // Place points: place 1 gets 300 with ad_place and refKey = adId; place 2 has null points -> no ledger row
    const p1Ledger = await db
      .select({
        delta: pointsLedger.delta,
        reason: pointsLedger.reason,
        refKey: pointsLedger.refKey,
      })
      .from(pointsLedger)
      .where(eq(pointsLedger.playerId, p1.playerId));
    expect(p1Ledger).toEqual([{ delta: 300, reason: "ad_place", refKey: p1.id }]);
    expect(await balanceOf(db, p2.playerId)).toBe(0);
    expect(await balanceOf(db, p3.playerId)).toBe(0);

    // Vote points: each of the 3 voters cast 10 counted votes -> 20 points each
    for (const voterId of voters) {
      const vLedger = await db
        .select({
          delta: pointsLedger.delta,
          reason: pointsLedger.reason,
          refKey: pointsLedger.refKey,
        })
        .from(pointsLedger)
        .where(eq(pointsLedger.playerId, voterId));
      expect(vLedger).toEqual([
        { delta: 10 * VOTE_POINTS, reason: "ad_vote", refKey: campaign.id },
      ]);
    }
  });

  it("ends pinned with nothing pinned and no prize when no drawing reaches VOTE_MIN_DUELS", async () => {
    const campaign = await rows.campaign(
      { status: "voting", slots: 3 },
      { places: [{ cosmeticId: "espresso-auger", points: 300 }] },
    );
    const ad1 = await rows.ad(campaign.id);
    const ad2 = await rows.ad(campaign.id);
    // Only 1 vote (below VOTE_MIN_DUELS)
    const voter = await rows.player();
    await rows.vote(campaign.id, voter, ad1.id, ad2.id);

    const result = await db.transaction((tx) => closeCampaign(tx, campaign.id));
    expect(result).toEqual({ pinned: 0 });

    const [updated] = await db
      .select({ status: campaigns.status })
      .from(campaigns)
      .where(eq(campaigns.id, campaign.id));
    expect(updated?.status).toBe("pinned");

    const entries = await db.select().from(adEntries).where(eq(adEntries.campaignId, campaign.id));
    expect(entries.every((e) => !e.pinned && e.pinRank === null && e.place === null)).toBe(true);
    expect(await balanceOf(db, ad1.playerId)).toBe(0);
    expect(await balanceOf(db, ad2.playerId)).toBe(0);
    const inv = await db
      .select()
      .from(inventory)
      .where(inArray(inventory.playerId, [ad1.playerId, ad2.playerId]));
    expect(inv).toEqual([]);
    // The 1 honest vote still pays VOTE_POINTS
    expect(await balanceOf(db, voter)).toBe(VOTE_POINTS);
  });

  it("does not let votes against a hidden entry push an approved drawing over VOTE_MIN_DUELS", async () => {
    const campaign = await rows.campaign({ status: "voting", slots: 2 });
    const approvedA = await rows.ad(campaign.id);
    const approvedB = await rows.ad(campaign.id);
    const hiddenAd = await rows.ad(campaign.id, undefined, { moderationState: "hidden" });
    const voters = await Promise.all(Array.from({ length: 12 }, () => rows.player()));

    // 10 votes between approvedA and hiddenAd (should not count toward approvedA's duels), plus 2 between A and B
    for (let i = 0; i < 10; i += 1) {
      const voter = voters[i] as string;
      await rows.vote(
        campaign.id,
        voter,
        approvedA.id,
        hiddenAd.id,
        i % 2 === 0 ? "left" : "right",
      );
    }
    for (let i = 0; i < 2; i += 1) {
      const voter = voters[i] as string;
      await rows.vote(
        campaign.id,
        voter,
        approvedA.id,
        approvedB.id,
        i % 2 === 0 ? "left" : "right",
      );
    }

    const result = await db.transaction((tx) => closeCampaign(tx, campaign.id));
    expect(result).toEqual({ pinned: 0 });
  });

  it("pays a voter with 5 counted votes 10 points, pays a one-sided voter nothing, and caps daily vote points at 40", async () => {
    const campaign = await rows.campaign({ status: "voting", slots: 2 });
    // 6 entries -> 15 pairs
    const entries = await Promise.all(Array.from({ length: 6 }, () => rows.ad(campaign.id)));

    const fiveVoteVoter = await rows.player();
    const oneSidedVoter = await rows.player();
    const nearCapVoter = await rows.player();

    // Give nearCapVoter 36 ad_vote points earlier today
    await db.transaction((tx) =>
      earnPlayPoints(tx, {
        playerId: nearCapVoter,
        source: "ad_vote",
        amount: VOTE_POINTS_DAILY_MAX - 4,
        refKey: randomUUID(),
      }),
    );

    const pairs: [string, string][] = [];
    for (let i = 0; i < entries.length; i += 1) {
      for (let j = i + 1; j < entries.length; j += 1) {
        const a = entries[i];
        const b = entries[j];
        if (a && b) pairs.push([a.id, b.id]);
      }
    }

    // fiveVoteVoter casts 5 honest votes (mixed sides) -> expects 5 * 2 = 10 points
    for (let k = 0; k < 5; k += 1) {
      const pair = pairs[k];
      if (!pair) continue;
      await rows.vote(campaign.id, fiveVoteVoter, pair[0], pair[1], k % 2 === 0 ? "left" : "right");
    }

    // oneSidedVoter casts ONE_SIDED_MIN_VOTES (10) all-left votes -> expects 0 points and NO ledger row
    for (let k = 0; k < ONE_SIDED_MIN_VOTES; k += 1) {
      const pair = pairs[k];
      if (!pair) continue;
      const sides = duelSides(oneSidedVoter, pair[0], pair[1]);
      await rows.vote(campaign.id, oneSidedVoter, sides.left, sides.right, "left");
    }

    // nearCapVoter casts 5 honest votes (10 pts requested, only 4 left under VOTE_POINTS_DAILY_MAX)
    for (let k = 0; k < 5; k += 1) {
      const pair = pairs[k];
      if (!pair) continue;
      await rows.vote(campaign.id, nearCapVoter, pair[0], pair[1], k % 2 === 0 ? "left" : "right");
    }

    await db.transaction((tx) => closeCampaign(tx, campaign.id));

    expect(await balanceOf(db, fiveVoteVoter)).toBe(10);
    expect(await balanceOf(db, oneSidedVoter)).toBe(0);
    const oneSidedRows = await db
      .select()
      .from(pointsLedger)
      .where(eq(pointsLedger.playerId, oneSidedVoter));
    expect(oneSidedRows).toEqual([]);

    expect(await balanceOf(db, nearCapVoter)).toBe(VOTE_POINTS_DAILY_MAX);
    const nearCapCampaignRow = await db
      .select({ delta: pointsLedger.delta, reason: pointsLedger.reason })
      .from(pointsLedger)
      .where(and(eq(pointsLedger.playerId, nearCapVoter), eq(pointsLedger.refKey, campaign.id)));
    expect(nearCapCampaignRow).toEqual([{ delta: 4, reason: "ad_vote" }]);
  });

  it("leaves status voting with nothing pinned and no prize paid when a failure happens midway", async () => {
    const { campaign, entries, voters } = await seedRankedVotingRequest({
      slots: 2,
      places: [{ cosmeticId: "espresso-auger", points: 250 }],
      adCount: 4,
      votersPerPair: 4,
    });

    await expect(
      db.transaction(async (tx) => {
        await closeCampaign(tx, campaign.id);
        throw new Error("midway crash");
      }),
    ).rejects.toThrow("midway crash");

    const [stored] = await db
      .select({ status: campaigns.status })
      .from(campaigns)
      .where(eq(campaigns.id, campaign.id));
    expect(stored?.status).toBe("voting");

    const storedEntries = await db
      .select({ pinned: adEntries.pinned, pinRank: adEntries.pinRank, place: adEntries.place })
      .from(adEntries)
      .where(eq(adEntries.campaignId, campaign.id));
    expect(storedEntries.every((e) => !e.pinned && e.pinRank === null && e.place === null)).toBe(
      true,
    );

    const allPlayers = [...entries.map((e) => e.playerId), ...voters];
    const invRows = await db
      .select()
      .from(inventory)
      .where(inArray(inventory.playerId, allPlayers));
    expect(invRows).toEqual([]);
    const ledgerRows = await db
      .select()
      .from(pointsLedger)
      .where(inArray(pointsLedger.playerId, allPlayers));
    expect(ledgerRows).toEqual([]);
  });

  it("P13: running closeCampaign 1 to 4 times leaves the same pins and places and pays each prize and voter once", async () => {
    await fc.assert(
      fc.asyncProperty(fc.integer({ min: 1, max: 4 }), async (runs) => {
        // 4 entries -> 3 opponents each; 4 voters voting all 6 pairs -> 12 duels each (>= VOTE_MIN_DUELS)
        const { campaign, entries, voters } = await seedRankedVotingRequest({
          slots: 3,
          places: [
            { cosmeticId: "espresso-auger", points: 200 },
            { cosmeticId: "spoke-pick", points: null },
          ],
          adCount: 4,
          votersPerPair: 4,
        });

        let snapshot: {
          id: string;
          pinned: boolean;
          pinRank: number | null;
          place: number | null;
        }[] = [];

        for (let run = 0; run < runs; run += 1) {
          await db.transaction((tx) => closeCampaign(tx, campaign.id));
          const current = await db
            .select({
              id: adEntries.id,
              pinned: adEntries.pinned,
              pinRank: adEntries.pinRank,
              place: adEntries.place,
            })
            .from(adEntries)
            .where(eq(adEntries.campaignId, campaign.id))
            .orderBy(asc(adEntries.id));
          if (run === 0) {
            snapshot = current;
          } else {
            expect(current).toEqual(snapshot);
          }
        }

        const p1 = entries[0];
        const p2 = entries[1];
        if (!p1 || !p2) throw new Error("expected 2 entries");

        // Each placed artist has exactly 1 inventory row
        for (const placed of [p1, p2]) {
          const inv = await db
            .select()
            .from(inventory)
            .where(eq(inventory.playerId, placed.playerId));
          expect(inv).toHaveLength(1);
        }

        // Paid place 1 has exactly 1 ad_place row; unpaid place 2 has 0
        const p1PlaceRows = await db
          .select()
          .from(pointsLedger)
          .where(and(eq(pointsLedger.playerId, p1.playerId), eq(pointsLedger.reason, "ad_place")));
        expect(p1PlaceRows).toHaveLength(1);
        expect(p1PlaceRows[0]?.delta).toBe(200);

        const p2PlaceRows = await db
          .select()
          .from(pointsLedger)
          .where(and(eq(pointsLedger.playerId, p2.playerId), eq(pointsLedger.reason, "ad_place")));
        expect(p2PlaceRows).toHaveLength(0);

        // Each voter with counted votes has 1 ad_vote row of at most VOTE_POINTS * 6
        for (const voterId of voters) {
          const vRows = await db
            .select()
            .from(pointsLedger)
            .where(and(eq(pointsLedger.playerId, voterId), eq(pointsLedger.reason, "ad_vote")));
          expect(vRows).toHaveLength(1);
          expect(vRows[0]?.delta).toBeLessThanOrEqual(VOTE_POINTS * 6);
          expect(vRows[0]?.delta).toBeGreaterThan(0);
        }

        await rows.cleanup();
      }),
      { numRuns: 25 },
    );
  }, 30_000);
});

describe("advanceCampaign and runCampaignTransitions", () => {
  it("advanceCampaign moves draft -> live -> voting -> pinned one step at a time, honours expectedStatus and rejects pinned", async () => {
    const campaign = await rows.campaign({ status: "draft" });

    // Mismatched expectedStatus changes nothing and returns stored status
    await expect(advanceCampaign(db, campaign.id, "live")).resolves.toBe("draft");

    await expect(advanceCampaign(db, campaign.id, "draft")).resolves.toBe("live");
    await expect(advanceCampaign(db, campaign.id, "live")).resolves.toBe("voting");
    await expect(advanceCampaign(db, campaign.id, "voting")).resolves.toBe("pinned");
    await expect(advanceCampaign(db, campaign.id)).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(advanceCampaign(db, randomUUID())).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("runCampaignTransitions never publishes drafts, advances live and voting past their end times, and is idempotent", async () => {
    const startsAt = new Date("2026-01-01T00:00:00Z");
    const endsAt = new Date("2026-01-02T00:00:00Z");
    const votingEndsAt = new Date("2026-01-03T00:00:00Z");

    const draft = await rows.campaign({ status: "draft", startsAt, endsAt, votingEndsAt });
    const live = await rows.campaign({ status: "live", startsAt, endsAt, votingEndsAt });
    const voting = await rows.campaign({ status: "voting", startsAt, endsAt, votingEndsAt });

    const first = await runCampaignTransitions(db, new Date("2026-01-02T12:00:00Z"));
    expect(first.failures).toEqual([]);
    expect(first.advanced).toBeGreaterThanOrEqual(1);

    const statusOf = async (id: string) =>
      (await db.select({ status: campaigns.status }).from(campaigns).where(eq(campaigns.id, id)))[0]
        ?.status;

    expect(await statusOf(draft.id)).toBe("draft");
    expect(await statusOf(live.id)).toBe("voting");
    expect(await statusOf(voting.id)).toBe("voting");

    // Past votingEndsAt: both live (now voting) and voting close to pinned; draft stays draft
    const second = await runCampaignTransitions(db, new Date("2026-01-04T00:00:00Z"));
    expect(second.failures).toEqual([]);
    expect(await statusOf(draft.id)).toBe("draft");
    expect(await statusOf(live.id)).toBe("pinned");
    expect(await statusOf(voting.id)).toBe("pinned");

    // Running again changes nothing
    const third = await runCampaignTransitions(db, new Date("2026-01-04T00:00:00Z"));
    expect(third).toEqual({ advanced: 0, failures: [] });
  });
});
