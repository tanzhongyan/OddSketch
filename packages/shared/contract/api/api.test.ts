import { describe, expect, it } from "vitest";
import { fixtureDrawing, matchResultBodyFixture } from "../fixtures/routes";
import {
  adsSubmitInputSchema,
  cosmeticsBuyInputSchema,
  dailySubmitInputSchema,
  FLAG_NAMES,
  FLAG_REGISTRY,
  flagsSchema,
  matchResultBodySchema,
  REFERENCE_IMAGE_MAX_BASE64_CHARS,
  REFERENCE_IMAGE_MAX_BYTES,
  REQUEST_DESCRIPTION_MAX_CHARS,
  requestDescriptionSchema,
  requestPrizesSchema,
  routeContract,
  seedCampaignInputSchema,
  votesCastInputSchema,
} from "../index";

const seed = {
  description: "Draw a coffee cup",
  requesterName: "Grave Grounds Coffee",
  link: "https://example.com/x",
  prizes: { entryPoints: 50, places: [{ place: 1, cosmeticId: "espresso-auger", points: 300 }] },
  referenceImage: null,
  startsAt: "2026-11-20T00:00:00.000Z",
  endsAt: "2026-11-21T00:00:00.000Z",
  votingEndsAt: "2026-11-22T00:00:00.000Z",
  slots: 4,
};

describe("Request description", () => {
  it("accepts 140 code points and rejects 141", () => {
    expect(
      requestDescriptionSchema.safeParse("a".repeat(REQUEST_DESCRIPTION_MAX_CHARS)).success,
    ).toBe(true);
    expect(
      requestDescriptionSchema.safeParse("a".repeat(REQUEST_DESCRIPTION_MAX_CHARS + 1)).success,
    ).toBe(false);
  });

  it("counts code points, not UTF-16 units", () => {
    expect(
      requestDescriptionSchema.safeParse("👻".repeat(REQUEST_DESCRIPTION_MAX_CHARS)).success,
    ).toBe(true);
  });

  it("trims, then rejects empty text and line breaks", () => {
    expect(requestDescriptionSchema.parse("  hello  ")).toBe("hello");
    expect(requestDescriptionSchema.safeParse("   ").success).toBe(false);
    expect(requestDescriptionSchema.safeParse("two\nlines").success).toBe(false);
  });
});

describe("seedCampaign input", () => {
  it("accepts a Request with a picture upload", () => {
    const body = { ...seed, referenceImage: { base64: "AAAA", alt: "A cup" } };
    expect(seedCampaignInputSchema.safeParse(body).success).toBe(true);
  });

  it("accepts a team Request with no requester and no link", () => {
    expect(
      seedCampaignInputSchema.safeParse({ ...seed, requesterName: null, link: null }).success,
    ).toBe(true);
  });

  it("rejects a link with no requester name", () => {
    expect(seedCampaignInputSchema.safeParse({ ...seed, requesterName: null }).success).toBe(false);
  });

  it("rejects a non-https link and a picture without alt text", () => {
    expect(seedCampaignInputSchema.safeParse({ ...seed, link: "http://example.com" }).success).toBe(
      false,
    );
    const noAlt = { ...seed, referenceImage: { base64: "AAAA", alt: " " } };
    expect(seedCampaignInputSchema.safeParse(noAlt).success).toBe(false);
  });

  it("rejects a base64 string past the size bound", () => {
    expect(REFERENCE_IMAGE_MAX_BASE64_CHARS).toBeGreaterThanOrEqual(
      (REFERENCE_IMAGE_MAX_BYTES * 4) / 3,
    );
    const big = { base64: "A".repeat(REFERENCE_IMAGE_MAX_BASE64_CHARS + 1), alt: "x" };
    expect(seedCampaignInputSchema.safeParse({ ...seed, referenceImage: big }).success).toBe(false);
  });

  it("rejects dates out of order", () => {
    expect(seedCampaignInputSchema.safeParse({ ...seed, endsAt: seed.startsAt }).success).toBe(
      false,
    );
    expect(seedCampaignInputSchema.safeParse({ ...seed, votingEndsAt: seed.endsAt }).success).toBe(
      false,
    );
  });
});

describe("inputs", () => {
  it("rejects an unknown key on daily.submit", () => {
    const body = {
      date: "2026-11-20",
      round: 1,
      drawing: fixtureDrawing,
      label: null,
      confidence: 0,
    };
    expect(dailySubmitInputSchema.safeParse(body).success).toBe(true);
    expect(dailySubmitInputSchema.safeParse({ ...body, points: 9999 }).success).toBe(false);
    expect(dailySubmitInputSchema.safeParse({ ...body, round: 8 }).success).toBe(false);
  });

  it("rejects an empty drawing and a vote for the same ad", () => {
    expect(
      adsSubmitInputSchema.safeParse({ campaignId: crypto.randomUUID(), strokes: [] }).success,
    ).toBe(false);
    const id = crypto.randomUUID();
    expect(
      votesCastInputSchema.safeParse({ campaignId: id, winnerId: id, loserId: id }).success,
    ).toBe(false);
  });

  it("needs a uuid idempotency key to buy", () => {
    expect(
      cosmeticsBuyInputSchema.safeParse({ cosmeticId: "big-spoon", idempotencyKey: "nope" })
        .success,
    ).toBe(false);
  });

  it("rejects a match result with one player", () => {
    const one = {
      ...matchResultBodyFixture,
      standings: matchResultBodyFixture.standings.slice(0, 1),
    };
    expect(matchResultBodySchema.safeParse(one).success).toBe(false);
  });
});

describe("routeContract", () => {
  const entries = Object.entries(routeContract);

  it("names no removed procedure", () => {
    expect(routeContract).not.toHaveProperty("rooms.recordMatch");
    expect(routeContract).not.toHaveProperty("points.spend");
  });

  it("holds the K3 route names", () => {
    for (const path of [
      "cosmetics.list",
      "cosmetics.buy",
      "cosmetics.equip",
      "profile.me",
      "admin.whoami",
    ]) {
      expect(routeContract, path).toHaveProperty(path);
    }
  });

  it("puts every admin.* route at the admin level", () => {
    for (const [path, spec] of entries) {
      if (path.startsWith("admin.")) expect(spec.level, path).toBe("admin");
    }
  });

  it("makes every mutation that spends or writes for a player a linked or protected call", () => {
    expect(routeContract["cosmetics.buy"].level).toBe("linked");
    expect(routeContract["cosmetics.equip"].level).toBe("protected");
  });
});

describe("sponsor checkout", () => {
  it("accepts only a ticked age confirmation", () => {
    const input = routeContract["sponsor.checkout"].input;
    expect(input.safeParse({ tier: "sgd-15", ageConfirmed: true }).success).toBe(true);
    expect(input.safeParse({ tier: "sgd-15", ageConfirmed: false }).success).toBe(false);
    expect(input.safeParse({ tier: "sgd-15" }).success).toBe(false);
    expect(input.safeParse({ tier: "sgd-99", ageConfirmed: true }).success).toBe(false);
  });
});

describe("flags", () => {
  it("registers the two kill switches, both safe-off, and flags.get returns exactly them", () => {
    expect(FLAG_NAMES).toEqual(["cosmetics_shop", "sponsor_page"]);
    for (const name of FLAG_NAMES) expect(FLAG_REGISTRY[name].safeDefault).toBe(false);
    expect(Object.keys(flagsSchema.shape)).toEqual(FLAG_NAMES);
  });
});

describe("admin daily schedule", () => {
  const seven = ["a", "b", "c", "d", "e", "f", "g"];

  it("takes 7 distinct themes for an override", () => {
    const input = routeContract["admin.daily.override"].input;
    expect(input.safeParse({ date: "2026-11-21", themeIds: seven }).success).toBe(true);
    expect(input.safeParse({ date: "2026-11-21", themeIds: seven.slice(1) }).success).toBe(false);
    expect(
      input.safeParse({ date: "2026-11-21", themeIds: [...seven.slice(1), "a", "a"] }).success,
    ).toBe(false);
  });

  it("reads at most 121 days, in order", () => {
    const input = routeContract["admin.daily.schedule"].input;
    expect(input.safeParse({ from: "2026-10-01", to: "2027-01-29" }).success).toBe(true);
    expect(input.safeParse({ from: "2026-10-01", to: "2027-01-30" }).success).toBe(false);
    expect(input.safeParse({ from: "2026-10-02", to: "2026-10-01" }).success).toBe(false);
  });
});

describe("Request prizes", () => {
  const place = (n: number) => ({ place: n, cosmeticId: "espresso-auger", points: null });

  it("numbers places 1 to n with no gaps, at most 3", () => {
    expect(
      requestPrizesSchema.safeParse({ entryPoints: 50, places: [place(1), place(2)] }).success,
    ).toBe(true);
    expect(
      requestPrizesSchema.safeParse({ entryPoints: 50, places: [place(1), place(3)] }).success,
    ).toBe(false);
    expect(requestPrizesSchema.safeParse({ entryPoints: 50, places: [] }).success).toBe(false);
    const four = [place(1), place(2), place(3), { ...place(4), place: 4 }];
    expect(requestPrizesSchema.safeParse({ entryPoints: 50, places: four }).success).toBe(false);
  });

  it("caps entry points at 200 and place points at 500", () => {
    expect(requestPrizesSchema.safeParse({ entryPoints: 201, places: [place(1)] }).success).toBe(
      false,
    );
    const rich = { ...place(1), points: 501 };
    expect(requestPrizesSchema.safeParse({ entryPoints: 0, places: [rich] }).success).toBe(false);
  });

  it("refuses more prize places than slots, on create and on a draft update", () => {
    const prizes = { entryPoints: 50, places: [place(1), place(2), place(3)] };
    expect(seedCampaignInputSchema.safeParse({ ...seed, prizes, slots: 2 }).success).toBe(false);
    const update = routeContract["admin.requests.updateDraft"].input;
    const draft = { ...seed, campaignId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" };
    expect(update.safeParse(draft).success).toBe(true);
    expect(update.safeParse({ ...draft, prizes, slots: 2 }).success).toBe(false);
    expect(update.safeParse({ ...draft, requesterName: null }).success).toBe(false);
  });
});

describe("account.mergeGuest", () => {
  it("takes one guest token of 1 to 4096 characters and nothing else", () => {
    const input = routeContract["account.mergeGuest"].input;
    expect(input.safeParse({ guestToken: "eyJ" }).success).toBe(true);
    expect(input.safeParse({ guestToken: "" }).success).toBe(false);
    expect(input.safeParse({ guestToken: "x".repeat(4097) }).success).toBe(false);
    expect(input.safeParse({ guestToken: "eyJ", guestId: "x" }).success).toBe(false);
    expect(routeContract["account.mergeGuest"].level).toBe("linked");
  });
});

describe("feedback.submit", () => {
  const input = routeContract["feedback.submit"].input;

  it("takes a note with a body and no score", () => {
    expect(input.safeParse({ kind: "idea", body: "More pens", page: "/" }).success).toBe(true);
    expect(input.safeParse({ kind: "bug", body: "", page: "/" }).success).toBe(false);
    expect(input.safeParse({ kind: "idea", score: 2, body: "x", page: "/" }).success).toBe(false);
  });

  it("takes a rating of 1 to 3 with an empty body allowed", () => {
    expect(input.safeParse({ kind: "rating", score: 3, body: "", page: "/daily" }).success).toBe(
      true,
    );
    expect(input.safeParse({ kind: "rating", score: 0, body: "", page: "/" }).success).toBe(false);
    expect(input.safeParse({ kind: "rating", score: 4, body: "", page: "/" }).success).toBe(false);
    expect(input.safeParse({ kind: "rating", body: "", page: "/" }).success).toBe(false);
  });

  it("has no nps kind", () => {
    expect(input.safeParse({ kind: "nps", score: 9, body: "x", page: "/" }).success).toBe(false);
  });
});
