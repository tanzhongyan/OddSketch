import { createHmac } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { type AdyenConfig, createAdyenProvider } from "./adyen";

// Every call here goes to an injected fake `fetch`. No test reaches Adyen.
const ORDER_ID = "7d1c2f0e-3a4b-4c5d-8e6f-0123456789ab";
const HMAC_KEY = "44782DEF547AAA06C910C43932B1EB0C71FC68D9D0C057550C48EC2ACF6BA056";

const config = (overrides: Partial<AdyenConfig> = {}): AdyenConfig => ({
  apiKey: "test-key",
  merchantAccount: "OddSketchTest",
  hmacKey: HMAC_KEY,
  environment: "test",
  fetch: vi.fn() as unknown as typeof fetch,
  ...overrides,
});

const escapeField = (v: string) => v.replaceAll("\\", "\\\\").replaceAll(":", "\\:");

const sign = (item: Record<string, unknown>): string => {
  const amount = item.amount as { value: number; currency: string };
  const fields = [
    item.pspReference,
    item.originalReference ?? "",
    item.merchantAccountCode,
    item.merchantReference,
    String(amount.value),
    amount.currency,
    item.eventCode,
    item.success,
  ].map((v) => escapeField(String(v)));
  return createHmac("sha256", Buffer.from(HMAC_KEY, "hex"))
    .update(fields.join(":"))
    .digest("base64");
};

const item = (overrides: Record<string, unknown> = {}) => {
  const base: Record<string, unknown> = {
    pspReference: "PSP1",
    merchantAccountCode: "OddSketchTest",
    merchantReference: ORDER_ID,
    amount: { value: 500, currency: "SGD" },
    eventCode: "AUTHORISATION",
    success: "true",
    ...overrides,
  };
  return { NotificationRequestItem: { ...base, additionalData: { hmacSignature: sign(base) } } };
};

const body = (...items: unknown[]) => JSON.stringify({ live: "false", notificationItems: items });
const headers = new Headers();

describe("adyen isConfigured", () => {
  it("needs key, merchant account and hmac key", () => {
    expect(createAdyenProvider(config()).isConfigured()).toBe(true);
    expect(createAdyenProvider(config({ apiKey: "" })).isConfigured()).toBe(false);
    expect(createAdyenProvider(config({ hmacKey: "" })).isConfigured()).toBe(false);
    expect(createAdyenProvider(config({ merchantAccount: "" })).isConfigured()).toBe(false);
  });

  it("needs the live URL prefix in live mode", () => {
    expect(createAdyenProvider(config({ environment: "live" })).isConfigured()).toBe(false);
    expect(
      createAdyenProvider(
        config({ environment: "live", liveUrlPrefix: "abc123-co" }),
      ).isConfigured(),
    ).toBe(true);
  });
});

describe("adyen verifyWebhook", () => {
  const provider = createAdyenProvider(config());

  it("acknowledges with the body Adyen requires", () => {
    expect(provider.webhookAck).toBe("[accepted]");
  });

  it("returns one normalised event per item, with the order id and a unique event id", () => {
    const result = provider.verifyWebhook(
      body(
        item(),
        item({
          pspReference: "PSP2",
          eventCode: "REFUND",
          amount: { value: 200, currency: "SGD" },
        }),
      ),
      headers,
    );
    expect(result).toEqual({
      ok: true,
      events: [
        expect.objectContaining({
          provider: "adyen",
          type: "checkout.completed",
          orderId: ORDER_ID,
          eventId: "PSP1:AUTHORISATION:true",
        }),
        expect.objectContaining({
          type: "payment.refunded",
          refundedMinor: 200,
          eventId: "PSP2:REFUND:true",
        }),
      ],
    });
  });

  it("maps failure, expiry and the dispute lifecycle", () => {
    const type = (overrides: Record<string, unknown>) => {
      const r = provider.verifyWebhook(body(item(overrides)), headers);
      return r.ok ? r.events[0]?.type : r.reason;
    };
    expect(type({ success: "false" })).toBe("unhandled");
    expect(type({ eventCode: "EXPIRE" })).toBe("checkout.expired");
    expect(type({ eventCode: "CHARGEBACK" })).toBe("payment.disputed");
    expect(type({ eventCode: "CHARGEBACK_REVERSED" })).toBe("dispute.closed");
    expect(type({ eventCode: "SECOND_CHARGEBACK" })).toBe("dispute.closed");
    expect(type({ eventCode: "REPORT_AVAILABLE" })).toBe("unhandled");
    const won = provider.verifyWebhook(body(item({ eventCode: "CHARGEBACK_REVERSED" })), headers);
    const lost = provider.verifyWebhook(body(item({ eventCode: "SECOND_CHARGEBACK" })), headers);
    expect(won.ok && won.events[0]?.outcome).toBe("won");
    expect(lost.ok && lost.events[0]?.outcome).toBe("lost");
  });

  it("escapes colons and backslashes in the signed fields", () => {
    const result = provider.verifyWebhook(body(item({ merchantReference: "a:b\\c" })), headers);
    expect(result.ok).toBe(true);
  });

  it("rejects the whole request with 400 when one item has a wrong signature", () => {
    const bad = item({ pspReference: "PSP9" });
    bad.NotificationRequestItem.additionalData.hmacSignature = "AAAA";
    expect(provider.verifyWebhook(body(item(), bad), headers)).toMatchObject({
      ok: false,
      status: 400,
    });
  });

  it("rejects a tampered amount, a missing signature, bad JSON and an empty list", () => {
    const tampered = item();
    (tampered.NotificationRequestItem as unknown as { amount: { value: number } }).amount.value = 1;
    expect(provider.verifyWebhook(body(tampered), headers)).toMatchObject({
      ok: false,
      status: 400,
    });

    const unsigned = item();
    unsigned.NotificationRequestItem.additionalData = {} as { hmacSignature: string };
    expect(provider.verifyWebhook(body(unsigned), headers)).toMatchObject({
      ok: false,
      status: 400,
    });

    expect(provider.verifyWebhook("not json", headers)).toMatchObject({ ok: false, status: 400 });
    expect(provider.verifyWebhook(body(), headers)).toMatchObject({ ok: false, status: 400 });
  });

  it("answers 503 when not configured", () => {
    const off = createAdyenProvider(config({ hmacKey: "" }));
    expect(off.verifyWebhook(body(item()), headers)).toMatchObject({ ok: false, status: 503 });
  });
});

describe("adyen createCheckout", () => {
  it("posts a payment link with the order id as reference and returns its url and id", async () => {
    const fetchFake = vi.fn(async () =>
      Response.json({ id: "PL123", url: "https://test.adyen.link/PL123" }),
    );
    const provider = createAdyenProvider(config({ fetch: fetchFake as unknown as typeof fetch }));
    const result = await provider.createCheckout({
      orderId: ORDER_ID,
      productName: "OddSketch sponsor: SGD 5",
      amountMinor: 500,
      currency: "SGD",
      returnUrl: "https://oddsketch.test/sponsor",
      idempotencyKey: "idem-1",
      metadata: {},
    });
    expect(result).toEqual({ checkoutUrl: "https://test.adyen.link/PL123", providerRef: "PL123" });
    const [url, init] = fetchFake.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://checkout-test.adyen.com/v72/paymentLinks");
    expect(init.method).toBe("POST");
    const headersSent = init.headers as Record<string, string>;
    expect(headersSent["X-API-Key"]).toBe("test-key");
    expect(headersSent["Idempotency-Key"]).toBe("idem-1");
    expect(JSON.parse(String(init.body))).toMatchObject({
      reference: ORDER_ID,
      merchantAccount: "OddSketchTest",
      amount: { value: 500, currency: "SGD" },
      returnUrl: "https://oddsketch.test/sponsor",
    });
  });

  it("uses the live URL built from the prefix", async () => {
    const fetchFake = vi.fn(async () => Response.json({ id: "PL1", url: "https://x" }));
    const provider = createAdyenProvider(
      config({
        environment: "live",
        liveUrlPrefix: "abc123-co",
        fetch: fetchFake as unknown as typeof fetch,
      }),
    );
    await provider.createCheckout({
      orderId: "o",
      productName: "p",
      amountMinor: 1,
      currency: "SGD",
      returnUrl: "https://x",
      idempotencyKey: "k",
      metadata: {},
    });
    expect((fetchFake.mock.calls[0] as unknown as [string])[0]).toBe(
      "https://abc123-co-checkout-live.adyenpayments.com/checkout/v72/paymentLinks",
    );
  });

  it("throws a typed error on a provider failure and never includes the key", async () => {
    const fetchFake = vi.fn(async () => new Response("nope", { status: 422 }));
    const provider = createAdyenProvider(config({ fetch: fetchFake as unknown as typeof fetch }));
    await expect(
      provider.createCheckout({
        orderId: "o",
        productName: "p",
        amountMinor: 1,
        currency: "SGD",
        returnUrl: "https://x",
        idempotencyKey: "k",
        metadata: {},
      }),
    ).rejects.toMatchObject({ code: "provider_error", details: { status: 422 } });
  });
});

describe("adyen getOrderStatus", () => {
  const statusFor = async (adyenStatus: string | null, httpStatus = 200) => {
    const fetchFake = vi.fn(async () =>
      httpStatus === 200
        ? Response.json({ id: "PL1", status: adyenStatus })
        : new Response("x", { status: httpStatus }),
    );
    const provider = createAdyenProvider(config({ fetch: fetchFake as unknown as typeof fetch }));
    return { result: await provider.getOrderStatus("PL1"), fetchFake };
  };

  it.each([
    ["paid", "paid"],
    ["completed", "paid"],
    ["expired", "expired"],
    ["active", "pending"],
    ["paymentPending", "pending"],
  ])("maps Adyen %s to %s", async (adyen, expected) => {
    expect((await statusFor(adyen)).result).toBe(expected);
  });

  it("returns null for an unknown status or a 404, and uses GET on the link", async () => {
    expect((await statusFor("weird")).result).toBeNull();
    const notFound = await statusFor(null, 404);
    expect(notFound.result).toBeNull();
    const [url, init] = notFound.fetchFake.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://checkout-test.adyen.com/v72/paymentLinks/PL1");
    expect(init.method).toBe("GET");
  });

  it("throws on a server error so the reconcile job logs it", async () => {
    await expect(statusFor(null, 500)).rejects.toMatchObject({ code: "provider_error" });
  });
});

describe("adyen verifyWebhook hardening", () => {
  const provider = createAdyenProvider(config());
  const sendRaw = (fields: Record<string, unknown>) => {
    const base = {
      pspReference: "PSP1",
      merchantAccountCode: "OddSketchTest",
      merchantReference: ORDER_ID,
      amount: { value: 500, currency: "SGD" },
      eventCode: "AUTHORISATION",
      success: "true",
      ...fields,
    };
    return body({ NotificationRequestItem: { ...base, additionalData: { hmacSignature: "x" } } });
  };

  it("answers 400, not a throw, when a signed field is not a string", () => {
    const result = provider.verifyWebhook(sendRaw({ pspReference: 1 }), headers);
    expect(result).toMatchObject({ ok: false, status: 400 });
    expect(
      provider.verifyWebhook(sendRaw({ amount: { value: "5", currency: "SGD" } }), headers),
    ).toMatchObject({ ok: false, status: 400 });
  });

  it("rejects a notification for another merchant account", () => {
    const result = provider.verifyWebhook(
      body(item({ merchantAccountCode: "SomeoneElse" })),
      headers,
    );
    expect(result).toMatchObject({ ok: false, status: 400 });
  });

  it("carries amount and currency, and drops a merchantReference that is not a uuid", () => {
    const ok = provider.verifyWebhook(body(item()), headers);
    expect(ok.ok && ok.events[0]).toMatchObject({ amountMinor: 500, currency: "SGD" });
    const bad = provider.verifyWebhook(body(item({ merchantReference: "not-a-uuid" })), headers);
    expect(bad.ok && bad.events[0]?.orderId).toBeNull();
  });
});
