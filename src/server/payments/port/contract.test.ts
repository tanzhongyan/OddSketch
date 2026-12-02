import { createHmac } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { createAdyenProvider } from "../providers/adyen";
import { stripeProvider } from "../providers/stripe";
import { getWebhookVerifier } from "../providers/stripe-client";
import type { OrderPaymentProvider } from "./types";

// One suite, both adapters. Each fixture is a signed body the provider must read the same way.
const ORDER_ID = "7d1c2f0e-3a4b-4c5d-8e6f-0123456789ab";
const ADYEN_HMAC_KEY = "44782DEF547AAA06C910C43932B1EB0C71FC68D9D0C057550C48EC2ACF6BA056";

const adyenSignedBody = (overrides: Record<string, unknown> = {}, signature?: string): string => {
  const base: Record<string, unknown> = {
    pspReference: "PSP1",
    merchantAccountCode: "OddSketchTest",
    merchantReference: ORDER_ID,
    amount: { value: 500, currency: "SGD" },
    eventCode: "AUTHORISATION",
    success: "true",
    ...overrides,
  };
  const fields = [
    base.pspReference,
    "",
    base.merchantAccountCode,
    base.merchantReference,
    String((base.amount as { value: number }).value),
    (base.amount as { currency: string }).currency,
    base.eventCode,
    base.success,
  ].map((v) => String(v).replaceAll("\\", "\\\\").replaceAll(":", "\\:"));
  const sign = createHmac("sha256", Buffer.from(ADYEN_HMAC_KEY, "hex"))
    .update(fields.join(":"))
    .digest("base64");
  return JSON.stringify({
    notificationItems: [
      {
        NotificationRequestItem: {
          ...base,
          additionalData: { hmacSignature: signature ?? sign },
        },
      },
    ],
  });
};

const adyen = createAdyenProvider({
  apiKey: "test-key",
  merchantAccount: "OddSketchTest",
  hmacKey: ADYEN_HMAC_KEY,
  environment: "test",
  fetch: vi.fn() as unknown as typeof fetch,
});

const stripeSignedBody = (object: Record<string, unknown>, type: string, id: string) => {
  const body = JSON.stringify({ id, type, data: { object } });
  const now = Math.floor(Date.now() / 1000);
  const header = getWebhookVerifier().generateTestHeaderString({
    payload: body,
    secret: "whsec_test_secret",
    timestamp: now,
  });
  return { body, headers: new Headers({ "stripe-signature": header }) };
};

const stripePaid = stripeSignedBody(
  {
    id: "cs_contract",
    payment_status: "paid",
    amount_total: 500,
    currency: "sgd",
    metadata: { orderId: ORDER_ID },
  },
  "checkout.session.completed",
  "evt_contract_paid",
);

const stripeUnhandled = stripeSignedBody({ id: "pi_1" }, "payment_intent.payment_failed", "evt_pf");

const cases: { name: string; provider: OrderPaymentProvider; paid: () => [string, Headers] }[] = [
  {
    name: "adyen",
    provider: adyen,
    paid: () => [adyenSignedBody(), new Headers()],
  },
  {
    name: "stripe",
    provider: stripeProvider,
    paid: () => [stripePaid.body, stripePaid.headers],
  },
];

describe.each(cases)("order port contract: $name", ({ provider, paid }) => {
  it("reads a paid checkout as checkout.completed with the order id and amount", () => {
    const [body, headers] = paid();
    const result = provider.verifyWebhook(body, headers);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.events).toHaveLength(1);
    expect(result.events[0]).toMatchObject({
      provider: provider.name,
      type: "checkout.completed",
      orderId: ORDER_ID,
      amountMinor: 500,
      currency: "SGD",
    });
    expect(result.events[0]?.rawType).toBeTruthy();
    expect(result.events[0]?.payload).toBeTypeOf("object");
  });

  it("refuses a body whose signature does not match, with 400", () => {
    const [body, headers] = paid();
    const tampered = body.replace("500", "501");
    const result = provider.verifyWebhook(tampered, headers);
    expect(result).toMatchObject({ ok: false, status: 400 });
  });

  it("has a non-empty acknowledgement body", () => {
    expect(provider.webhookAck.length).toBeGreaterThan(0);
  });
});

describe("order port contract: adapter differences", () => {
  it("answers an event it does not use as unhandled, and echoes the Stripe event id", () => {
    const result = stripeProvider.verifyWebhook(stripeUnhandled.body, stripeUnhandled.headers);
    expect(result).toMatchObject({ ok: true, events: [{ type: "unhandled", eventId: "evt_pf" }] });
  });

  it("answers a failed Adyen authorisation as unhandled, since the shopper can retry", () => {
    const result = adyen.verifyWebhook(adyenSignedBody({ success: "false" }), new Headers());
    expect(result).toMatchObject({ ok: true, events: [{ type: "unhandled" }] });
  });
});
