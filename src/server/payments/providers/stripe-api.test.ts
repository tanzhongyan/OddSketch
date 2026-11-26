import { describe, expect, it, vi } from "vitest";
import { PaymentProviderError } from "../errors";
import {
  buildCheckoutForm,
  buildPortalForm,
  encodeForm,
  STRIPE_API_BASE,
  STRIPE_API_VERSION,
  STRIPE_TIMEOUT_MS,
  stripePost,
} from "./stripe-api";

const toEntries = (params: URLSearchParams): Record<string, string> =>
  Object.fromEntries(params.entries());

describe("stripe-api", () => {
  describe("constants", () => {
    it("pins Stripe API base, version, and timeout", () => {
      expect(STRIPE_API_BASE).toBe("https://api.stripe.com");
      expect(STRIPE_API_VERSION).toBe("2024-06-20");
      expect(STRIPE_TIMEOUT_MS).toBe(10_000);
    });
  });

  describe("encodeForm", () => {
    it("flattens nested objects and arrays and skips undefined", () => {
      const form = encodeForm({
        mode: "payment",
        line_items: [
          {
            price_data: { currency: "sgd", unit_amount: 1999 },
            quantity: 1,
          },
        ],
        metadata: { orderId: "ord_1", skipped: undefined },
        empty: undefined,
      });

      expect(toEntries(form)).toEqual({
        mode: "payment",
        "line_items[0][price_data][currency]": "sgd",
        "line_items[0][price_data][unit_amount]": "1999",
        "line_items[0][quantity]": "1",
        "metadata[orderId]": "ord_1",
      });
    });

    it("supports an optional top-level prefix", () => {
      const form = encodeForm({ a: "1", b: 2 }, "root");
      expect(toEntries(form)).toEqual({
        "root[a]": "1",
        "root[b]": "2",
      });
    });
  });

  describe("buildCheckoutForm", () => {
    it("builds form entries for inline amountMinor with default productName and client_reference_id", () => {
      const form = buildCheckoutForm({
        customerId: "player_123",
        amountMinor: 1500,
        currency: "SGD",
        successUrl: "https://app.test/success",
        cancelUrl: "https://app.test/cancel",
        metadata: { pack: "starter" },
      });

      expect(toEntries(form)).toEqual({
        mode: "payment",
        client_reference_id: "player_123",
        "line_items[0][price_data][currency]": "sgd",
        "line_items[0][price_data][unit_amount]": "1500",
        "line_items[0][price_data][product_data][name]": "OddSketch purchase",
        "line_items[0][quantity]": "1",
        success_url: "https://app.test/success",
        cancel_url: "https://app.test/cancel",
        "metadata[pack]": "starter",
      });
    });

    it("uses custom productName when provided", () => {
      const form = buildCheckoutForm({
        customerId: "player_123",
        amountMinor: 500,
        currency: "usd",
        productName: "Credit Pack",
        successUrl: "https://app.test/success",
        cancelUrl: "https://app.test/cancel",
      });

      expect(form.get("line_items[0][price_data][product_data][name]")).toBe("Credit Pack");
    });

    it("builds form entries for priceId in payment mode with cus_ customer", () => {
      const form = buildCheckoutForm({
        customerId: "cus_abc",
        priceId: "price_123",
        currency: "USD",
        successUrl: "https://app.test/success",
        cancelUrl: "https://app.test/cancel",
      });

      expect(toEntries(form)).toEqual({
        mode: "payment",
        customer: "cus_abc",
        "line_items[0][price]": "price_123",
        "line_items[0][quantity]": "1",
        success_url: "https://app.test/success",
        cancel_url: "https://app.test/cancel",
      });
    });

    it("builds form entries for subscription mode with priceId", () => {
      const form = buildCheckoutForm({
        customerId: "cus_sub",
        priceId: "price_pro",
        mode: "subscription",
        currency: "eur",
        successUrl: "https://app.test/success",
        cancelUrl: "https://app.test/cancel",
      });

      expect(toEntries(form)).toEqual({
        mode: "subscription",
        customer: "cus_sub",
        "line_items[0][price]": "price_pro",
        "line_items[0][quantity]": "1",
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
      ];

      for (const params of invalidCases) {
        try {
          buildCheckoutForm(params);
          expect.unreachable("Expected invalid_params error");
        } catch (err) {
          expect(err).toBeInstanceOf(PaymentProviderError);
          expect((err as PaymentProviderError).code).toBe("invalid_params");
        }
      }
    });
  });

  describe("buildPortalForm", () => {
    it("builds form for a cus_ customer id", () => {
      const form = buildPortalForm({
        customerId: "cus_portal_1",
        returnUrl: "https://app.test/account",
      });

      expect(toEntries(form)).toEqual({
        customer: "cus_portal_1",
        return_url: "https://app.test/account",
      });
    });

    it("rejects non-cus_ customer ids with invalid_params", () => {
      for (const customerId of ["player_1", "", "sub_123"]) {
        try {
          buildPortalForm({ customerId, returnUrl: "https://app.test/account" });
          expect.unreachable("Expected invalid_params error");
        } catch (err) {
          expect(err).toBeInstanceOf(PaymentProviderError);
          expect((err as PaymentProviderError).code).toBe("invalid_params");
        }
      }
    });
  });

  describe("stripePost", () => {
    it("sends POST with expected URL, headers, and form body", async () => {
      const fakeFetch = vi.fn<typeof fetch>().mockResolvedValue(
        new Response(JSON.stringify({ id: "cs_1", url: "https://checkout.stripe.com/1" }), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
      );

      const form = new URLSearchParams({ mode: "payment" });
      const res = await stripePost<{ id: string; url: string }>("/v1/checkout/sessions", form, {
        secretKey: "sk_test_secret_123",
        idempotencyKey: "idem_1",
        fetchImpl: fakeFetch,
      });

      expect(res).toEqual({ id: "cs_1", url: "https://checkout.stripe.com/1" });
      expect(fakeFetch).toHaveBeenCalledTimes(1);

      const [url, init] = fakeFetch.mock.calls[0] ?? [];
      expect(url).toBe("https://api.stripe.com/v1/checkout/sessions");
      expect(init?.method).toBe("POST");
      expect(init?.body).toBe("mode=payment");
      expect(init?.signal).toBeInstanceOf(AbortSignal);
      expect(init?.headers).toEqual({
        Authorization: "Bearer sk_test_secret_123",
        "Content-Type": "application/x-www-form-urlencoded",
        "Stripe-Version": "2024-06-20",
        "Idempotency-Key": "idem_1",
      });
    });

    it("omits Idempotency-Key header when not provided", async () => {
      const fakeFetch = vi
        .fn<typeof fetch>()
        .mockResolvedValue(
          new Response(JSON.stringify({ url: "https://billing.stripe.com/1" }), { status: 200 }),
        );

      await stripePost("/v1/billing_portal/sessions", new URLSearchParams({ customer: "cus_1" }), {
        secretKey: "rk_test_abc",
        fetchImpl: fakeFetch,
      });

      const [, init] = fakeFetch.mock.calls[0] ?? [];
      const headers = init?.headers as Record<string, string>;
      expect("Idempotency-Key" in headers).toBe(false);
    });

    it("maps 400 JSON error body to provider_error with status and providerType", async () => {
      const secretKey = "sk_test_never_leak";
      const fakeFetch = vi.fn<typeof fetch>().mockResolvedValue(
        new Response(
          JSON.stringify({
            error: {
              type: "invalid_request_error",
              message: `No such price (${secretKey})`,
            },
          }),
          { status: 400 },
        ),
      );

      await expect(
        stripePost("/v1/checkout/sessions", new URLSearchParams(), {
          secretKey,
          fetchImpl: fakeFetch,
        }),
      ).rejects.toSatisfy((err: unknown) => {
        expect(err).toBeInstanceOf(PaymentProviderError);
        const e = err as PaymentProviderError;
        expect(e.code).toBe("provider_error");
        expect(e.details).toEqual({ status: 400, providerType: "invalid_request_error" });
        expect(e.message).toContain("No such price");
        expect(e.message).not.toContain(secretKey);
        return true;
      });
    });

    it("maps 500 non-JSON body to provider_error with status", async () => {
      const fakeFetch = vi
        .fn<typeof fetch>()
        .mockResolvedValue(new Response("<html>Bad Gateway</html>", { status: 500 }));

      await expect(
        stripePost("/v1/checkout/sessions", new URLSearchParams(), {
          secretKey: "sk_test_123",
          fetchImpl: fakeFetch,
        }),
      ).rejects.toMatchObject({
        name: "PaymentProviderError",
        code: "provider_error",
        details: { status: 500 },
      });
    });

    it("maps TimeoutError and AbortError rejections to timeout", async () => {
      for (const name of ["TimeoutError", "AbortError"]) {
        const fakeFetch = vi
          .fn<typeof fetch>()
          .mockRejectedValue(new DOMException("The operation was aborted", name));

        await expect(
          stripePost("/v1/checkout/sessions", new URLSearchParams(), {
            secretKey: "sk_test_123",
            fetchImpl: fakeFetch,
          }),
        ).rejects.toMatchObject({
          name: "PaymentProviderError",
          code: "timeout",
        });
      }
    });

    it("maps unexpected fetch errors to provider_error without leaking the secret key", async () => {
      const secretKey = "sk_test_sensitive";
      const fakeFetch = vi
        .fn<typeof fetch>()
        .mockRejectedValue(new Error(`Network down for ${secretKey}`));

      await expect(
        stripePost("/v1/checkout/sessions", new URLSearchParams(), {
          secretKey,
          fetchImpl: fakeFetch,
        }),
      ).rejects.toSatisfy((err: unknown) => {
        expect(err).toBeInstanceOf(PaymentProviderError);
        const e = err as PaymentProviderError;
        expect(e.code).toBe("provider_error");
        expect(e.message).not.toContain(secretKey);
        return true;
      });
    });
  });
});
