import { describe, expect, it } from "vitest";

import { CATALOGUE_SEED } from "./catalogue";
import { pickedCosmeticOf, SPONSOR_TIERS, sponsorTier } from "./sponsor-tiers";

describe("sponsor tiers", () => {
  it("prices the three tiers in USD with their bonus points", () => {
    expect(SPONSOR_TIERS.map((tier) => [tier.tier, tier.productKey, tier.bonusPoints])).toEqual([
      ["usd-2", "sponsor_usd_2", 200],
      ["usd-4", "sponsor_usd_4", 500],
      ["usd-10", "sponsor_usd_10", 1500],
    ]);
  });

  it("offers the listed items for each price, one per price in cosmeticIds", () => {
    expect(sponsorTier("usd-2").cosmeticIds).toEqual([
      "gold-sticker-pack",
      "gold-leaf-crayon",
      "cobweb-corner",
      "bat-trail",
    ]);
    expect(sponsorTier("usd-4").cosmeticIds).toEqual([
      "goldie",
      "sir-coinsworth",
      "chesty",
      "count-boo",
    ]);
    expect(sponsorTier("usd-10").cosmeticIds).toEqual(["golden-spoon", "reaper-scoop"]);
  });

  it("lists only catalogue items whose sponsor tier matches their price", () => {
    for (const tier of SPONSOR_TIERS) {
      for (const id of tier.cosmeticIds) {
        const item = CATALOGUE_SEED.find((entry) => entry.id === id);
        expect(item?.sponsorTier, id).toBe(tier.tier);
      }
    }
  });
});

describe("sponsorTier lookup", () => {
  it("returns the tier for each known id", () => {
    expect(sponsorTier("usd-4").productKey).toBe("sponsor_usd_4");
    expect(sponsorTier("usd-10").bonusPoints).toBe(1500);
  });

  it("throws for a tier id that is not one of the three prices", () => {
    expect(() => sponsorTier("usd-3" as never)).toThrow("Unknown sponsor tier: usd-3");
  });
});

describe("pickedCosmeticOf", () => {
  const tier = SPONSOR_TIERS[0];
  if (!tier) throw new Error("expected a first sponsor tier");

  it("keeps the item the buyer picked", () => {
    expect(pickedCosmeticOf(tier, "bat-trail")).toBe("bat-trail");
  });

  it("falls back to the tier's first item for an order placed before picks existed", () => {
    expect(pickedCosmeticOf(tier, null)).toBe("gold-sticker-pack");
  });

  it("returns an empty id when a tier offers no items", () => {
    expect(pickedCosmeticOf({ ...tier, cosmeticIds: [] }, null)).toBe("");
  });
});
