import type { SeedCampaignInput } from "@repo/shared/contract";
import { eq, sql } from "drizzle-orm";
import fc from "fast-check";
import { afterEach, describe, expect, it, vi } from "vitest";
import { appCodeOf } from "~/server/api/app-error";
import { db } from "~/server/db";
import { campaignImages, campaignPlaces, campaigns } from "~/server/db/schema";
import { requestRows } from "../testing/db-fixtures";
import { pngHeader } from "../testing/image-headers";
import { seedCampaign } from "./campaigns";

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
