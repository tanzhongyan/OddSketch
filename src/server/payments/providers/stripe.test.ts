import Stripe from "stripe";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PaymentProviderError } from "../errors";
import { stripeProvider } from "./stripe";
import { getWebhookVerifier } from "./stripe-client";

const SECRET = "whsec_test_secret";

const signHeader = (payload: string, timestamp: number, secret = SECRET): string =>
  getWebhookVerifier().generateTestHeaderString({ payload, secret, timestamp });

describe("stripe payment provider", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("verifies a valid signature and normalizes paid checkout.session.completed", () => {
    const now = 1_700_000_000;
    const body = JSON.stringify({
      id: "evt_123",
      type: "checkout.session.completed",
      data: {
        object: {
          id: "cs_123",
          customer: "cus_123",
          payment_status: "paid",
          amount_total: 1999,
          currency: "sgd",
        },
      },
    });
    const result = stripeProvider.verifyWebhook(
      body,
      new Headers({ "stripe-signature": signHeader(body, now) }),
      now,
    );

    expect(result).toEqual({
      ok: true,
      event: expect.objectContaining({
        eventId: "evt_123",
        provider: "stripe",
        type: "checkout.completed",
        rawType: "checkout.session.completed",
        customerId: "cus_123",
        clientReferenceId: null,
        amountMinor: 1999,
        currency: "SGD",
        sessionId: "cs_123",
        dispute: null,
      }),
    });
  });

  it("does not treat unpaid or missing payment_status checkout.session.completed as paid", () => {
    const now = 1_700_000_000;
    const verify = (body: string) =>
      stripeProvider.verifyWebhook(
        body,
        new Headers({ "stripe-signature": signHeader(body, now) }),
        now,
      );

    const unpaid = verify(
      JSON.stringify({
        id: "evt_paynow_pending",
        type: "checkout.session.completed",
        data: {
          object: {
            id: "cs_paynow",
            payment_status: "unpaid",
            amount_total: 1500,
            currency: "sgd",
          },
        },
      }),
    );
    expect(unpaid.ok && unpaid.event).toMatchObject({
      type: "unhandled",
      rawType: "checkout.session.completed",
      dispute: null,
    });

    const missingStatus = verify(
      JSON.stringify({
        id: "evt_missing_status",
        type: "checkout.session.completed",
        data: { object: { id: "cs_none", amount_total: 1500, currency: "sgd" } },
      }),
    );
    expect(missingStatus.ok && missingStatus.event).toMatchObject({ type: "unhandled" });
  });

  it("normalizes checkout.session.async_payment_succeeded as checkout.completed", () => {
    const now = 1_700_000_000;
    const body = JSON.stringify({
      id: "evt_async_paid",
      type: "checkout.session.async_payment_succeeded",
      data: {
        object: {
          id: "cs_paynow",
          customer: "cus_paynow",
          payment_status: "paid",
          amount_total: 1500,
          currency: "sgd",
          metadata: { orderId: "order-async" },
        },
      },
    });
    const result = stripeProvider.verifyWebhook(
      body,
      new Headers({ "stripe-signature": signHeader(body, now) }),
      now,
    );
    expect(result).toEqual({
      ok: true,
      event: expect.objectContaining({
        eventId: "evt_async_paid",
        type: "checkout.completed",
        rawType: "checkout.session.async_payment_succeeded",
        amountMinor: 1500,
        currency: "SGD",
        sessionId: "cs_paynow",
        metadata: { orderId: "order-async" },
      }),
    });

    const notPaid = stripeProvider.verifyWebhook(
      JSON.stringify({
        id: "evt_async_missing_paid",
        type: "checkout.session.async_payment_succeeded",
        data: { object: { id: "cs_paynow_other", payment_status: "no_payment_required" } },
      }),
      new Headers({
        "stripe-signature": signHeader(
          JSON.stringify({
            id: "evt_async_missing_paid",
            type: "checkout.session.async_payment_succeeded",
            data: { object: { id: "cs_paynow_other", payment_status: "no_payment_required" } },
          }),
          now,
        ),
      }),
      now,
    );
    expect(notPaid.ok && notPaid.event).toMatchObject({ type: "unhandled", dispute: null });
  });

  it("accepts rotated signatures when a second v1 matches", () => {
    const now = 1_700_000_000;
    const body = JSON.stringify({
      id: "evt_rot",
      type: "customer.subscription.deleted",
      data: { object: { customer: "cus_rot" } },
    });
    const validHeader = signHeader(body, now);
    const header = validHeader.replace(",v1=", ",v1=deadbeef,v1=");
    const result = stripeProvider.verifyWebhook(
      body,
      new Headers({ "stripe-signature": header }),
      now,
    );

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.event.type).toBe("subscription.cancelled");
    }
  });

  it("normalizes refund and dispute events", () => {
    const now = 1_700_000_000;
    const refundBody = JSON.stringify({
      id: "evt_ref",
      type: "charge.refunded",
      data: { object: { customer: "cus_1", amount_refunded: 500, currency: "usd" } },
    });
    const refund = stripeProvider.verifyWebhook(
      refundBody,
      new Headers({ "stripe-signature": signHeader(refundBody, now) }),
      now,
    );
    expect(refund.ok).toBe(true);
    if (refund.ok) expect(refund.event.type).toBe("payment.refunded");

    const disputeBody = JSON.stringify({
      id: "evt_disp",
      type: "charge.dispute.created",
      data: { object: { amount: 2500, currency: "eur" } },
    });
    const dispute = stripeProvider.verifyWebhook(
      disputeBody,
      new Headers({ "stripe-signature": signHeader(disputeBody, now) }),
      now,
    );
    expect(dispute.ok).toBe(true);
    if (dispute.ok) {
      expect(dispute.event.type).toBe("payment.disputed");
      expect(dispute.event.dispute).toBe("opened");
      expect(dispute.event.customerId).toBeNull();
      expect(dispute.event.amountMinor).toBe(2500);
      expect(dispute.event.currency).toBe("EUR");
    }

    const verify = (body: string) =>
      stripeProvider.verifyWebhook(
        body,
        new Headers({ "stripe-signature": signHeader(body, now) }),
        now,
      );

    const won = verify(
      JSON.stringify({
        id: "evt_disp_won",
        type: "charge.dispute.closed",
        data: {
          object: {
            id: "dp_1",
            status: "won",
            amount: 1500,
            currency: "sgd",
            charge: { metadata: { orderId: "order-from-charge" } },
          },
        },
      }),
    );
    expect(won.ok && won.event).toMatchObject({
      type: "payment.disputed",
      dispute: "won",
      amountMinor: 1500,
      currency: "SGD",
      metadata: { orderId: "order-from-charge" },
    });

    const lost = verify(
      JSON.stringify({
        id: "evt_disp_lost",
        type: "charge.dispute.closed",
        data: { object: { id: "dp_2", status: "lost", amount: 1500, currency: "sgd" } },
      }),
    );
    expect(lost.ok && lost.event).toMatchObject({
      type: "payment.disputed",
      dispute: "lost",
    });

    const otherStatus = verify(
      JSON.stringify({
        id: "evt_disp_other",
        type: "charge.dispute.closed",
        data: { object: { id: "dp_3", status: "under_review", amount: 1500, currency: "sgd" } },
      }),
    );
    expect(otherStatus.ok && otherStatus.event).toMatchObject({
      type: "unhandled",
      dispute: null,
    });

    const warningClosed = verify(
      JSON.stringify({
        id: "evt_disp_warning_closed",
        type: "charge.dispute.closed",
        data: { object: { id: "dp_4", status: "warning_closed", amount: 1500, currency: "sgd" } },
      }),
    );
    expect(warningClosed.ok && warningClosed.event).toMatchObject({
      type: "payment.disputed",
      dispute: "won",
      amountMinor: 1500,
      currency: "SGD",
    });
  });

  it("resolveEventMetadata resolves unexpanded Stripe Dispute metadata from PaymentIntent or Charge", async () => {
    vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_resolve");
    const fakeFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ id: "pi_1", metadata: { orderId: "ord-pi" } }), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ id: "pi_2", metadata: {} }), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ id: "ch_2", metadata: { orderId: "ord-ch" } }), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
      );

    vi.resetModules();
    vi.doMock("./stripe-client", async () => {
      const actual = await vi.importActual<typeof import("./stripe-client")>("./stripe-client");
      return {
        ...actual,
        getStripe: () =>
          actual.createStripeClient("sk_test_resolve", Stripe.createFetchHttpClient(fakeFetch)),
      };
    });

    try {
      const { stripeProvider: configured } = await import("./stripe");
      const baseEvent = {
        eventId: "evt_disp_raw",
        provider: "stripe",
        type: "payment.disputed" as const,
        rawType: "charge.dispute.created",
        customerId: null,
        clientReferenceId: null,
        amountMinor: 1500,
        currency: "SGD",
        metadata: {},
        refund: null,
        dispute: "opened" as const,
        payload: {
          data: { object: { id: "dp_raw", payment_intent: "pi_1", charge: "ch_1", metadata: {} } },
        },
      };

      await expect(configured.resolveEventMetadata?.(baseEvent)).resolves.toEqual({
        orderId: "ord-pi",
      });
      await expect(
        configured.resolveEventMetadata?.({
          ...baseEvent,
          payload: {
            data: {
              object: { id: "dp_raw2", payment_intent: "pi_2", charge: "ch_2", metadata: {} },
            },
          },
        }),
      ).resolves.toEqual({ orderId: "ord-ch" });
    } finally {
      vi.doUnmock("./stripe-client");
    }
  });

  it("rejects non-integer amounts, negative amounts, and missing currency on money events", () => {
    const now = 1_700_000_000;
    const badPayloads = [
      {
        id: "evt_float",
        type: "checkout.session.completed",
        data: { object: { payment_status: "paid", amount_total: 19.99, currency: "usd" } },
      },
      {
        id: "evt_neg",
        type: "charge.refunded",
        data: { object: { amount_refunded: -10, currency: "usd" } },
      },
      {
        id: "evt_str",
        type: "charge.dispute.created",
        data: { object: { amount: "100", currency: "usd" } },
      },
      {
        id: "evt_missing_currency",
        type: "checkout.session.completed",
        data: { object: { payment_status: "paid", amount_total: 500 } },
      },
    ];

    for (const payload of badPayloads) {
      const body = JSON.stringify(payload);
      expect(
        stripeProvider.verifyWebhook(
          body,
          new Headers({ "stripe-signature": signHeader(body, now) }),
          now,
        ),
      ).toMatchObject({ ok: false, status: 400 });
    }
  });

  it("rejects missing header, bad signature, wrong secret, and timestamps outside 5-minute tolerance", () => {
    const now = 1_700_000_000;
    const body = JSON.stringify({ id: "evt_1", type: "checkout.session.completed", data: {} });

    expect(stripeProvider.verifyWebhook(body, new Headers(), now)).toMatchObject({
      ok: false,
      status: 400,
    });
    expect(
      stripeProvider.verifyWebhook(
        body,
        new Headers({ "stripe-signature": `t=${now},v1=00` }),
        now,
      ),
    ).toMatchObject({ ok: false, status: 400, reason: "Bad signature" });
    expect(
      stripeProvider.verifyWebhook(
        body,
        new Headers({ "stripe-signature": signHeader(body, now, "whsec_wrong") }),
        now,
      ),
    ).toMatchObject({ ok: false, status: 400, reason: "Bad signature" });

    const expiredTs = now - 301;
    expect(
      stripeProvider.verifyWebhook(
        body,
        new Headers({ "stripe-signature": signHeader(body, expiredTs) }),
        now,
      ),
    ).toMatchObject({ ok: false, status: 400, reason: "Bad signature" });

    const futureTs = now + 301;
    expect(
      stripeProvider.verifyWebhook(
        body,
        new Headers({ "stripe-signature": signHeader(body, futureTs) }),
        now,
      ),
    ).toMatchObject({ ok: false, status: 400, reason: "Signature timestamp outside tolerance" });
  });

  it("returns 400 on malformed JSON or invalid event shape even with a valid signature", () => {
    const now = 1_700_000_000;
    const badJson = "{not-json";
    expect(
      stripeProvider.verifyWebhook(
        badJson,
        new Headers({ "stripe-signature": signHeader(badJson, now) }),
        now,
      ),
    ).toMatchObject({ ok: false, status: 400 });

    const missingId = JSON.stringify({ type: "checkout.session.completed" });
    expect(
      stripeProvider.verifyWebhook(
        missingId,
        new Headers({ "stripe-signature": signHeader(missingId, now) }),
        now,
      ),
    ).toMatchObject({ ok: false, status: 400 });
  });

  it("returns 503 when STRIPE_WEBHOOK_SECRET is unset", async () => {
    vi.resetModules();
    vi.stubEnv("STRIPE_WEBHOOK_SECRET", "");
    const { stripeProvider: unconfigured } = await import("./stripe");
    expect(unconfigured.isConfigured()).toBe(false);
    expect(unconfigured.verifyWebhook("{}", new Headers())).toMatchObject({
      ok: false,
      status: 503,
    });
  });

  it("carries client_reference_id on webhook events when present and null when absent", () => {
    const now = 1_700_000_000;
    const withRefBody = JSON.stringify({
      id: "evt_ref_1",
      type: "checkout.session.completed",
      data: {
        object: {
          id: "cs_ref",
          customer: null,
          client_reference_id: "player_42",
          payment_status: "paid",
          amount_total: 1000,
          currency: "usd",
        },
      },
    });
    const withRef = stripeProvider.verifyWebhook(
      withRefBody,
      new Headers({ "stripe-signature": signHeader(withRefBody, now) }),
      now,
    );
    expect(withRef.ok).toBe(true);
    if (withRef.ok) {
      expect(withRef.event.clientReferenceId).toBe("player_42");
    }

    const withoutRefBody = JSON.stringify({
      id: "evt_ref_2",
      type: "checkout.session.completed",
      data: {
        object: { id: "cs_noref", payment_status: "paid", amount_total: 1000, currency: "usd" },
      },
    });
    const withoutRef = stripeProvider.verifyWebhook(
      withoutRefBody,
      new Headers({ "stripe-signature": signHeader(withoutRefBody, now) }),
      now,
    );
    expect(withoutRef.ok).toBe(true);
    if (withoutRef.ok) {
      expect(withoutRef.event.clientReferenceId).toBeNull();
    }
  });

  it("normalises string metadata and whether a refund was full", () => {
    const now = 1_700_000_000;
    const verify = (body: string) =>
      stripeProvider.verifyWebhook(
        body,
        new Headers({ "stripe-signature": signHeader(body, now) }),
        now,
      );
    const refund = (id: string, refunded: boolean) =>
      JSON.stringify({
        id,
        type: "charge.refunded",
        data: {
          object: {
            id: "ch_1",
            amount: 1500,
            amount_refunded: refunded ? 1500 : 500,
            refunded,
            currency: "sgd",
            metadata: { orderId: "order-1", count: 3 },
          },
        },
      });

    const full = verify(refund("evt_full", true));
    const partial = verify(refund("evt_partial", false));
    const checkout = verify(
      JSON.stringify({
        id: "evt_paid",
        type: "checkout.session.completed",
        data: {
          object: { id: "cs_1", payment_status: "paid", amount_total: 1500, currency: "sgd" },
        },
      }),
    );

    expect(full.ok && full.event).toMatchObject({
      type: "payment.refunded",
      refund: "full",
      metadata: { orderId: "order-1" },
    });
    expect(partial.ok && partial.event).toMatchObject({ refund: "partial" });
    expect(checkout.ok && checkout.event).toMatchObject({ refund: null, metadata: {} });
  });

  it("fails createCheckout and createBillingPortal with not_configured when STRIPE_SECRET_KEY is unset", async () => {
    vi.resetModules();
    vi.stubEnv("STRIPE_SECRET_KEY", "");
    const fetchSpy = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", fetchSpy);

    const { stripeProvider: unconfigured } = await import("./stripe");
    await expect(
      unconfigured.createCheckout({
        customerId: "player_1",
        amountMinor: 500,
        currency: "usd",
        successUrl: "https://app.test/s",
        cancelUrl: "https://app.test/c",
      }),
    ).rejects.toMatchObject({ name: "PaymentProviderError", code: "not_configured" });

    await expect(
      unconfigured.createBillingPortal({
        customerId: "cus_1",
        returnUrl: "https://app.test/account",
      }),
    ).rejects.toMatchObject({ name: "PaymentProviderError", code: "not_configured" });

    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("creates checkout and billing portal sessions through the Stripe SDK", async () => {
    const fakeFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ id: "cs_test_1", url: "https://checkout.stripe.com/c/1" }), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ url: "https://billing.stripe.com/p/1" }), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
      );

    vi.resetModules();
    vi.doMock("./stripe-client", async () => {
      const actual = await vi.importActual<typeof import("./stripe-client")>("./stripe-client");
      return {
        ...actual,
        getStripe: () =>
          actual.createStripeClient("sk_test_x", Stripe.createFetchHttpClient(fakeFetch)),
      };
    });

    const { stripeProvider: configured } = await import("./stripe");

    const checkout = await configured.createCheckout({
      customerId: "player_99",
      amountMinor: 2500,
      currency: "SGD",
      idempotencyKey: "idem_checkout",
      successUrl: "https://app.test/s",
      cancelUrl: "https://app.test/c",
      metadata: { pack: "pro" },
    });
    expect(checkout).toEqual({
      checkoutUrl: "https://checkout.stripe.com/c/1",
      sessionId: "cs_test_1",
    });

    const portal = await configured.createBillingPortal({
      customerId: "cus_99",
      returnUrl: "https://app.test/account",
    });
    expect(portal).toEqual({ portalUrl: "https://billing.stripe.com/p/1" });

    expect(fakeFetch).toHaveBeenCalledTimes(2);

    const [checkoutUrl, checkoutInit] = fakeFetch.mock.calls[0] ?? [];
    expect(new URL(String(checkoutUrl)).pathname).toBe("/v1/checkout/sessions");
    expect(checkoutInit?.method).toBe("POST");
    const checkoutHeaders = new Headers(checkoutInit?.headers);
    expect(checkoutHeaders.get("idempotency-key")).toBe("idem_checkout");
    const checkoutForm = new URLSearchParams(String(checkoutInit?.body));
    expect(checkoutForm.get("line_items[0][price_data][unit_amount]")).toBe("2500");
    expect(checkoutForm.get("client_reference_id")).toBe("player_99");
    expect(checkoutForm.get("metadata[pack]")).toBe("pro");

    const [portalUrl, portalInit] = fakeFetch.mock.calls[1] ?? [];
    expect(new URL(String(portalUrl)).pathname).toBe("/v1/billing_portal/sessions");
    expect(portalInit?.method).toBe("POST");
    const portalForm = new URLSearchParams(String(portalInit?.body));
    expect(portalForm.get("customer")).toBe("cus_99");

    vi.doUnmock("./stripe-client");
  });

  it("throws provider_error when 2xx Stripe replies lack expected id or url", async () => {
    const fakeFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ id: "cs_only" }), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({}), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
      );

    vi.resetModules();
    vi.doMock("./stripe-client", async () => {
      const actual = await vi.importActual<typeof import("./stripe-client")>("./stripe-client");
      return {
        ...actual,
        getStripe: () =>
          actual.createStripeClient("rk_live_123", Stripe.createFetchHttpClient(fakeFetch)),
      };
    });

    const { stripeProvider: configured } = await import("./stripe");

    await expect(
      configured.createCheckout({
        customerId: "cus_1",
        priceId: "price_1",
        currency: "usd",
        successUrl: "https://app.test/s",
        cancelUrl: "https://app.test/c",
      }),
    ).rejects.toMatchObject({ name: "PaymentProviderError", code: "provider_error" });

    await expect(
      configured.createBillingPortal({
        customerId: "cus_1",
        returnUrl: "https://app.test/account",
      }),
    ).rejects.toMatchObject({ name: "PaymentProviderError", code: "provider_error" });

    vi.doUnmock("./stripe-client");
  });

  it("maps 400, 500, and rejecting fetch responses to PaymentProviderError without leaking the key", async () => {
    const secretKey = "sk_test_never_leak_key";
    const fakeFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: { type: "invalid_request_error", message: "bad" },
          }),
          { status: 400, headers: { "content-type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(new Response("<html>Bad Gateway</html>", { status: 500 }))
      .mockRejectedValueOnce(new Error("network down"));

    vi.resetModules();
    vi.doMock("./stripe-client", async () => {
      const actual = await vi.importActual<typeof import("./stripe-client")>("./stripe-client");
      return {
        ...actual,
        getStripe: () =>
          new Stripe(secretKey, {
            httpClient: Stripe.createFetchHttpClient(fakeFetch),
            maxNetworkRetries: 0,
          }),
      };
    });

    const { stripeProvider: configured } = await import("./stripe");
    const { PaymentProviderError: ResetPaymentProviderError } = await import("../errors");
    const checkoutInput = {
      customerId: "cus_1",
      priceId: "price_1",
      currency: "usd",
      successUrl: "https://app.test/s",
      cancelUrl: "https://app.test/c",
    };

    await expect(configured.createCheckout(checkoutInput)).rejects.toSatisfy((err: unknown) => {
      expect(err).toBeInstanceOf(ResetPaymentProviderError);
      const e = err as PaymentProviderError;
      expect(e.code).toBe("provider_error");
      expect(e.details).toEqual({ status: 400, providerType: "invalid_request_error" });
      expect(e.message).not.toContain(secretKey);
      return true;
    });

    await expect(configured.createCheckout(checkoutInput)).rejects.toSatisfy((err: unknown) => {
      expect(err).toBeInstanceOf(ResetPaymentProviderError);
      const e = err as PaymentProviderError;
      expect(e.code).toBe("provider_error");
      expect(e.message).not.toContain(secretKey);
      return true;
    });

    await expect(configured.createCheckout(checkoutInput)).rejects.toSatisfy((err: unknown) => {
      expect(err).toBeInstanceOf(ResetPaymentProviderError);
      const e = err as PaymentProviderError;
      expect(e.code).toBe("timeout");
      expect(e.message).not.toContain(secretKey);
      return true;
    });

    vi.doUnmock("./stripe-client");
  });

  it("validates STRIPE_SECRET_KEY format in env schema", async () => {
    for (const validKey of ["sk_test_abc", "rk_live_xyz"]) {
      vi.resetModules();
      vi.stubEnv("STRIPE_SECRET_KEY", validKey);
      const { env: loaded } = await import("~/shared/config/env");
      expect(loaded.STRIPE_SECRET_KEY).toBe(validKey);
    }

    vi.resetModules();
    vi.stubEnv("STRIPE_SECRET_KEY", "pk_test_not_allowed");
    await expect(import("~/shared/config/env")).rejects.toThrow();
  });
});
