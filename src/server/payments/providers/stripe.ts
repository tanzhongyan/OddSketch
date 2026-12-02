import Stripe from "stripe";
import { env } from "~/shared/config/env";
import { PaymentProviderError } from "../errors";
import type {
  CheckoutRequest,
  CheckoutResponse,
  OrderPaymentProvider,
  OrderStatus,
  PortEvent,
  PortEventType,
  VerifyResult,
} from "../port/types";
import { getStripe, getWebhookVerifier, toPaymentError } from "./stripe-client";
import { toCheckoutSessionParams } from "./stripe-params";

const STRIPE_TOLERANCE_SECONDS = 300;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const objectOf = (payload: Record<string, unknown>): Record<string, unknown> => {
  const data = payload.data;
  return isRecord(data) && isRecord(data.object) ? data.object : {};
};

/** Stripe event type to the port's event type. Events the port does not use are `unhandled`. */
function portTypeOf(rawType: string, obj: Record<string, unknown>): PortEventType {
  switch (rawType) {
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded":
      // A session completes unpaid for delayed methods; only a paid session is money in hand.
      return obj.payment_status === "paid" ? "checkout.completed" : "unhandled";
    case "checkout.session.expired":
      return "checkout.expired";
    case "checkout.session.async_payment_failed":
      return "payment.failed";
    case "charge.refunded":
      return "payment.refunded";
    case "charge.dispute.created":
      return "payment.disputed";
    case "charge.dispute.closed":
      return obj.status === "won" || obj.status === "warning_closed" || obj.status === "lost"
        ? "dispute.closed"
        : "unhandled";
    default:
      // payment_intent.payment_failed is ignored: a declined card can still be paid inside the same session.
      return "unhandled";
  }
}

/** The money a port event carries is read from these fields; a missing or malformed one is a 400. */
const MONEY_FIELD: Partial<Record<string, string>> = {
  "checkout.session.completed": "amount_total",
  "checkout.session.async_payment_succeeded": "amount_total",
  "charge.refunded": "amount_refunded",
  "charge.dispute.created": "amount",
  "charge.dispute.closed": "amount",
};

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

type Normalised = { ok: true; event: PortEvent } | { ok: false; status: 400; reason: string };

function normalizeStripeEvent(
  id: string,
  rawType: string,
  parsed: Record<string, unknown>,
): Normalised {
  const obj = objectOf(parsed);
  const type = portTypeOf(rawType, obj);
  const orderIdFromMeta = readStringMetadata(obj).orderId;
  const orderId = orderIdFromMeta && UUID.test(orderIdFromMeta) ? orderIdFromMeta : null;

  const moneyField = MONEY_FIELD[rawType];
  let amountMinor: number | undefined;
  let currency: string | undefined;
  if (moneyField && type !== "unhandled") {
    const raw = obj[moneyField];
    if (typeof raw !== "number" || !Number.isSafeInteger(raw) || raw < 0) {
      return { ok: false, status: 400, reason: "Invalid integer minor amount" };
    }
    if (typeof obj.currency !== "string" || !/^[a-zA-Z]{3}$/.test(obj.currency)) {
      return { ok: false, status: 400, reason: "Missing or invalid currency" };
    }
    amountMinor = raw;
    currency = obj.currency.toUpperCase();
  }

  const isCheckout = rawType.startsWith("checkout.session.");
  const base = {
    eventId: id,
    provider: "stripe",
    type,
    rawType,
    providerRef: isCheckout && typeof obj.id === "string" ? obj.id : null,
    orderId,
    payload: parsed,
  };

  if (type === "payment.refunded") {
    return { ok: true, event: { ...base, refundedTotalMinor: amountMinor } };
  }
  if (type === "dispute.closed") {
    const outcome = obj.status === "lost" ? "lost" : "won";
    return { ok: true, event: { ...base, outcome } };
  }
  if (type === "checkout.completed") {
    return { ok: true, event: { ...base, amountMinor, currency } };
  }
  return { ok: true, event: base };
}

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

/** Stripe's session status, mapped to the port's order status. Null when Stripe says nothing final. */
function statusOf(session: Stripe.Checkout.Session): OrderStatus | null {
  if (session.status === "expired") return "expired";
  if (session.status === "open") return "pending";
  if (session.status === "complete") return session.payment_status === "paid" ? "paid" : "pending";
  return null;
}

/** Stripe adapter for the order port, on the official Stripe SDK. */
export const stripeProvider: OrderPaymentProvider = {
  name: "stripe",
  webhookAck: '{"received":true}',

  isConfigured: () => Boolean(env.STRIPE_WEBHOOK_SECRET),

  async createCheckout(request: CheckoutRequest): Promise<CheckoutResponse> {
    const stripe = getStripe();
    const body = toCheckoutSessionParams({
      customerId: request.orderId,
      amountMinor: request.amountMinor,
      currency: request.currency,
      mode: "payment",
      productName: request.productName,
      idempotencyKey: request.idempotencyKey,
      successUrl: request.returnUrl,
      cancelUrl: request.cancelUrl ?? request.returnUrl,
      metadata: request.metadata,
    });
    try {
      const session = await stripe.checkout.sessions.create(body, {
        idempotencyKey: request.idempotencyKey,
      });
      if (!session.id || !session.url) {
        throw new PaymentProviderError(
          "provider_error",
          "Stripe checkout response missing id or url",
        );
      }
      return { checkoutUrl: session.url, providerRef: session.id };
    } catch (error) {
      throw toPaymentError(error);
    }
  },

  async getOrderStatus(providerRef: string): Promise<OrderStatus | null> {
    const stripe = getStripe();
    try {
      const session = await stripe.checkout.sessions.retrieve(providerRef);
      return statusOf(session);
    } catch (error) {
      if (
        error instanceof Stripe.errors.StripeInvalidRequestError &&
        error.code === "resource_missing"
      ) {
        return null;
      }
      throw toPaymentError(error);
    }
  },

  verifyWebhook(
    rawBody: string,
    headers: Headers,
    nowSeconds = Math.floor(Date.now() / 1000),
  ): VerifyResult {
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
      return { ok: false, status: 400, reason: "Bad signature" };
    }

    if (!isRecord(event) || typeof event.id !== "string" || typeof event.type !== "string") {
      return { ok: false, status: 400, reason: "Invalid event" };
    }

    const normalised = normalizeStripeEvent(
      event.id,
      event.type,
      event as unknown as Record<string, unknown>,
    );
    if (!normalised.ok) return normalised;
    return { ok: true, events: [normalised.event] };
  },

  /** Disputes and refunds carry no order metadata; the payment intent (or charge) does. */
  async resolveOrderId(event: PortEvent): Promise<string | null> {
    if (!env.STRIPE_SECRET_KEY) return null;
    const obj = objectOf(event.payload);
    const paymentIntent =
      typeof obj.payment_intent === "string" && obj.payment_intent.length > 0
        ? obj.payment_intent
        : null;
    const charge = typeof obj.charge === "string" && obj.charge.length > 0 ? obj.charge : null;
    const stripe = getStripe();
    try {
      if (paymentIntent) {
        const pi = await stripe.paymentIntents.retrieve(paymentIntent);
        const id = readStringMetadata(pi as unknown as Record<string, unknown>).orderId;
        if (id && UUID.test(id)) return id;
      }
      if (charge) {
        const ch = await stripe.charges.retrieve(charge);
        const id = readStringMetadata(ch as unknown as Record<string, unknown>).orderId;
        if (id && UUID.test(id)) return id;
      }
    } catch (error) {
      throw toPaymentError(error);
    }
    return null;
  },
};
