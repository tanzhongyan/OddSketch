import Stripe from "stripe";
import { afterEach, describe, expect, it, vi } from "vitest";
import { stripeProvider } from "./stripe";
import { getWebhookVerifier } from "./stripe-client";

const SECRET = "whsec_test_secret";
const NOW = 1_700_000_000;
const ORDER_ID = "7d1c2f0e-3a4b-4c5d-8e6f-0123456789ab";

const signHeader = (payload: string, timestamp: number, secret = SECRET): string =>
  getWebhookVerifier().generateTestHeaderString({ payload, secret, timestamp });

const verify = (body: string, signedAt = NOW, secret = SECRET) =>
  stripeProvider.verifyWebhook(
    body,
    new Headers({ "stripe-signature": signHeader(body, signedAt, secret) }),
    NOW,
  );

const eventBody = (id: string, type: string, object: Record<string, unknown>) =>
  JSON.stringify({ id, type, data: { object } });

const firstEvent = (result: ReturnType<typeof verify>) => {
  if (!result.ok) throw new Error(`expected ok, got ${result.reason}`);
  return result.events[0];
};

describe("stripe order provider", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("maps paid checkout.session.completed to checkout.completed with amount, currency and order id", () => {
    const body = eventBody("evt_123", "checkout.session.completed", {
      id: "cs_123",
      payment_status: "paid",
      amount_total: 1999,
      currency: "sgd",
      metadata: { orderId: ORDER_ID },
    });
    expect(firstEvent(verify(body))).toMatchObject({
      eventId: "evt_123",
      provider: "stripe",
      type: "checkout.completed",
      rawType: "checkout.session.completed",
      providerRef: "cs_123",
      orderId: ORDER_ID,
      amountMinor: 1999,
      currency: "SGD",
    });
  });

  it("does not treat unpaid or missing payment_status checkout.session.completed as paid", () => {
    const unpaid = eventBody("evt_unpaid", "checkout.session.completed", {
      id: "cs_1",
      payment_status: "unpaid",
      amount_total: 1500,
      currency: "sgd",
    });
    expect(firstEvent(verify(unpaid))).toMatchObject({ type: "unhandled" });

    const missing = eventBody("evt_missing", "checkout.session.completed", {
      id: "cs_2",
      amount_total: 1500,
      currency: "sgd",
    });
    expect(firstEvent(verify(missing))).toMatchObject({ type: "unhandled" });
  });

  it("maps checkout.session.async_payment_succeeded (paid) to checkout.completed", () => {
    const body = eventBody("evt_async", "checkout.session.async_payment_succeeded", {
      id: "cs_async",
      payment_status: "paid",
      amount_total: 1500,
      currency: "sgd",
      metadata: { orderId: ORDER_ID },
    });
    expect(firstEvent(verify(body))).toMatchObject({
      type: "checkout.completed",
      amountMinor: 1500,
    });
  });

  it("maps expired and async-failed sessions, and ignores payment_intent.payment_failed", () => {
    expect(
      firstEvent(verify(eventBody("evt_exp", "checkout.session.expired", { id: "cs_e" }))),
    ).toMatchObject({ type: "checkout.expired", providerRef: "cs_e" });
    expect(
      firstEvent(
        verify(eventBody("evt_af", "checkout.session.async_payment_failed", { id: "cs_f" })),
      ),
    ).toMatchObject({ type: "payment.failed" });
    expect(
      firstEvent(verify(eventBody("evt_pf", "payment_intent.payment_failed", { id: "pi_1" }))),
    ).toMatchObject({ type: "unhandled" });
  });

  it("maps refunds to the cumulative total and disputes to opened, won and lost", () => {
    expect(
      firstEvent(
        verify(
          eventBody("evt_ref", "charge.refunded", {
            amount_refunded: 500,
            currency: "usd",
            metadata: { orderId: ORDER_ID },
          }),
        ),
      ),
    ).toMatchObject({ type: "payment.refunded", refundedTotalMinor: 500, orderId: ORDER_ID });

    expect(
      firstEvent(
        verify(eventBody("evt_d", "charge.dispute.created", { amount: 2500, currency: "eur" })),
      ),
    ).toMatchObject({ type: "payment.disputed" });

    expect(
      firstEvent(
        verify(
          eventBody("evt_won", "charge.dispute.closed", {
            status: "won",
            amount: 1500,
            currency: "sgd",
          }),
        ),
      ),
    ).toMatchObject({ type: "dispute.closed", outcome: "won" });
    expect(
      firstEvent(
        verify(
          eventBody("evt_ww", "charge.dispute.closed", {
            status: "warning_closed",
            amount: 1500,
            currency: "sgd",
          }),
        ),
      ),
    ).toMatchObject({ type: "dispute.closed", outcome: "won" });
    expect(
      firstEvent(
        verify(
          eventBody("evt_lost", "charge.dispute.closed", {
            status: "lost",
            amount: 1500,
            currency: "sgd",
          }),
        ),
      ),
    ).toMatchObject({ type: "dispute.closed", outcome: "lost" });
    expect(
      firstEvent(
        verify(
          eventBody("evt_ur", "charge.dispute.closed", {
            status: "under_review",
            amount: 1500,
            currency: "sgd",
          }),
        ),
      ),
    ).toMatchObject({ type: "unhandled" });
  });

  it("accepts rotated signatures when a second v1 matches", () => {
    const body = eventBody("evt_rot", "charge.refunded", { amount_refunded: 1, currency: "sgd" });
    const header = signHeader(body, NOW).replace(",v1=", ",v1=deadbeef,v1=");
    const result = stripeProvider.verifyWebhook(
      body,
      new Headers({ "stripe-signature": header }),
      NOW,
    );
    expect(result.ok).toBe(true);
  });

  it("rejects non-integer, negative or string amounts and a missing currency on money events", () => {
    const bad = [
      eventBody("e1", "checkout.session.completed", {
        payment_status: "paid",
        amount_total: 19.99,
        currency: "usd",
      }),
      eventBody("e2", "charge.refunded", { amount_refunded: -10, currency: "usd" }),
      eventBody("e3", "charge.dispute.created", { amount: "100", currency: "usd" }),
      eventBody("e4", "checkout.session.completed", { payment_status: "paid", amount_total: 500 }),
    ];
    for (const body of bad) {
      expect(verify(body)).toMatchObject({ ok: false, status: 400 });
    }
  });

  it("rejects a missing header, a bad or wrong-secret signature, and timestamps outside tolerance", () => {
    const body = eventBody("evt_1", "checkout.session.completed", {});
    expect(stripeProvider.verifyWebhook(body, new Headers(), NOW)).toMatchObject({
      ok: false,
      status: 400,
    });
    expect(
      stripeProvider.verifyWebhook(
        body,
        new Headers({ "stripe-signature": `t=${NOW},v1=00` }),
        NOW,
      ),
    ).toMatchObject({ ok: false, status: 400, reason: "Bad signature" });
    expect(verify(body, NOW, "whsec_wrong")).toMatchObject({ ok: false, reason: "Bad signature" });
    expect(verify(body, NOW - 301)).toMatchObject({ ok: false, reason: "Bad signature" });
    expect(verify(body, NOW + 301)).toMatchObject({
      ok: false,
      reason: "Signature timestamp outside tolerance",
    });
  });

  it("returns 400 on malformed JSON or a body without an event id, even with a valid signature", () => {
    expect(verify("{not-json")).toMatchObject({ ok: false, status: 400 });
    expect(verify(JSON.stringify({ type: "checkout.session.completed" }))).toMatchObject({
      ok: false,
      status: 400,
    });
  });

  it("answers 503 and is not configured when STRIPE_WEBHOOK_SECRET is unset", async () => {
    vi.resetModules();
    vi.stubEnv("STRIPE_WEBHOOK_SECRET", "");
    const { stripeProvider: unconfigured } = await import("./stripe");
    expect(unconfigured.isConfigured()).toBe(false);
    expect(unconfigured.verifyWebhook("{}", new Headers())).toMatchObject({
      ok: false,
      status: 503,
    });
  });

  it("acknowledges with the JSON body Stripe expects", () => {
    expect(stripeProvider.webhookAck).toBe('{"received":true}');
  });

  it("fails createCheckout and getOrderStatus with not_configured when STRIPE_SECRET_KEY is unset", async () => {
    vi.resetModules();
    vi.stubEnv("STRIPE_SECRET_KEY", "");
    const fetchSpy = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", fetchSpy);
    const { stripeProvider: unconfigured } = await import("./stripe");
    await expect(
      unconfigured.createCheckout({
        orderId: ORDER_ID,
        productName: "p",
        amountMinor: 500,
        currency: "SGD",
        returnUrl: "https://app.test/s",
        idempotencyKey: ORDER_ID,
        metadata: {},
      }),
    ).rejects.toMatchObject({ name: "PaymentProviderError", code: "not_configured" });
    await expect(unconfigured.getOrderStatus("cs_1")).rejects.toMatchObject({
      code: "not_configured",
    });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("creates a checkout session through the Stripe SDK and returns its url and id", async () => {
    vi.resetModules();
    vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_create");
    const calls: { url: string; body: string }[] = [];
    const fakeFetch = vi.fn<typeof fetch>(async (input, init) => {
      calls.push({ url: String(input), body: String(init?.body ?? "") });
      return new Response(
        JSON.stringify({ id: "cs_test_1", url: "https://checkout.stripe.com/c/1" }),
        {
          status: 200,
          headers: { "content-type": "application/json" },
        },
      );
    });
    vi.doMock("./stripe-client", async () => {
      const actual = await vi.importActual<typeof import("./stripe-client")>("./stripe-client");
      return {
        ...actual,
        getStripe: () =>
          actual.createStripeClient("sk_test_create", Stripe.createFetchHttpClient(fakeFetch)),
      };
    });
    try {
      const { stripeProvider: configured } = await import("./stripe");
      const result = await configured.createCheckout({
        orderId: ORDER_ID,
        productName: "OddSketch sponsor: USD 2",
        amountMinor: 500,
        currency: "SGD",
        returnUrl: "https://app.test/sponsor?checkout=done&session_id=x",
        cancelUrl: "https://app.test/sponsor?checkout=cancelled",
        idempotencyKey: ORDER_ID,
        metadata: { orderId: ORDER_ID, playerId: "p1", tier: "usd-2", productKey: "sponsor_usd_2" },
      });
      expect(result).toEqual({
        checkoutUrl: "https://checkout.stripe.com/c/1",
        providerRef: "cs_test_1",
      });
      const sent = new URLSearchParams(calls[0]?.body ?? "");
      expect(sent.get("client_reference_id")).toBe(ORDER_ID);
      expect(sent.get("cancel_url")).toBe("https://app.test/sponsor?checkout=cancelled");
      expect(sent.get("metadata[orderId]")).toBe(ORDER_ID);
    } finally {
      vi.doUnmock("./stripe-client");
    }
  });

  it("maps a Stripe session to a port order status, and an unknown session to null", async () => {
    vi.resetModules();
    vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_status");
    const responses = [
      { id: "cs_a", status: "complete", payment_status: "paid" },
      { id: "cs_b", status: "expired", payment_status: "unpaid" },
      { id: "cs_c", status: "open", payment_status: "unpaid" },
    ];
    const fakeFetch = vi.fn<typeof fetch>(async () => {
      const next = responses.shift();
      if (!next) {
        return new Response(
          JSON.stringify({
            error: {
              type: "invalid_request_error",
              code: "resource_missing",
              message: "No such session",
            },
          }),
          { status: 404, headers: { "content-type": "application/json" } },
        );
      }
      return new Response(JSON.stringify({ object: "checkout.session", ...next }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    });
    vi.doMock("./stripe-client", async () => {
      const actual = await vi.importActual<typeof import("./stripe-client")>("./stripe-client");
      return {
        ...actual,
        getStripe: () =>
          actual.createStripeClient("sk_test_status", Stripe.createFetchHttpClient(fakeFetch)),
      };
    });
    try {
      const { stripeProvider: configured } = await import("./stripe");
      await expect(configured.getOrderStatus("cs_a")).resolves.toBe("paid");
      await expect(configured.getOrderStatus("cs_b")).resolves.toBe("expired");
      await expect(configured.getOrderStatus("cs_c")).resolves.toBe("pending");
      await expect(configured.getOrderStatus("cs_gone")).resolves.toBeNull();
    } finally {
      vi.doUnmock("./stripe-client");
    }
  });
});

describe("stripe order provider: checkout, status and order lookup", () => {
  afterEach(() => {
    vi.doUnmock("./stripe-client");
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  const jsonResponse = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { "content-type": "application/json" },
    });

  /** Loads the provider with STRIPE_SECRET_KEY set and every Stripe call answered by `handle`. */
  const configuredWith = async (key: string, handle: (url: string, body: string) => Response) => {
    vi.resetModules();
    vi.stubEnv("STRIPE_SECRET_KEY", key);
    const fakeFetch = vi.fn<typeof fetch>(async (input, init) =>
      handle(String(input), String(init?.body ?? "")),
    );
    vi.doMock("./stripe-client", async () => {
      const actual = await vi.importActual<typeof import("./stripe-client")>("./stripe-client");
      return {
        ...actual,
        getStripe: () => actual.createStripeClient(key, Stripe.createFetchHttpClient(fakeFetch)),
      };
    });
    const { stripeProvider: provider } = await import("./stripe");
    return { provider, fakeFetch };
  };

  const checkoutRequest = (
    overrides: Partial<Parameters<typeof stripeProvider.createCheckout>[0]>,
  ) => ({
    orderId: ORDER_ID,
    productName: "p",
    amountMinor: 500,
    currency: "SGD",
    returnUrl: "https://app.test/s?checkout=done",
    idempotencyKey: ORDER_ID,
    metadata: {},
    ...overrides,
  });

  it("uses the return url as cancel url when no cancel url is given", async () => {
    const { provider, fakeFetch } = await configuredWith("sk_test_cancel", () =>
      jsonResponse({ id: "cs_1", url: "https://checkout.stripe.com/c/1" }),
    );
    await provider.createCheckout(checkoutRequest({ cancelUrl: undefined }));
    const sent = new URLSearchParams(String(fakeFetch.mock.calls[0]?.[1]?.body));
    expect(sent.get("cancel_url")).toBe("https://app.test/s?checkout=done");
  });

  it("throws provider_error when Stripe returns a session without an id or url", async () => {
    const { provider } = await configuredWith("sk_test_nourl", () =>
      jsonResponse({ id: "cs_1", url: null }),
    );
    await expect(provider.createCheckout(checkoutRequest({}))).rejects.toMatchObject({
      name: "PaymentProviderError",
      code: "provider_error",
      message: "Stripe checkout response missing id or url",
    });
  });

  it("maps a Stripe API error on checkout to provider_error with the HTTP status", async () => {
    const { provider } = await configuredWith("sk_test_apierr", () =>
      jsonResponse({ error: { type: "invalid_request_error", message: "Amount too small" } }, 400),
    );
    await expect(provider.createCheckout(checkoutRequest({}))).rejects.toMatchObject({
      name: "PaymentProviderError",
      code: "provider_error",
      message: "Amount too small",
      details: { status: 400, providerType: "invalid_request_error" },
    });
  });

  it("maps an unknown session status to null instead of guessing", async () => {
    const { provider } = await configuredWith("sk_test_unknown", () =>
      jsonResponse({ object: "checkout.session", id: "cs_x", status: "weird" }),
    );
    await expect(provider.getOrderStatus("cs_x")).resolves.toBeNull();
  });

  it("rethrows a non-missing Stripe error from getOrderStatus as provider_error", async () => {
    const { provider } = await configuredWith("sk_test_lookup", () =>
      jsonResponse(
        { error: { type: "invalid_request_error", code: "rate_limit_other", message: "nope" } },
        400,
      ),
    );
    await expect(provider.getOrderStatus("cs_y")).rejects.toMatchObject({
      name: "PaymentProviderError",
      code: "provider_error",
    });
  });

  describe("resolveOrderId", () => {
    const refundEvent = (object: Record<string, unknown>) => {
      const result = verify(
        eventBody("evt_res", "charge.refunded", {
          amount_refunded: 100,
          currency: "sgd",
          ...object,
        }),
      );
      const event = firstEvent(result);
      if (!event) throw new Error("expected a normalised event");
      return event;
    };

    it("returns null without calling Stripe when no secret key is set", async () => {
      vi.resetModules();
      vi.stubEnv("STRIPE_SECRET_KEY", "");
      const fakeFetch = vi.fn<typeof fetch>();
      vi.stubGlobal("fetch", fakeFetch);
      const { stripeProvider: unconfigured } = await import("./stripe");
      const event = refundEvent({ payment_intent: "pi_1" });
      await expect(unconfigured.resolveOrderId?.(event)).resolves.toBeNull();
      expect(fakeFetch).not.toHaveBeenCalled();
    });

    it("finds the order through the payment intent metadata", async () => {
      const { provider, fakeFetch } = await configuredWith("sk_test_pi", (url) =>
        url.includes("/v1/payment_intents/pi_1")
          ? jsonResponse({ id: "pi_1", object: "payment_intent", metadata: { orderId: ORDER_ID } })
          : jsonResponse({ error: { message: "unexpected" } }, 500),
      );
      await expect(
        provider.resolveOrderId?.(refundEvent({ payment_intent: "pi_1" })),
      ).resolves.toBe(ORDER_ID);
      expect(fakeFetch).toHaveBeenCalledTimes(1);
    });

    it("falls back to the charge when the payment intent has no valid order id", async () => {
      const { provider } = await configuredWith("sk_test_ch", (url) =>
        url.includes("/v1/payment_intents/")
          ? jsonResponse({
              id: "pi_2",
              object: "payment_intent",
              metadata: { orderId: "not-a-uuid" },
            })
          : jsonResponse({ id: "ch_2", object: "charge", metadata: { orderId: ORDER_ID } }),
      );
      await expect(
        provider.resolveOrderId?.(refundEvent({ payment_intent: "pi_2", charge: "ch_2" })),
      ).resolves.toBe(ORDER_ID);
    });

    it("looks up only the charge when the event has no payment intent", async () => {
      const { provider, fakeFetch } = await configuredWith("sk_test_only_ch", () =>
        jsonResponse({ id: "ch_3", object: "charge", metadata: { orderId: ORDER_ID } }),
      );
      await expect(provider.resolveOrderId?.(refundEvent({ charge: "ch_3" }))).resolves.toBe(
        ORDER_ID,
      );
      expect(String(fakeFetch.mock.calls[0]?.[0])).toContain("/v1/charges/ch_3");
    });

    it("returns null with no Stripe call when the event names neither a payment intent nor a charge", async () => {
      const { provider, fakeFetch } = await configuredWith("sk_test_none", () =>
        jsonResponse({}, 500),
      );
      await expect(provider.resolveOrderId?.(refundEvent({}))).resolves.toBeNull();
      expect(fakeFetch).not.toHaveBeenCalled();
    });

    it("returns null when the payment intent and charge carry no order id", async () => {
      const { provider } = await configuredWith("sk_test_nometa", (url) =>
        url.includes("/v1/payment_intents/")
          ? jsonResponse({ id: "pi_4", object: "payment_intent", metadata: {} })
          : jsonResponse({ id: "ch_4", object: "charge", metadata: {} }),
      );
      await expect(
        provider.resolveOrderId?.(refundEvent({ payment_intent: "pi_4", charge: "ch_4" })),
      ).resolves.toBeNull();
    });

    it("maps a Stripe error during lookup to provider_error", async () => {
      const { provider } = await configuredWith("sk_test_lookerr", () =>
        jsonResponse(
          { error: { type: "invalid_request_error", message: "No such payment_intent" } },
          404,
        ),
      );
      await expect(
        provider.resolveOrderId?.(refundEvent({ payment_intent: "pi_9" })),
      ).rejects.toMatchObject({
        name: "PaymentProviderError",
        code: "provider_error",
        details: { status: 404 },
      });
    });
  });

  it("reads the order id from charge metadata when the refund object has empty metadata", () => {
    expect(
      firstEvent(
        verify(
          eventBody("evt_cm", "charge.refunded", {
            amount_refunded: 300,
            currency: "sgd",
            metadata: {},
            charge: { metadata: { orderId: ORDER_ID } },
          }),
        ),
      ),
    ).toMatchObject({ orderId: ORDER_ID, refundedTotalMinor: 300 });
  });

  it("treats a dispute closed as warning_closed as won and other statuses as not closed", () => {
    expect(
      firstEvent(
        verify(
          eventBody("evt_wc", "charge.dispute.closed", {
            status: "warning_closed",
            amount: 1500,
            currency: "sgd",
          }),
        ),
      ),
    ).toMatchObject({ type: "dispute.closed", outcome: "won" });
    expect(
      firstEvent(
        verify(
          eventBody("evt_ur", "charge.dispute.closed", {
            status: "under_review",
            amount: 1500,
            currency: "sgd",
          }),
        ),
      ),
    ).toMatchObject({ type: "unhandled" });
  });
});
