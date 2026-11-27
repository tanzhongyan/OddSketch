import Stripe from "stripe";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PaymentProviderError } from "../errors";
import { createStripeClient, getWebhookVerifier, toPaymentError } from "./stripe-client";

describe("stripe-client", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  describe("getStripe", () => {
    it("throws not_configured without STRIPE_SECRET_KEY and makes no HTTP call", async () => {
      vi.resetModules();
      vi.stubEnv("STRIPE_SECRET_KEY", "");
      const fetchSpy = vi.fn<typeof fetch>();
      vi.stubGlobal("fetch", fetchSpy);

      const { getStripe } = await import("./stripe-client");
      const { PaymentProviderError: ResetPaymentProviderError } = await import("../errors");
      expect(() => getStripe()).toThrowError(ResetPaymentProviderError);
      try {
        getStripe();
      } catch (err) {
        expect((err as PaymentProviderError).code).toBe("not_configured");
      }
      expect(fetchSpy).not.toHaveBeenCalled();
    });

    it("returns the same client instance for the same key", async () => {
      vi.resetModules();
      vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_same");
      const { getStripe } = await import("./stripe-client");

      const first = getStripe();
      const second = getStripe();
      expect(first).toBe(second);
    });
  });

  describe("createStripeClient", () => {
    it("sends the package's pinned Stripe.API_VERSION by default", async () => {
      const fakeFetch = vi.fn<typeof fetch>().mockResolvedValue(
        new Response(JSON.stringify({ id: "cs_1", url: "https://checkout.stripe.com/1" }), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
      );
      const client = createStripeClient("sk_test_ver", Stripe.createFetchHttpClient(fakeFetch));
      await client.checkout.sessions.create({
        mode: "payment",
        line_items: [{ price: "price_1", quantity: 1 }],
        success_url: "https://app.test/s",
        cancel_url: "https://app.test/c",
      });

      const [, init] = fakeFetch.mock.calls[0] ?? [];
      const headers = new Headers(init?.headers);
      expect(headers.get("stripe-version")).toBe(Stripe.API_VERSION);
    });
  });

  describe("getWebhookVerifier", () => {
    it("is available without STRIPE_SECRET_KEY", async () => {
      vi.resetModules();
      vi.stubEnv("STRIPE_SECRET_KEY", "");
      const { getWebhookVerifier: loadVerifier } = await import("./stripe-client");
      const verifier = loadVerifier();
      expect(typeof verifier.constructEvent).toBe("function");
    });

    it("returns a working webhook verifier", () => {
      const verifier = getWebhookVerifier();
      const payload = JSON.stringify({ id: "evt_1", type: "checkout.session.completed" });
      const header = verifier.generateTestHeaderString({
        payload,
        secret: "whsec_test",
      });
      const event = verifier.constructEvent(payload, header, "whsec_test");
      expect(event.id).toBe("evt_1");
    });
  });

  describe("toPaymentError", () => {
    it("passes through an existing PaymentProviderError", () => {
      const original = new PaymentProviderError("invalid_params", "bad input");
      expect(toPaymentError(original)).toBe(original);
    });

    it("maps StripeConnectionError to timeout", () => {
      const err = new Stripe.errors.StripeConnectionError({
        message: "Connection error",
        detail: new Error("ECONNRESET"),
      });
      const mapped = toPaymentError(err);
      expect(mapped).toBeInstanceOf(PaymentProviderError);
      expect(mapped.code).toBe("timeout");
    });

    it("maps StripeError subclasses to provider_error with status and providerType", () => {
      const invalidReq = new Stripe.errors.StripeInvalidRequestError({
        message: "No such price",
        statusCode: 400,
        type: "invalid_request_error",
      });
      const mappedInvalid = toPaymentError(invalidReq);
      expect(mappedInvalid.code).toBe("provider_error");
      expect(mappedInvalid.message).toBe("No such price");
      expect(mappedInvalid.details).toEqual({
        status: 400,
        providerType: "invalid_request_error",
      });

      const apiErr = new Stripe.errors.StripeAPIError({
        message: "Internal error",
        statusCode: 500,
        type: "api_error",
      });
      const mappedApi = toPaymentError(apiErr);
      expect(mappedApi.code).toBe("provider_error");
      expect(mappedApi.details).toEqual({
        status: 500,
        providerType: "api_error",
      });
    });

    it("maps unknown errors to provider_error with a fixed message", () => {
      const mapped = toPaymentError(new Error("sk_test_secret_should_not_leak"));
      expect(mapped).toBeInstanceOf(PaymentProviderError);
      expect(mapped.code).toBe("provider_error");
      expect(mapped.message).toBe("Stripe request failed");
      expect(mapped.message).not.toContain("sk_test_");
    });
  });
});
