import { describe, expect, it } from "vitest";
import { orderProviderFromEnv } from "./registry";

const keys = {
  ADYEN_API_KEY: "AQE-key",
  ADYEN_MERCHANT_ACCOUNT: "OddSketchECOM",
  ADYEN_HMAC_KEY: "ab".repeat(32),
  ADYEN_ENVIRONMENT: "test" as const,
  ADYEN_LIVE_URL_PREFIX: undefined,
};

describe("orderProviderFromEnv", () => {
  it("builds the Adyen provider only when PAYMENT_PROVIDER=adyen and all three keys are set", () => {
    expect(orderProviderFromEnv({ ...keys, PAYMENT_PROVIDER: "adyen" })?.name).toBe("adyen");
  });

  it("returns null for the stripe setting even with keys present", () => {
    expect(orderProviderFromEnv({ ...keys, PAYMENT_PROVIDER: "stripe" })).toBeNull();
  });

  it.each(["ADYEN_API_KEY", "ADYEN_MERCHANT_ACCOUNT", "ADYEN_HMAC_KEY"] as const)(
    "returns null when %s is missing",
    (missing) => {
      expect(
        orderProviderFromEnv({ ...keys, PAYMENT_PROVIDER: "adyen", [missing]: undefined }),
      ).toBeNull();
    },
  );
});
