import { describe, expect, it } from "vitest";
import { PaymentProviderError } from "../errors";
import { toCheckoutSessionParams, toPortalSessionParams } from "./stripe-params";

describe("stripe-params", () => {
  describe("toCheckoutSessionParams", () => {
    it("builds params for inline amountMinor with default productName and client_reference_id", () => {
      const params = toCheckoutSessionParams({
        customerId: "player_123",
        amountMinor: 1500,
        currency: "SGD",
        successUrl: "https://app.test/success",
        cancelUrl: "https://app.test/cancel",
        metadata: { pack: "starter" },
      });

      expect(params).toEqual({
        mode: "payment",
        client_reference_id: "player_123",
        line_items: [
          {
            price_data: {
              currency: "sgd",
              unit_amount: 1500,
              product_data: { name: "OddSketch purchase" },
            },
            quantity: 1,
          },
        ],
        success_url: "https://app.test/success",
        cancel_url: "https://app.test/cancel",
        metadata: { pack: "starter" },
        payment_intent_data: { metadata: { pack: "starter" } },
      });
    });

    it("uses custom productName when provided", () => {
      const params = toCheckoutSessionParams({
        customerId: "player_123",
        amountMinor: 500,
        currency: "usd",
        productName: "Credit Pack",
        successUrl: "https://app.test/success",
        cancelUrl: "https://app.test/cancel",
      });

      expect(params.line_items?.[0]?.price_data?.product_data?.name).toBe("Credit Pack");
    });

    it("builds params for priceId in payment mode with cus_ customer", () => {
      const params = toCheckoutSessionParams({
        customerId: "cus_abc",
        priceId: "price_123",
        currency: "USD",
        successUrl: "https://app.test/success",
        cancelUrl: "https://app.test/cancel",
      });

      expect(params).toEqual({
        mode: "payment",
        customer: "cus_abc",
        line_items: [{ price: "price_123", quantity: 1 }],
        success_url: "https://app.test/success",
        cancel_url: "https://app.test/cancel",
      });
    });

    it("builds params for subscription mode with priceId", () => {
      const params = toCheckoutSessionParams({
        customerId: "cus_sub",
        priceId: "price_pro",
        mode: "subscription",
        currency: "eur",
        successUrl: "https://app.test/success",
        cancelUrl: "https://app.test/cancel",
      });

      expect(params).toEqual({
        mode: "subscription",
        customer: "cus_sub",
        line_items: [{ price: "price_pro", quantity: 1 }],
        success_url: "https://app.test/success",
        cancel_url: "https://app.test/cancel",
      });
    });

    it("rejects invalid parameter combinations with invalid_params", () => {
      const base = {
        customerId: "player_1",
        currency: "SGD",
        successUrl: "https://app.test/s",
        cancelUrl: "https://app.test/c",
      };

      const invalidCases = [
        { ...base },
        { ...base, amountMinor: 500, priceId: "price_1" },
        { ...base, mode: "subscription" as const, amountMinor: 500 },
        { ...base, amountMinor: 0 },
        { ...base, amountMinor: -100 },
        { ...base, amountMinor: 12.5 },
        { ...base, amountMinor: Number.MAX_SAFE_INTEGER + 1 },
        { ...base, amountMinor: 500, currency: "SG" },
        { ...base, amountMinor: 500, currency: "SGDX" },
        { ...base, amountMinor: 500, currency: "123" },
        { ...base, amountMinor: 500, currency: "" },
        { ...base, priceId: "" },
        { ...base, priceId: "   " },
      ];

      for (const params of invalidCases) {
        try {
          toCheckoutSessionParams(params);
          expect.unreachable("Expected invalid_params error");
        } catch (err) {
          expect(err).toBeInstanceOf(PaymentProviderError);
          expect((err as PaymentProviderError).code).toBe("invalid_params");
        }
      }
    });
  });

  describe("toPortalSessionParams", () => {
    it("builds params for a cus_ customer id", () => {
      const params = toPortalSessionParams({
        customerId: "cus_portal_1",
        returnUrl: "https://app.test/account",
      });

      expect(params).toEqual({
        customer: "cus_portal_1",
        return_url: "https://app.test/account",
      });
    });

    it("rejects non-cus_ customer ids with invalid_params", () => {
      for (const customerId of ["player_1", "", "sub_123"]) {
        try {
          toPortalSessionParams({ customerId, returnUrl: "https://app.test/account" });
          expect.unreachable("Expected invalid_params error");
        } catch (err) {
          expect(err).toBeInstanceOf(PaymentProviderError);
          expect((err as PaymentProviderError).code).toBe("invalid_params");
        }
      }
    });
  });
});
