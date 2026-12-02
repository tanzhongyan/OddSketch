import Stripe from "stripe";
import { env } from "~/shared/config/env";
import { PaymentProviderError } from "../errors";
import type { NormalizedPaymentEvent, PaymentEventType, PaymentProvider } from "../types";
import { getStripe, getWebhookVerifier, toPaymentError } from "./stripe-client";
import { toCheckoutSessionParams, toPortalSessionParams } from "./stripe-params";

const STRIPE_TOLERANCE_SECONDS = 300;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const EVENT_TYPE_MAP: Record<string, PaymentEventType> = {
  "customer.subscription.deleted": "subscription.cancelled",
  "charge.refunded": "payment.refunded",
};

const MONEY_EVENT_TYPES = new Set<PaymentEventType>([
  "checkout.completed",
  "payment.refunded",
  "payment.disputed",
]);

function resolveStripeEvent(
  rawType: string,
  obj: Record<string, unknown>,
): { type: PaymentEventType; dispute: NormalizedPaymentEvent["dispute"] } {
  if (rawType === "checkout.session.completed") {
    return {
      type: obj.payment_status === "paid" ? "checkout.completed" : "unhandled",
      dispute: null,
    };
  }
  if (rawType === "checkout.session.async_payment_succeeded") {
    return {
      type: obj.payment_status === "paid" ? "checkout.completed" : "unhandled",
      dispute: null,
    };
  }
  if (rawType === "charge.dispute.created") {
    return { type: "payment.disputed", dispute: "opened" };
  }
  if (rawType === "charge.dispute.closed") {
    if (obj.status === "won" || obj.status === "warning_closed") {
      return { type: "payment.disputed", dispute: "won" };
    }
    if (obj.status === "lost") {
      return { type: "payment.disputed", dispute: "lost" };
    }
    return { type: "unhandled", dispute: null };
  }
  return { type: EVENT_TYPE_MAP[rawType] ?? "unhandled", dispute: null };
}

function readStringMetadata(obj: Record<string, unknown>): Record<string, string> {
  const metadata: Record<string, string> = {};
  const source =
    isRecord(obj.metadata) && Object.keys(obj.metadata).length > 0
      ? obj.metadata
      : isRecord(obj.charge) && isRecord(obj.charge.metadata)
        ? obj.charge.metadata
        : null;
  if (source) {
    for (const [key, value] of Object.entries(source)) {
      if (typeof value === "string") metadata[key] = value;
    }
  }
  return metadata;
}

const normalizeStripeEvent = (parsed: {
  id: string;
  type: string;
  data?: unknown;
}): { ok: true; event: NormalizedPaymentEvent } | { ok: false; status: 400; reason: string } => {
  const obj = isRecord(parsed.data) && isRecord(parsed.data.object) ? parsed.data.object : {};
  const { type, dispute } = resolveStripeEvent(parsed.type, obj);
  const customerId =
    typeof obj.customer === "string" && obj.customer.length > 0 ? obj.customer : null;
  const rawAmount = obj.amount_total ?? obj.amount_refunded ?? obj.amount;

  let amountMinor: number | null = null;
  let currency: string | null = null;

  if (MONEY_EVENT_TYPES.has(type)) {
    if (typeof rawAmount !== "number" || !Number.isSafeInteger(rawAmount) || rawAmount < 0) {
      return { ok: false, status: 400, reason: "Invalid integer minor amount" };
    }
    if (typeof obj.currency !== "string" || !/^[a-zA-Z]{3}$/.test(obj.currency)) {
      return { ok: false, status: 400, reason: "Missing or invalid currency" };
    }
    amountMinor = rawAmount;
    currency = obj.currency.toUpperCase();
  }

  const sessionId = typeof obj.id === "string" && obj.id.length > 0 ? obj.id : undefined;
  const clientReferenceId =
    typeof obj.client_reference_id === "string" && obj.client_reference_id.length > 0
      ? obj.client_reference_id
      : null;

  const metadata = readStringMetadata(obj);
  const refund = type === "payment.refunded" ? (obj.refunded === true ? "full" : "partial") : null;

  return {
    ok: true,
    event: {
      eventId: parsed.id,
      provider: "stripe",
      type,
      rawType: parsed.type,
      customerId,
      clientReferenceId,
      amountMinor,
      currency,
      sessionId,
      metadata,
      refund,
      dispute,
      payload: parsed as Record<string, unknown>,
    },
  };
};

const hasFutureTimestampSkew = (header: string, nowSeconds: number): boolean => {
  for (const part of header.split(",")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    if (part.slice(0, idx).trim() === "t") {
      const ts = Number(part.slice(idx + 1).trim());
      return Number.isInteger(ts) && ts - nowSeconds > STRIPE_TOLERANCE_SECONDS;
    }
  }
  return false;
};

/**
 * Stripe PaymentProvider adapter backed by the official Stripe SDK.
 */
export const stripeProvider: PaymentProvider = {
  name: "stripe",

  isConfigured: () => Boolean(env.STRIPE_WEBHOOK_SECRET),

  async createCheckout(params) {
    const stripe = getStripe();
    const body = toCheckoutSessionParams(params);
    try {
      const session = await stripe.checkout.sessions.create(
        body,
        params.idempotencyKey !== undefined ? { idempotencyKey: params.idempotencyKey } : undefined,
      );
      if (!session.id || !session.url) {
        throw new PaymentProviderError(
          "provider_error",
          "Stripe checkout response missing id or url",
        );
      }
      return { checkoutUrl: session.url, sessionId: session.id };
    } catch (error) {
      throw toPaymentError(error);
    }
  },

  async createBillingPortal(params) {
    const stripe = getStripe();
    const body = toPortalSessionParams(params);
    try {
      const session = await stripe.billingPortal.sessions.create(body);
      if (!session.url) {
        throw new PaymentProviderError("provider_error", "Stripe portal response missing url");
      }
      return { portalUrl: session.url };
    } catch (error) {
      throw toPaymentError(error);
    }
  },

  verifyWebhook(rawBody: string, headers: Headers, nowSeconds = Math.floor(Date.now() / 1000)) {
    const secret = env.STRIPE_WEBHOOK_SECRET;
    if (!secret) {
      return { ok: false, status: 503, reason: "Webhooks are not configured" };
    }

    const header = headers.get("stripe-signature");
    if (!header) {
      return { ok: false, status: 400, reason: "Missing signature" };
    }

    if (hasFutureTimestampSkew(header, nowSeconds)) {
      return { ok: false, status: 400, reason: "Signature timestamp outside tolerance" };
    }

    let event: Stripe.Event;
    try {
      event = getWebhookVerifier().constructEvent(
        rawBody,
        header,
        secret,
        STRIPE_TOLERANCE_SECONDS,
        undefined,
        nowSeconds * 1000,
      );
    } catch (error) {
      if (error instanceof SyntaxError) {
        return { ok: false, status: 400, reason: "Invalid JSON payload" };
      }
      if (error instanceof Stripe.errors.StripeSignatureVerificationError) {
        return { ok: false, status: 400, reason: "Bad signature" };
      }
      return { ok: false, status: 400, reason: "Bad signature" };
    }

    if (!isRecord(event) || typeof event.id !== "string" || typeof event.type !== "string") {
      return { ok: false, status: 400, reason: "Invalid event" };
    }

    return normalizeStripeEvent({ id: event.id, type: event.type, data: event.data });
  },

  async resolveEventMetadata(event) {
    if (event.type !== "payment.disputed" || Object.keys(event.metadata).length > 0) {
      return event.metadata;
    }
    if (!env.STRIPE_SECRET_KEY) {
      return {};
    }
    const obj =
      isRecord(event.payload.data) && isRecord(event.payload.data.object)
        ? event.payload.data.object
        : null;
    if (!obj) return {};

    const stripe = getStripe();
    try {
      if (typeof obj.payment_intent === "string" && obj.payment_intent.length > 0) {
        const pi = await stripe.paymentIntents.retrieve(obj.payment_intent);
        const fromPi = readStringMetadata(pi as unknown as Record<string, unknown>);
        if (Object.keys(fromPi).length > 0) return fromPi;
      }
      if (typeof obj.charge === "string" && obj.charge.length > 0) {
        const charge = await stripe.charges.retrieve(obj.charge);
        const fromCharge = readStringMetadata(charge as unknown as Record<string, unknown>);
        if (Object.keys(fromCharge).length > 0) return fromCharge;
      }
    } catch (error) {
      throw toPaymentError(error);
    }
    return {};
  },
};
