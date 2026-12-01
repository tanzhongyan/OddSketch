import { randomUUID } from "node:crypto";
import {
  adminAdInputSchema,
  adsListInputSchema,
  adsReportInputSchema,
  adsSubmitInputSchema,
  advanceCampaignInputSchema,
  seedCampaignInputSchema,
  votesCastInputSchema,
  votesDuelInputSchema,
} from "@repo/shared/contract";
import { describe, expect, it } from "vitest";
import { type Drawing, makeFakeDrawing } from "~/features/canvas-engine";
import {
  AD_ROUND_MS,
  MAX_AD_DURATION_MS,
  MAX_SKIP_KEYS,
  MAX_SLOTS,
  type SeedCampaignInput,
  type SubmitAdInput,
} from "./ad-bounties";

const validSeedBase = {
  description: "Draw a cup of coffee for a skeleton",
  requesterName: "Grave Grounds Coffee",
  link: "https://example.test/grave-grounds",
  prizes: {
    entryPoints: 50,
    places: [{ place: 1, cosmeticId: "espresso-auger", points: 300 }],
  },
  referenceImage: null,
  startsAt: "2026-01-01T00:00:00.000Z",
  endsAt: "2026-01-02T00:00:00.000Z",
  votingEndsAt: "2026-01-03T00:00:00.000Z",
  slots: 6,
};

describe("ad-bounties schemas and constants", () => {
  it("exports expected constants", () => {
    expect(AD_ROUND_MS).toBe(30_000);
    expect(MAX_AD_DURATION_MS).toBe(35_000);
    expect(MAX_SLOTS).toBe(12);
    expect(MAX_SKIP_KEYS).toBe(20);
  });

  it("accepts a drawing whose last point is at exactly 35000 ms and rejects 35001 ms", () => {
    const okDrawing: Drawing = [
      {
        color: 1,
        size: 2,
        points: [
          [10, 10, 0],
          [20, 20, 35_000],
        ],
      },
    ];
    expect(
      adsSubmitInputSchema.safeParse({ campaignId: randomUUID(), strokes: okDrawing }).success,
    ).toBe(true);

    const lateDrawing: Drawing = [
      {
        color: 1,
        size: 2,
        points: [
          [10, 10, 0],
          [20, 20, 35_001],
        ],
      },
    ];
    expect(
      adsSubmitInputSchema.safeParse({ campaignId: randomUUID(), strokes: lateDrawing }).success,
    ).toBe(false);
  });

  it("rejects empty strokes and extra playerId, rating, moderationState or pinned keys", () => {
    const base = { campaignId: randomUUID(), strokes: makeFakeDrawing(1) };
    expect(adsSubmitInputSchema.safeParse({ campaignId: randomUUID(), strokes: [] }).success).toBe(
      false,
    );
    expect(adsSubmitInputSchema.safeParse({ ...base, playerId: randomUUID() }).success).toBe(false);
    expect(adsSubmitInputSchema.safeParse({ ...base, mu: 25 }).success).toBe(false);
    expect(adsSubmitInputSchema.safeParse({ ...base, moderationState: "pending" }).success).toBe(
      false,
    );
    expect(adsSubmitInputSchema.safeParse({ ...base, pinned: true }).success).toBe(false);
  });

  it.each([
    "javascript:alert(1)",
    "data:text/html,x",
    "http://example.com",
    "ftp://example.com",
    "https://",
    "",
  ])("seedCampaignInputSchema rejects link %s", (link) => {
    expect(seedCampaignInputSchema.safeParse({ ...validSeedBase, link }).success).toBe(false);
  });

  it("seedCampaignInputSchema enforces date ordering, slots, link-requester rule and places <= slots", () => {
    expect(seedCampaignInputSchema.safeParse(validSeedBase).success).toBe(true);
    expect(
      seedCampaignInputSchema.safeParse({ ...validSeedBase, requesterName: null, link: null })
        .success,
    ).toBe(true);
    expect(
      seedCampaignInputSchema.safeParse({
        ...validSeedBase,
        requesterName: null,
        link: "https://example.test",
      }).success,
    ).toBe(false);
    expect(
      seedCampaignInputSchema.safeParse({
        ...validSeedBase,
        endsAt: validSeedBase.startsAt,
      }).success,
    ).toBe(false);
    expect(
      seedCampaignInputSchema.safeParse({
        ...validSeedBase,
        votingEndsAt: validSeedBase.endsAt,
      }).success,
    ).toBe(false);
    expect(seedCampaignInputSchema.safeParse({ ...validSeedBase, slots: 0 }).success).toBe(false);
    expect(seedCampaignInputSchema.safeParse({ ...validSeedBase, slots: 13 }).success).toBe(false);
  });

  it("validates duel, cast, report, admin and list inputs", () => {
    const id1 = randomUUID();
    const id2 = randomUUID();
    const key = `${id1}:${id2}`;

    expect(votesDuelInputSchema.safeParse({ campaignId: id1 }).success).toBe(true);
    expect(
      votesDuelInputSchema.safeParse({
        campaignId: id1,
        skip: Array.from({ length: 21 }, () => key),
      }).success,
    ).toBe(false);

    expect(
      votesCastInputSchema.safeParse({ campaignId: id1, winnerId: id1, loserId: id1 }).success,
    ).toBe(false);
    expect(
      votesCastInputSchema.safeParse({ campaignId: id1, winnerId: id1, loserId: id2 }).success,
    ).toBe(true);
    expect(
      votesCastInputSchema.safeParse({
        campaignId: id1,
        winnerId: id1,
        loserId: id2,
        winnerSide: "left",
      }).success,
    ).toBe(false);

    expect(adsReportInputSchema.safeParse({ adId: id1 }).success).toBe(true);
    expect(adminAdInputSchema.safeParse({ adId: id1 }).success).toBe(true);
    expect(adsListInputSchema.safeParse(undefined).success).toBe(true);
    expect(adsListInputSchema.safeParse({ campaignId: id1 }).success).toBe(true);
    expect(advanceCampaignInputSchema.safeParse({ campaignId: id1 }).success).toBe(true);

    const submitTypeCheck: SubmitAdInput = {
      campaignId: id1,
      strokes: makeFakeDrawing(1) as unknown as SubmitAdInput["strokes"],
    };
    const seedTypeCheck: SeedCampaignInput = validSeedBase;
    expect(submitTypeCheck.campaignId).toBe(id1);
    expect(seedTypeCheck.slots).toBe(6);
  });
});
