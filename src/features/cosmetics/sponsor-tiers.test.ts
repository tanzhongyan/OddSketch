import { describe, expect, it } from "vitest";

import { CATALOGUE_SEED } from "./catalogue";
import { SPONSOR_TIERS, sponsorTier } from "./sponsor-tiers";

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
