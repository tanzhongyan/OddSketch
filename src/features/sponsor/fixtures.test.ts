import type { SponsorCheckoutInput } from "@repo/shared/contract";
import { SPONSOR_TIER_PRICE_MINOR, sponsorTiersOutputSchema } from "@repo/shared/contract";
import { describe, expect, it } from "vitest";
import { createFixtureSponsorPort, parseSponsorScenario } from "./fixtures";

const picked: SponsorCheckoutInput = {
  tier: "usd-2",
  cosmeticId: "gold-sticker-pack",
  ageConfirmed: true,
};

describe("parseSponsorScenario", () => {
  it("keeps a known scenario name", () => {
    expect(parseSponsorScenario("guest")).toBe("guest");
    expect(parseSponsorScenario("owned")).toBe("owned");
  });

  it("falls back to ok for an unknown, missing or non-string value", () => {
    expect(parseSponsorScenario("nope")).toBe("ok");
    expect(parseSponsorScenario(undefined)).toBe("ok");
    expect(parseSponsorScenario(["closed"])).toBe("ok");
  });
});

describe("createFixtureSponsorPort tiers", () => {
  it("lists the three tiers with their USD prices and no owned items by default", async () => {
    const output = await createFixtureSponsorPort().tiers();
    expect(sponsorTiersOutputSchema.safeParse(output).success).toBe(true);
    expect(output.open).toBe(true);
    expect(output.tiers.map((t) => [t.tier, t.priceMinor, t.currency])).toEqual([
      ["usd-2", SPONSOR_TIER_PRICE_MINOR["usd-2"], "USD"],
      ["usd-4", SPONSOR_TIER_PRICE_MINOR["usd-4"], "USD"],
      ["usd-10", SPONSOR_TIER_PRICE_MINOR["usd-10"], "USD"],
    ]);
    expect(output.tiers.flatMap((t) => t.items).every((item) => item.owned === false)).toBe(true);
  });

  it("marks the usd-2 items as owned only in the owned scenario", async () => {
    const output = await createFixtureSponsorPort("owned").tiers();
    const owned = output.tiers.map((t) => [t.tier, t.items.every((item) => item.owned)]);
    expect(owned).toEqual([
      ["usd-2", true],
      ["usd-4", false],
      ["usd-10", false],
    ]);
  });

  it("answers closed with no tiers in the closed scenario", async () => {
    expect(await createFixtureSponsorPort("closed").tiers()).toEqual({ tiers: [], open: false });
  });

  it("throws in the error scenario", async () => {
    await expect(createFixtureSponsorPort("error").tiers()).rejects.toThrow(
      "Fixture sponsor error",
    );
  });
});

describe("createFixtureSponsorPort checkout", () => {
  it("returns a success URL that carries the tier, the picked item and an encoded session id", async () => {
    const { url } = await createFixtureSponsorPort().checkout(picked);
    expect(url).toBe("/sponsor?checkout=done&session_id=fixture-usd-2&item=gold-sticker-pack");
    const encoded = await createFixtureSponsorPort().checkout({ ...picked, cosmeticId: "a&b" });
    expect(encoded.url).toContain("&item=a%26b");
  });

  it("refuses a checkout without the age confirmation", async () => {
    const unconfirmed = { ...picked, ageConfirmed: false } as unknown as SponsorCheckoutInput;
    await expect(createFixtureSponsorPort().checkout(unconfirmed)).rejects.toThrow(
      "Age confirmation is required",
    );
  });

  it("refuses every checkout in the error scenario", async () => {
    await expect(createFixtureSponsorPort("error").checkout(picked)).rejects.toThrow(
      "Checkout unavailable",
    );
  });
});

describe("createFixtureSponsorPort account and status", () => {
  it("reports guests as not linked and every other scenario as linked", async () => {
    expect(await createFixtureSponsorPort("guest").isLinked()).toBe(false);
    expect(await createFixtureSponsorPort("ok").isLinked()).toBe(true);
    expect(await createFixtureSponsorPort("error").isLinked()).toBe(true);
  });

  it("reports a paid order, or a failed one in the error scenario", async () => {
    expect(await createFixtureSponsorPort().checkoutStatus({ sessionId: "s" })).toEqual({
      status: "paid",
    });
    expect(await createFixtureSponsorPort("error").checkoutStatus({ sessionId: "s" })).toEqual({
      status: "failed",
    });
  });
});
