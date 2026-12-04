import { describe, expect, it } from "vitest";
import { fixtureDrawing, matchResultBodyFixture } from "../fixtures/routes";
import {
  ADMIN_ACTIONS,
  ADMIN_POINTS_ADJUST_MAX,
  APP_ERROR_TABLE,
  adsSubmitInputSchema,
  cosmeticSchema,
  cosmeticsBuyInputSchema,
  dailySubmitInputSchema,
  FLAG_NAMES,
  FLAG_REGISTRY,
  flagsSchema,
  ITEM_ART_MAX_BYTES,
  ITEM_ART_MAX_SIDE_PX,
  matchResultBodySchema,
  REFERENCE_IMAGE_MAX_BASE64_CHARS,
  REFERENCE_IMAGE_MAX_BYTES,
  REQUEST_DESCRIPTION_MAX_CHARS,
  referenceImageSchema,
  requestDescriptionSchema,
  requestPrizesSchema,
  routeContract,
  routeFixtures,
  seedCampaignInputSchema,
  timestampSchema,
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

describe("reference picture URL", () => {
  const parse = (url: string) => referenceImageSchema.safeParse({ url, alt: "A cup" }).success;

  it("accepts any same-origin path", () => {
    expect(parse("/api/requests/7d0e6f0a-2b9c-4c55-9d3e-0b6f5d1c2a10/reference")).toBe(true);
    expect(parse("/requests/cocoa-ghost.webp")).toBe(true);
  });

  it("rejects other origins and script URLs", () => {
    for (const url of [
      "https://evil.example/x.png",
      "//evil.example/x.png",
      "/\\evil.example/x.png",
      "javascript:alert(1)",
      "/requests/a b.webp",
      "",
    ]) {
      expect(parse(url)).toBe(false);
    }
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

  it("puts every admin.* route on an admin level and the admin limit class", () => {
    for (const [path, spec] of entries) {
      if (!path.startsWith("admin.")) continue;
      expect(["admin", "superAdmin", "gate"], path).toContain(spec.level);
      expect(spec.limit, path).toBe("admin");
    }
  });

  it("only admin.* routes use an admin level", () => {
    for (const [path, spec] of entries) {
      if (["admin", "superAdmin", "gate"].includes(spec.level)) {
        expect(path.startsWith("admin."), path).toBe(true);
      }
    }
  });

  it("makes admin.whoami the one gate route and the owner routes super-admin only", () => {
    const gates = entries.filter(([, spec]) => spec.level === "gate").map(([path]) => path);
    expect(gates).toEqual(["admin.whoami"]);
    for (const path of [
      "admin.staff.list",
      "admin.staff.grant",
      "admin.staff.revoke",
      "admin.staff.resetFactor",
      "admin.audit.list",
      "admin.payments.issues",
      "admin.payments.reconcile",
      "admin.flags.list",
    ] as const) {
      expect(routeContract[path].level, path).toBe("superAdmin");
    }
    expect(routeContract).not.toHaveProperty("feedback.listAll");
  });

  it("every route fixture passes its contract output schema", () => {
    for (const [path, spec] of entries) {
      const fixture = routeFixtures[path as keyof typeof routeFixtures];
      expect(spec.output.safeParse(fixture).success, path).toBe(true);
    }
  });

  it("admin.whoami answers verify with no role, or ready with one", () => {
    const output = routeContract["admin.whoami"].output;
    expect(output.safeParse({ step: "verify" }).success).toBe(true);
    expect(output.safeParse({ step: "verify", role: "staff" }).success).toBe(false);
    expect(output.safeParse({ step: "ready", role: "super_admin" }).success).toBe(true);
    expect(output.safeParse({ step: "ready" }).success).toBe(false);
  });

  it("makes every mutation that spends or writes for a player a linked or protected call", () => {
    expect(routeContract["cosmetics.buy"].level).toBe("linked");
    expect(routeContract["cosmetics.equip"].level).toBe("protected");
  });
});

describe("timestamps on the wire", () => {
  it("parse an ISO string (including microsecond UTC strings) and reject Dates or malformed values", () => {
    expect(timestampSchema.safeParse("2026-12-02T00:00:00.000Z").success).toBe(true);
    expect(timestampSchema.safeParse("2026-12-02T00:00:00.123456Z").success).toBe(true);
    expect(timestampSchema.safeParse("not-a-timestamp").success).toBe(false);
    expect(timestampSchema.safeParse(new Date("2026-12-02T00:00:00Z")).success).toBe(false);
    const input = routeContract["admin.seedCampaign"].input;
    expect(input.safeParse(seed).success).toBe(true);
    expect(input.safeParse({ ...seed, startsAt: new Date(seed.startsAt) }).success).toBe(false);
  });
});

describe("cosmetic rules", () => {
  const limited = {
    id: "chonk-digger",
    kind: "tool",
    name: "Chonk Digger",
    description: "Fat toy digger truck",
    image: "/cosmetics/chonk-digger.svg",
    rarity: "limited",
    obtain: "points",
    pricePoints: 2800,
    sponsorTier: null,
    stock: 250,
    endsAt: "2027-01-31",
    grantsPowerUp: null,
  } as const;

  it("accepts a limited points item with stock and an end date", () => {
    expect(cosmeticSchema.safeParse(limited).success).toBe(true);
    expect(
      cosmeticSchema.safeParse({
        ...limited,
        image: "/api/item-art/00000000-0000-4000-8000-000000000001",
      }).success,
    ).toBe(true);
  });

  it("rejects unsafe or oversized image paths", () => {
    for (const bad of [
      "javascript:alert(1)",
      "https://example.com/a.png",
      "/cosmetics/../secret.svg",
      "/cosmetics/with space.svg",
      `/cosmetics/${"a".repeat(195)}.svg`,
    ]) {
      expect(cosmeticSchema.safeParse({ ...limited, image: bad }).success).toBe(false);
    }
  });

  it.each([
    ["a points item without a price", { pricePoints: null }],
    [
      "a price on a sponsor item",
      {
        obtain: "sponsor",
        rarity: "unobtainable",
        sponsorTier: "usd-2",
        stock: null,
        endsAt: null,
      },
    ],
    ["a limited item without stock", { stock: null }],
    ["a limited item without an end date", { endsAt: null }],
    ["stock on a common item", { rarity: "common", endsAt: null }],
    [
      "a sponsor item without a tier",
      { obtain: "sponsor", rarity: "unobtainable", pricePoints: null, stock: null, endsAt: null },
    ],
    [
      "a request item that is not unobtainable",
      { obtain: "request", rarity: "rare", pricePoints: null, stock: null, endsAt: null },
    ],
    ["an unobtainable points item", { rarity: "unobtainable", stock: null, endsAt: null }],
    ["a zero price", { pricePoints: 0 }],
  ])("rejects %s", (_name, change) => {
    expect(cosmeticSchema.safeParse({ ...limited, ...change }).success).toBe(false);
  });

  it("not_for_sale travels as CONFLICT", () => {
    expect(APP_ERROR_TABLE.not_for_sale.trpc).toBe("CONFLICT");
  });
});

describe("admin audit actions", () => {
  it("lists each action once", () => {
    expect(new Set(ADMIN_ACTIONS).size).toBe(ADMIN_ACTIONS.length);
    expect(ADMIN_ACTIONS).toContain("access.denied");
    expect(ADMIN_ACTIONS).toContain("staff.reset_factor");
  });
});

describe("sponsor checkout", () => {
  it("accepts only a ticked age confirmation", () => {
    const input = routeContract["sponsor.checkout"].input;
    expect(
      input.safeParse({ tier: "usd-4", cosmeticId: "goldie", ageConfirmed: true }).success,
    ).toBe(true);
    expect(
      input.safeParse({ tier: "usd-4", cosmeticId: "goldie", ageConfirmed: false }).success,
    ).toBe(false);
    expect(input.safeParse({ tier: "usd-4", cosmeticId: "goldie" }).success).toBe(false);
    expect(input.safeParse({ tier: "usd-4", ageConfirmed: true }).success).toBe(false);
    expect(
      input.safeParse({ tier: "usd-99", cosmeticId: "goldie", ageConfirmed: true }).success,
    ).toBe(false);
  });
});

describe("flags", () => {
  it("registers the three kill switches safe-off, partner_form safe-on, and flags.get returns exactly them", () => {
    expect(FLAG_NAMES).toEqual([
      "cosmetics_shop",
      "sponsor_page",
      "password_login",
      "partner_form",
    ]);
    for (const name of FLAG_NAMES) {
      expect(FLAG_REGISTRY[name].safeDefault).toBe(name === "partner_form");
    }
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

describe("admin console contract rules", () => {
  it("banned travels as FORBIDDEN", () => {
    expect(APP_ERROR_TABLE.banned.trpc).toBe("FORBIDDEN");
  });

  it("exposes item art and points adjustment constants", () => {
    expect(ADMIN_POINTS_ADJUST_MAX).toBe(5000);
    expect(ITEM_ART_MAX_BYTES).toBe(128 * 1024);
    expect(ITEM_ART_MAX_SIDE_PX).toBe(512);
  });

  it("bounds points adjustments to non-zero within plus or minus 5000 with a 10..200 char reason", () => {
    const input = routeContract["admin.users.adjustPoints"].input;
    const base = {
      userId: "11111111-1111-4111-8111-111111111111",
      delta: 100,
      reason: "Customer support bonus",
      idempotencyKey: "22222222-2222-4222-8222-222222222222",
    };
    expect(input.safeParse(base).success).toBe(true);
    expect(input.safeParse({ ...base, delta: -5000 }).success).toBe(true);
    expect(input.safeParse({ ...base, delta: 0 }).success).toBe(false);
    expect(input.safeParse({ ...base, delta: 5001 }).success).toBe(false);
    expect(input.safeParse({ ...base, delta: -5001 }).success).toBe(false);
    expect(input.safeParse({ ...base, reason: "too short" }).success).toBe(false);
  });

  it("caps date-range console queries to 90 days in order", () => {
    const input = routeContract["admin.analytics.overview"].input;
    expect(input.safeParse({ from: "2026-01-01", to: "2026-04-01" }).success).toBe(true);
    expect(input.safeParse({ from: "2026-01-01", to: "2026-04-02" }).success).toBe(false);
    expect(input.safeParse({ from: "2026-01-02", to: "2026-01-01" }).success).toBe(false);
  });

  it("bounds power-up prices to 1..10000", () => {
    const input = routeContract["admin.powerups.update"].input;
    expect(input.safeParse({ id: "peek", pricePoints: 150, enabled: true }).success).toBe(true);
    expect(input.safeParse({ id: "peek", pricePoints: 0, enabled: true }).success).toBe(false);
    expect(input.safeParse({ id: "peek", pricePoints: 10_001, enabled: true }).success).toBe(false);
  });
});

describe("vote, ad view and checkout status contract", () => {
  it("raises the voting refusals as app codes on a conflict", () => {
    expect(APP_ERROR_TABLE.vote_cap_reached.trpc).toBe("CONFLICT");
    expect(APP_ERROR_TABLE.pair_not_issued.trpc).toBe("CONFLICT");
  });

  it("counts an ad view by slot and drawing, on its own limit class", () => {
    const spec = routeContract["ads.view"];
    expect(spec.limit).toBe("adView");
    expect(spec.output.safeParse({ counted: false }).success).toBe(true);
    const id = "11111111-1111-4111-8111-111111111111";
    expect(spec.input.safeParse({ slotId: "home-top", adEntryId: id }).success).toBe(true);
    expect(spec.input.safeParse({ slotId: "", adEntryId: id }).success).toBe(false);
    expect(spec.input.safeParse({ slotId: "home-top", adEntryId: "x" }).success).toBe(false);
  });

  it("reads checkout status by session id with three states", () => {
    const spec = routeContract["sponsor.checkoutStatus"];
    expect(spec.level).toBe("protected");
    expect(spec.input.safeParse({ sessionId: "cs_test_1" }).success).toBe(true);
    expect(spec.input.safeParse({ sessionId: "" }).success).toBe(false);
    for (const status of ["pending", "paid", "failed"]) {
      expect(spec.output.safeParse({ status }).success, status).toBe(true);
    }
    expect(spec.output.safeParse({ status: "refunded" }).success).toBe(false);
  });

  it("returns the round outcome on a daily result", () => {
    const output = routeContract["daily.submit"].output;
    const fixture = routeFixtures["daily.submit"];
    expect(output.safeParse(fixture).success).toBe(true);
    expect(output.safeParse({ ...fixture, outcome: "nope" }).success).toBe(false);
    const { outcome: _omitted, ...without } = fixture;
    expect(output.safeParse(without).success).toBe(false);
  });
});
