import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { type Drawing, makeFakeDrawing } from "~/features/canvas-engine";
import type {
  BillboardAd,
  BillboardCampaign,
  BillboardResult,
  Duel,
  DuelAd,
  ReportedAd,
  SubmitAdResult,
} from "../types";
import {
  AD_ROUND_MS,
  adminAdInput,
  advanceCampaignInput,
  castVoteInput,
  duelInput,
  listAdsInput,
  MAX_AD_DURATION_MS,
  MAX_SKIP_KEYS,
  MAX_SLOTS,
  reportAdInput,
  type SeedCampaignInput,
  type SubmitAdInput,
  seedCampaignInput,
  submitAdInput,
} from "./ad-bounties";

describe("ad-bounties schemas and types", () => {
  it("exports expected constants", () => {
    expect(AD_ROUND_MS).toBe(30_000);
    expect(MAX_AD_DURATION_MS).toBe(35_000);
    expect(MAX_SLOTS).toBe(12);
    expect(MAX_SKIP_KEYS).toBe(20);
  });

  it("accepts a drawing whose last point is at exactly 35000 ms", () => {
    const drawing: Drawing = [
      {
        color: 1,
        size: 2,
        points: [
          [10, 10, 0],
          [20, 20, 35_000],
        ],
      },
    ];
    const result = submitAdInput.safeParse({
      campaignId: randomUUID(),
      strokes: drawing,
    });
    expect(result.success).toBe(true);
  });

  it("rejects 35001 ms", () => {
    const drawing: Drawing = [
      {
        color: 1,
        size: 2,
        points: [
          [10, 10, 0],
          [20, 20, 35_001],
        ],
      },
    ];
    const result = submitAdInput.safeParse({
      campaignId: randomUUID(),
      strokes: drawing,
    });
    expect(result.success).toBe(false);
  });

  it("rejects [] and a drawing whose only stroke has no points", () => {
    expect(
      submitAdInput.safeParse({
        campaignId: randomUUID(),
        strokes: [],
      }).success,
    ).toBe(false);

    expect(
      submitAdInput.safeParse({
        campaignId: randomUUID(),
        strokes: [{ color: 1, size: 2, points: [] }],
      }).success,
    ).toBe(false);
  });

  it("rejects an extra playerId, elo, moderationState or pinned key", () => {
    const base = {
      campaignId: randomUUID(),
      strokes: makeFakeDrawing(1),
    };
    expect(
      submitAdInput.safeParse({
        ...base,
        playerId: randomUUID(),
      }).success,
    ).toBe(false);
    expect(submitAdInput.safeParse({ ...base, elo: 1000 }).success).toBe(false);
    expect(submitAdInput.safeParse({ ...base, moderationState: "pending" }).success).toBe(false);
    expect(submitAdInput.safeParse({ ...base, pinned: true }).success).toBe(false);
  });

  it("rejects a non-uuid campaignId", () => {
    expect(
      submitAdInput.safeParse({
        campaignId: "not-a-uuid",
        strokes: makeFakeDrawing(1),
      }).success,
    ).toBe(false);
  });

  it.each([
    "javascript:alert(1)",
    "data:text/html,x",
    "http://example.com",
    "https://",
    " https://x.test",
    "",
  ])("seedCampaignInput rejects link %s", (link) => {
    const validSeed = {
      brand: "Brand",
      brief: "Brief",
      link,
      prize: "$100",
      startsAt: new Date("2026-01-01T00:00:00Z"),
      endsAt: new Date("2026-01-02T00:00:00Z"),
      votingEndsAt: new Date("2026-01-03T00:00:00Z"),
      slots: 6,
    };
    expect(seedCampaignInput.safeParse(validSeed).success).toBe(false);
  });

  it("accepts https://brand.test/path?x=1", () => {
    const validSeed = {
      brand: "Brand",
      brief: "Brief",
      link: "https://brand.test/path?x=1",
      prize: "$100",
      startsAt: new Date("2026-01-01T00:00:00Z"),
      endsAt: new Date("2026-01-02T00:00:00Z"),
      votingEndsAt: new Date("2026-01-03T00:00:00Z"),
      slots: 6,
    };
    expect(seedCampaignInput.safeParse(validSeed).success).toBe(true);
  });

  it("rejects an empty or whitespace-only brand and brief", () => {
    const base = {
      brand: "Brand",
      brief: "Brief",
      link: "https://brand.test",
      prize: "$100",
      startsAt: new Date("2026-01-01T00:00:00Z"),
      endsAt: new Date("2026-01-02T00:00:00Z"),
      votingEndsAt: new Date("2026-01-03T00:00:00Z"),
      slots: 6,
    };
    expect(seedCampaignInput.safeParse({ ...base, brand: "" }).success).toBe(false);
    expect(seedCampaignInput.safeParse({ ...base, brand: "   " }).success).toBe(false);
    expect(seedCampaignInput.safeParse({ ...base, brief: "" }).success).toBe(false);
    expect(seedCampaignInput.safeParse({ ...base, brief: "   " }).success).toBe(false);
  });

  it("rejects endsAt not after startsAt, and votingEndsAt not after endsAt", () => {
    const base = {
      brand: "Brand",
      brief: "Brief",
      link: "https://brand.test",
      prize: "$100",
      startsAt: new Date("2026-01-02T00:00:00Z"),
      endsAt: new Date("2026-01-03T00:00:00Z"),
      votingEndsAt: new Date("2026-01-04T00:00:00Z"),
      slots: 6,
    };

    expect(
      seedCampaignInput.safeParse({
        ...base,
        endsAt: new Date("2026-01-02T00:00:00Z"),
      }).success,
    ).toBe(false);
    expect(
      seedCampaignInput.safeParse({
        ...base,
        endsAt: new Date("2026-01-01T00:00:00Z"),
      }).success,
    ).toBe(false);

    expect(
      seedCampaignInput.safeParse({
        ...base,
        votingEndsAt: new Date("2026-01-03T00:00:00Z"),
      }).success,
    ).toBe(false);
    expect(
      seedCampaignInput.safeParse({
        ...base,
        votingEndsAt: new Date("2026-01-02T12:00:00Z"),
      }).success,
    ).toBe(false);
  });

  it("rejects slots 0 and 13 and accepts 1 and 12", () => {
    const base = {
      brand: "Brand",
      brief: "Brief",
      link: "https://brand.test",
      prize: "$100",
      startsAt: new Date("2026-01-01T00:00:00Z"),
      endsAt: new Date("2026-01-02T00:00:00Z"),
      votingEndsAt: new Date("2026-01-03T00:00:00Z"),
    };
    expect(seedCampaignInput.safeParse({ ...base, slots: 0 }).success).toBe(false);
    expect(seedCampaignInput.safeParse({ ...base, slots: 13 }).success).toBe(false);
    expect(seedCampaignInput.safeParse({ ...base, slots: 1 }).success).toBe(true);
    expect(seedCampaignInput.safeParse({ ...base, slots: 12 }).success).toBe(true);
  });

  it("duelInput rejects 21 skip keys and a malformed key", () => {
    const campaignId = randomUUID();
    const validKey = `${randomUUID()}:${randomUUID()}`;
    const keys20 = Array.from({ length: 20 }, () => validKey);
    const keys21 = Array.from({ length: 21 }, () => validKey);

    expect(duelInput.safeParse({ campaignId }).success).toBe(true);
    expect(duelInput.safeParse({ campaignId, skip: keys20 }).success).toBe(true);
    expect(duelInput.safeParse({ campaignId, skip: keys21 }).success).toBe(false);
    expect(duelInput.safeParse({ campaignId, skip: ["malformed"] }).success).toBe(false);
    expect(duelInput.safeParse({ campaignId, skip: ["not-a-uuid:not-a-uuid"] }).success).toBe(
      false,
    );
  });

  it("castVoteInput rejects winnerId equal to loserId", () => {
    const campaignId = randomUUID();
    const id1 = randomUUID();
    const id2 = randomUUID();

    expect(
      castVoteInput.safeParse({
        campaignId,
        winnerId: id1,
        loserId: id1,
      }).success,
    ).toBe(false);

    expect(
      castVoteInput.safeParse({
        campaignId,
        winnerId: id1,
        loserId: id2,
      }).success,
    ).toBe(true);
  });

  it("reportAdInput validates adId", () => {
    expect(reportAdInput.safeParse({ adId: randomUUID() }).success).toBe(true);
    expect(reportAdInput.safeParse({ adId: "not-uuid" }).success).toBe(false);
  });

  it("adminAdInput validates adId", () => {
    expect(adminAdInput.safeParse({ adId: randomUUID() }).success).toBe(true);
    expect(adminAdInput.safeParse({ adId: "not-uuid" }).success).toBe(false);
  });

  it("listAdsInput allows undefined, empty object or campaignId", () => {
    expect(listAdsInput.safeParse(undefined).success).toBe(true);
    expect(listAdsInput.safeParse({}).success).toBe(true);
    expect(listAdsInput.safeParse({ campaignId: randomUUID() }).success).toBe(true);
    expect(listAdsInput.safeParse({ campaignId: "bad-uuid" }).success).toBe(false);
    expect(listAdsInput.safeParse({ extraKey: 1 }).success).toBe(false);
  });

  it("advanceCampaignInput validates campaignId and optional expectedStatus", () => {
    const campaignId = randomUUID();
    expect(advanceCampaignInput.safeParse({ campaignId }).success).toBe(true);
    expect(advanceCampaignInput.safeParse({ campaignId, expectedStatus: "draft" }).success).toBe(
      true,
    );
    expect(advanceCampaignInput.safeParse({ campaignId, expectedStatus: "live" }).success).toBe(
      true,
    );
    expect(advanceCampaignInput.safeParse({ campaignId, expectedStatus: "voting" }).success).toBe(
      true,
    );
    expect(advanceCampaignInput.safeParse({ campaignId, expectedStatus: "closed" }).success).toBe(
      true,
    );
    expect(advanceCampaignInput.safeParse({ campaignId, expectedStatus: "pinned" }).success).toBe(
      true,
    );
    expect(
      advanceCampaignInput.safeParse({ campaignId, expectedStatus: "unknown" as never }).success,
    ).toBe(false);
  });

  it("exercises type aliases", () => {
    const dummySubmitInput: SubmitAdInput = {
      campaignId: randomUUID(),
      strokes: makeFakeDrawing(1),
    };
    const dummySeedInput: SeedCampaignInput = {
      brand: "Brand",
      brief: "Brief",
      link: "https://brand.test",
      prize: "$100",
      startsAt: new Date(),
      endsAt: new Date(),
      votingEndsAt: new Date(),
      slots: 6,
    };
    const dummyCampaign: BillboardCampaign = {
      id: randomUUID(),
      brand: "Brand",
      brief: "Brief",
      link: "https://brand.test",
      prize: "$100",
      status: "live",
      endsAt: new Date(),
      votingEndsAt: new Date(),
      slots: 6,
    };
    const dummyAd: BillboardAd = {
      id: randomUUID(),
      campaignId: randomUUID(),
      rank: 1,
      strokes: makeFakeDrawing(1),
      brand: "Brand",
      link: "https://brand.test",
      prize: "$100",
      artistHandle: "artist",
      artistCharacter: "ghost",
    };
    const dummyResult: BillboardResult = {
      campaigns: [dummyCampaign],
      ads: [dummyAd],
    };
    const dummyDuelAd: DuelAd = {
      adId: randomUUID(),
      strokes: makeFakeDrawing(1),
    };
    const dummyDuel: Duel = {
      done: false,
      left: dummyDuelAd,
      right: dummyDuelAd,
      brand: "Brand",
      brief: "Brief",
    };
    const dummyReportedAd: ReportedAd = {
      adId: randomUUID(),
      reports: 2,
      state: "pending",
      strokes: makeFakeDrawing(1),
    };
    const dummySubmitResult: SubmitAdResult = {
      adId: randomUUID(),
      moderationState: "pending",
    };

    expect(dummySubmitInput).toBeDefined();
    expect(dummySeedInput).toBeDefined();
    expect(dummyResult.campaigns).toHaveLength(1);
    expect(dummyDuel.done).toBe(false);
    expect(dummyReportedAd.reports).toBe(2);
    expect(dummySubmitResult.moderationState).toBe("pending");
  });
});
