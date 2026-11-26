import { createHmac } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { stripeProvider } from "./stripe";

const SECRET = "whsec_test_secret";

const signAt = (body: string, timestamp: number, secret = SECRET): string =>
  createHmac("sha256", secret).update(`${timestamp}.${body}`).digest("hex");

describe("stripe payment provider", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("verifies a valid signature and normalizes checkout.session.completed", () => {
    const now = 1_700_000_000;
    const body = JSON.stringify({
      id: "evt_123",
      type: "checkout.session.completed",
      data: { object: { id: "cs_123", customer: "cus_123", amount_total: 1999, currency: "sgd" } },
    });
    const header = `t=${now},v1=${signAt(body, now)}`;
    const result = stripeProvider.verifyWebhook(
      body,
      new Headers({ "stripe-signature": header }),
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
      }),
    });
  });

  it("accepts rotated signatures when a second v1 matches", () => {
    const now = 1_700_000_000;
    const body = JSON.stringify({
      id: "evt_rot",
      type: "customer.subscription.deleted",
      data: { object: { customer: "cus_rot" } },
    });
    const header = `t=${now},v1=deadbeef,v1=${signAt(body, now)}`;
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
      new Headers({ "stripe-signature": `t=${now},v1=${signAt(refundBody, now)}` }),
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
      new Headers({ "stripe-signature": `t=${now},v1=${signAt(disputeBody, now)}` }),
      now,
    );
    expect(dispute.ok).toBe(true);
    if (dispute.ok) {
      expect(dispute.event.type).toBe("payment.disputed");
      expect(dispute.event.customerId).toBeNull();
      expect(dispute.event.amountMinor).toBe(2500);
      expect(dispute.event.currency).toBe("EUR");
    }
  });

  it("rejects non-integer amounts, negative amounts, and missing currency on money events", () => {
    const now = 1_700_000_000;
    const badPayloads = [
      {
        id: "evt_float",
        type: "checkout.session.completed",
        data: { object: { amount_total: 19.99, currency: "usd" } },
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
        data: { object: { amount_total: 500 } },
      },
    ];

    for (const payload of badPayloads) {
      const body = JSON.stringify(payload);
      expect(
        stripeProvider.verifyWebhook(
          body,
          new Headers({ "stripe-signature": `t=${now},v1=${signAt(body, now)}` }),
          now,
        ),
      ).toMatchObject({ ok: false, status: 400 });
    }
  });

  it("rejects missing header, bad signature, and timestamps outside 5-minute tolerance", () => {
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
    ).toMatchObject({ ok: false, status: 400 });

    const expiredTs = now - 301;
    expect(
      stripeProvider.verifyWebhook(
        body,
        new Headers({ "stripe-signature": `t=${expiredTs},v1=${signAt(body, expiredTs)}` }),
        now,
      ),
    ).toMatchObject({ ok: false, status: 400 });

    const futureTs = now + 301;
    expect(
      stripeProvider.verifyWebhook(
        body,
        new Headers({ "stripe-signature": `t=${futureTs},v1=${signAt(body, futureTs)}` }),
        now,
      ),
    ).toMatchObject({ ok: false, status: 400 });
  });

  it("returns 400 on malformed JSON or invalid event shape even with a valid signature", () => {
    const now = 1_700_000_000;
    const badJson = "{not-json";
    expect(
      stripeProvider.verifyWebhook(
        badJson,
        new Headers({ "stripe-signature": `t=${now},v1=${signAt(badJson, now)}` }),
        now,
      ),
    ).toMatchObject({ ok: false, status: 400 });

    const missingId = JSON.stringify({ type: "checkout.session.completed" });
    expect(
      stripeProvider.verifyWebhook(
        missingId,
        new Headers({ "stripe-signature": `t=${now},v1=${signAt(missingId, now)}` }),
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
          amount_total: 1000,
          currency: "usd",
        },
      },
    });
    const withRef = stripeProvider.verifyWebhook(
      withRefBody,
      new Headers({ "stripe-signature": `t=${now},v1=${signAt(withRefBody, now)}` }),
      now,
    );
    expect(withRef.ok).toBe(true);
    if (withRef.ok) {
      expect(withRef.event.clientReferenceId).toBe("player_42");
    }

    const withoutRefBody = JSON.stringify({
      id: "evt_ref_2",
      type: "checkout.session.completed",
      data: { object: { id: "cs_noref", amount_total: 1000, currency: "usd" } },
    });
    const withoutRef = stripeProvider.verifyWebhook(
      withoutRefBody,
      new Headers({ "stripe-signature": `t=${now},v1=${signAt(withoutRefBody, now)}` }),
      now,
    );
    expect(withoutRef.ok).toBe(true);
    if (withoutRef.ok) {
      expect(withoutRef.event.clientReferenceId).toBeNull();
    }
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

  it("creates checkout and billing portal sessions via Stripe REST API", async () => {
    vi.resetModules();
    vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_123");
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ id: "cs_test_1", url: "https://checkout.stripe.com/c/1" }), {
          status: 200,
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ url: "https://billing.stripe.com/p/1" }), {
          status: 200,
        }),
      );
    vi.stubGlobal("fetch", fetchMock);

    const { stripeProvider: configured } = await import("./stripe");

    const checkout = await configured.createCheckout({
      customerId: "player_99",
      amountMinor: 2500,
      currency: "SGD",
      idempotencyKey: "idem_checkout",
      successUrl: "https://app.test/s",
      cancelUrl: "https://app.test/c",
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
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("throws provider_error when 2xx Stripe replies lack expected id or url", async () => {
    vi.resetModules();
    vi.stubEnv("STRIPE_SECRET_KEY", "rk_live_123");
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(JSON.stringify({ id: "cs_only" }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({}), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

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
