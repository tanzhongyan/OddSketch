import { describe, expect, it } from "vitest";
import {
  formatUsdMinor,
  SPONSOR_TIER_IDS,
  SPONSOR_TIER_PRICE_MINOR,
  sponsorTierPrice,
} from "./sponsor";

describe("formatUsdMinor", () => {
  it("writes whole dollars without cents and other amounts with two digits", () => {
    expect(formatUsdMinor(200)).toBe("USD 2");
    expect(formatUsdMinor(1000)).toBe("USD 10");
    expect(formatUsdMinor(250)).toBe("USD 2.50");
    expect(formatUsdMinor(5)).toBe("USD 0.05");
    expect(formatUsdMinor(123456)).toBe("USD 1,234.56");
  });

  it("refuses an amount that is not a whole number of cents", () => {
    expect(() => formatUsdMinor(2.5)).toThrow();
    expect(() => formatUsdMinor(-1)).toThrow();
  });
});

describe("sponsorTierPrice", () => {
  it("prices every tier from its minor units", () => {
    for (const tier of SPONSOR_TIER_IDS) {
      expect(sponsorTierPrice(tier)).toBe(formatUsdMinor(SPONSOR_TIER_PRICE_MINOR[tier]));
    }
    expect(sponsorTierPrice("usd-4")).toBe("USD 4");
  });

  it("gives null for a tier id outside the contract, such as an old SGD tier", () => {
    expect(sponsorTierPrice("sgd-15")).toBeNull();
    expect(sponsorTierPrice("")).toBeNull();
  });
});
