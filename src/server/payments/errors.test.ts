import { describe, expect, it } from "vitest";
import { PaymentProviderError } from "./errors";

describe("PaymentProviderError", () => {
  it("sets code, details, name, and Error prototype", () => {
    const err = new PaymentProviderError("provider_error", "Card declined", {
      status: 402,
      providerType: "card_error",
    });

    expect(err).toBeInstanceOf(Error);
    expect(err).toBeInstanceOf(PaymentProviderError);
    expect(err.name).toBe("PaymentProviderError");
    expect(err.code).toBe("provider_error");
    expect(err.message).toBe("Card declined");
    expect(err.details).toEqual({ status: 402, providerType: "card_error" });
  });

  it("supports omitting details", () => {
    const err = new PaymentProviderError("not_configured", "Missing key");

    expect(err).toBeInstanceOf(Error);
    expect(err.name).toBe("PaymentProviderError");
    expect(err.code).toBe("not_configured");
    expect(err.details).toBeUndefined();
  });
});
