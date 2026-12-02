import { describe, expect, it } from "vitest";
import { providersFromEnv, resolveProvider } from "./registry";

const keys = {
  ADYEN_API_KEY: "AQE-key",
  ADYEN_MERCHANT_ACCOUNT: "OddSketchECOM",
  ADYEN_HMAC_KEY: "ab".repeat(32),
  ADYEN_ENVIRONMENT: "test" as const,
  ADYEN_LIVE_URL_PREFIX: undefined,
};

describe("providersFromEnv", () => {
  it("holds Stripe when its webhook secret is set, and Adyen when its keys are set", () => {
    const both = providersFromEnv({
      ...keys,
      STRIPE_WEBHOOK_SECRET: "whsec_x",
    });
    expect([...both.keys()].sort()).toEqual(["adyen", "stripe"]);
  });

  it("holds no Stripe without a webhook secret", () => {
    const none = providersFromEnv({ ...keys, STRIPE_WEBHOOK_SECRET: undefined });
    expect([...none.keys()]).toEqual(["adyen"]);
  });
});

describe("resolveProvider", () => {
  const providers = providersFromEnv({
    ...keys,
    STRIPE_WEBHOOK_SECRET: "whsec_x",
  });

  it("uses the active provider when no name is given", () => {
    expect(resolveProvider(providers, "stripe")?.name).toBe("stripe");
  });

  it("uses the named provider, so an order settles with the provider that took it", () => {
    expect(resolveProvider(providers, "stripe", "adyen")?.name).toBe("adyen");
  });

  it("returns null for a provider that is not configured", () => {
    expect(resolveProvider(providers, "stripe", "paddle")).toBeNull();
    expect(resolveProvider(new Map(), "stripe")).toBeNull();
  });
});
