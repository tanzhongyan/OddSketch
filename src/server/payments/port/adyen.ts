import { createHmac, timingSafeEqual } from "node:crypto";
import { PaymentProviderError } from "../errors";
import type {
  CheckoutRequest,
  CheckoutResponse,
  OrderPaymentProvider,
  OrderStatus,
  PortEvent,
  PortEventType,
  VerifyResult,
} from "./types";

// shortcut: HMAC is checked with node:crypto and requests use fetch, not @adyen/api-library
// (requirement 1.7). Switch when Server-A adds the dependency; the port keeps the same shape.
// Built and tested against fakes only: nothing here has been run against a real Adyen account.

export interface AdyenConfig {
  apiKey: string;
  merchantAccount: string;
  /** The webhook HMAC key from the Adyen customer area, as hex. */
  hmacKey: string;
  environment: "test" | "live";
  /** Required when `environment` is `live`. */
  liveUrlPrefix?: string;
  /** Injected so tests never reach the network. */
  fetch: typeof fetch;
}

const API_VERSION = "v71";
const PROVIDER = "adyen";

const STATUS_BY_LINK: Record<string, OrderStatus> = {
  paid: "paid",
  completed: "paid",
  expired: "expired",
  active: "pending",
  paymentPending: "pending",
};

const escapeField = (value: string) => value.replaceAll("\\", "\\\\").replaceAll(":", "\\:");

interface NotificationItem {
  pspReference?: string;
  originalReference?: string;
  merchantAccountCode?: string;
  merchantReference?: string;
  amount?: { value?: number; currency?: string };
  eventCode?: string;
  success?: string;
  additionalData?: { hmacSignature?: string };
}

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/** Adyen signs `psp:original:account:reference:value:currency:eventCode:success`, each field escaped. */
function expectedSignature(item: NotificationItem, hmacKey: string): string {
  const fields = [
    item.pspReference ?? "",
    item.originalReference ?? "",
    item.merchantAccountCode ?? "",
    item.merchantReference ?? "",
    String(item.amount?.value ?? ""),
    item.amount?.currency ?? "",
    item.eventCode ?? "",
    item.success ?? "",
  ].map(escapeField);
  return createHmac("sha256", Buffer.from(hmacKey, "hex"))
    .update(fields.join(":"))
    .digest("base64");
}

function signatureMatches(given: string, expected: string): boolean {
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

function toEvent(item: NotificationItem): PortEvent {
  const success = item.success === "true";
  let type: PortEventType = "unhandled";
  let outcome: PortEvent["outcome"];
  switch (item.eventCode) {
    case "AUTHORISATION":
      type = success ? "checkout.completed" : "payment.failed";
      break;
    case "EXPIRE":
      type = "checkout.expired";
      break;
    case "REFUND":
      if (success) type = "payment.refunded";
      break;
    case "CHARGEBACK":
    case "NOTIFICATION_OF_CHARGEBACK":
      type = "payment.disputed";
      break;
    // shortcut: CHARGEBACK_REVERSED is read as won and SECOND_CHARGEBACK as lost; confirm against
    // the Adyen dispute flow before going live.
    case "CHARGEBACK_REVERSED":
      type = "dispute.closed";
      outcome = "won";
      break;
    case "SECOND_CHARGEBACK":
      type = "dispute.closed";
      outcome = "lost";
      break;
    default:
      break;
  }
  return {
    provider: PROVIDER,
    eventId: `${item.pspReference}:${item.eventCode}:${item.success}`,
    type,
    providerRef: null,
    orderId: item.merchantReference ?? null,
    ...(type === "payment.refunded" ? { refundedMinor: item.amount?.value ?? 0 } : {}),
    ...(outcome ? { outcome } : {}),
  };
}

export function createAdyenProvider(config: AdyenConfig): OrderPaymentProvider {
  const baseUrl =
    config.environment === "live"
      ? `https://${config.liveUrlPrefix}-checkout-live.adyenpayments.com/checkout/${API_VERSION}`
      : `https://checkout-test.adyen.com/${API_VERSION}`;

  const isConfigured = () =>
    Boolean(config.apiKey && config.merchantAccount && config.hmacKey) &&
    (config.environment === "test" || Boolean(config.liveUrlPrefix));

  const call = async (path: string, init: RequestInit): Promise<Response> => {
    if (!isConfigured())
      throw new PaymentProviderError("not_configured", "Adyen is not configured");
    const response = await config.fetch(`${baseUrl}${path}`, {
      ...init,
      headers: {
        "X-API-Key": config.apiKey,
        "Content-Type": "application/json",
        ...(init.headers as object),
      },
    });
    return response;
  };

  return {
    name: PROVIDER,
    webhookAck: "[accepted]",
    isConfigured,

    async createCheckout(request: CheckoutRequest): Promise<CheckoutResponse> {
      const response = await call("/paymentLinks", {
        method: "POST",
        headers: { "Idempotency-Key": request.idempotencyKey },
        body: JSON.stringify({
          reference: request.orderId,
          merchantAccount: config.merchantAccount,
          amount: { value: request.amountMinor, currency: request.currency },
          description: request.productName,
          returnUrl: request.returnUrl,
        }),
      });
      if (!response.ok) {
        throw new PaymentProviderError("provider_error", "Adyen payment link failed", {
          status: response.status,
        });
      }
      const data: unknown = await response.json();
      if (!isObject(data) || typeof data.id !== "string" || typeof data.url !== "string") {
        throw new PaymentProviderError("provider_error", "Adyen returned no payment link");
      }
      return { providerRef: data.id, checkoutUrl: data.url };
    },

    async getOrderStatus(providerRef: string): Promise<OrderStatus | null> {
      const response = await call(`/paymentLinks/${encodeURIComponent(providerRef)}`, {
        method: "GET",
      });
      if (response.status === 404) return null;
      if (!response.ok) {
        throw new PaymentProviderError("provider_error", "Adyen status lookup failed", {
          status: response.status,
        });
      }
      const data: unknown = await response.json();
      const status = isObject(data) && typeof data.status === "string" ? data.status : "";
      return STATUS_BY_LINK[status] ?? null;
    },

    verifyWebhook(rawBody: string): VerifyResult {
      if (!isConfigured()) return { ok: false, status: 503, reason: "Adyen is not configured" };
      let parsed: unknown;
      try {
        parsed = JSON.parse(rawBody);
      } catch {
        return { ok: false, status: 400, reason: "Invalid JSON" };
      }
      const list = isObject(parsed) ? parsed.notificationItems : null;
      if (!Array.isArray(list) || list.length === 0) {
        return { ok: false, status: 400, reason: "No notification items" };
      }
      const events: PortEvent[] = [];
      for (const entry of list) {
        const item = isObject(entry) ? (entry.NotificationRequestItem as NotificationItem) : null;
        const given = item?.additionalData?.hmacSignature;
        if (!item || typeof given !== "string") {
          return { ok: false, status: 400, reason: "Missing signature" };
        }
        if (!signatureMatches(given, expectedSignature(item, config.hmacKey))) {
          return { ok: false, status: 400, reason: "Invalid signature" };
        }
        events.push(toEvent(item));
      }
      return { ok: true, events };
    },
  };
}
