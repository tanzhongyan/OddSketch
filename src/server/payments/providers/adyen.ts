import {
  CheckoutAPI,
  Client,
  Config,
  EnvironmentEnum,
  HttpClientException,
  hmacValidator,
} from "@adyen/api-library";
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

// Payment links and the webhook HMAC check go through @adyen/api-library (payments-provider-port R1.7).
// Requests leave through the injected `fetch`, so tests never reach Adyen. The library's checkout
// base path is v72; the library sets it, not this adapter.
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

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Every signed field must be a string and the amount value a number before the HMAC reads them. */
function hasSignedShape(item: Record<string, unknown>): boolean {
  const keys = [
    "pspReference",
    "originalReference",
    "merchantAccountCode",
    "merchantReference",
    "eventCode",
    "success",
  ];
  if (!keys.every((key) => item[key] === undefined || typeof item[key] === "string")) return false;
  const amount = item.amount;
  if (amount === undefined) return true;
  return (
    isObject(amount) &&
    (amount.value === undefined || typeof amount.value === "number") &&
    (amount.currency === undefined || typeof amount.currency === "string")
  );
}

/**
 * The string Adyen signs: `psp:original:account:reference:value:currency:eventCode:success`, each
 * field with colons and backslashes escaped. The library's own data-to-sign does not escape, so the
 * library only compares the HMAC; this function builds the string.
 */
function signedData(item: NotificationItem): string {
  return [
    item.pspReference ?? "",
    item.originalReference ?? "",
    item.merchantAccountCode ?? "",
    item.merchantReference ?? "",
    String(item.amount?.value ?? ""),
    item.amount?.currency ?? "",
    item.eventCode ?? "",
    item.success ?? "",
  ]
    .map(escapeField)
    .join(":");
}

function toEvent(item: NotificationItem): PortEvent {
  const success = item.success === "true";
  let type: PortEventType = "unhandled";
  let outcome: PortEvent["outcome"];
  switch (item.eventCode) {
    case "AUTHORISATION":
      // A failed attempt is not final: the shopper can retry on the same payment link. The link
      // ends as `expired`, or the retry arrives as a paid event, so a failure changes nothing.
      if (success) type = "checkout.completed";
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
    rawType: item.eventCode ?? "",
    payload: item as Record<string, unknown>,
    // A reference that is not a uuid cannot be one of our orders, and Postgres throws on it.
    orderId: UUID.test(item.merchantReference ?? "") ? (item.merchantReference ?? null) : null,
    ...(type === "payment.refunded" ? { refundedMinor: item.amount?.value ?? 0 } : {}),
    ...(type === "checkout.completed"
      ? { amountMinor: item.amount?.value, currency: item.amount?.currency }
      : {}),
    ...(outcome ? { outcome } : {}),
  };
}

/**
 * The library's Client, sending through the injected fetch. The library builds the full endpoint
 * URL and the method; this function adds the key and the idempotency header, and turns a non-2xx
 * answer into the library's HttpClientException so callers see one error type.
 */
function linkClient(config: AdyenConfig): Client {
  const httpClient = {
    async request(
      endpoint: string,
      json: string | Buffer,
      _cfg: unknown,
      _apiKeyRequired: boolean,
      options?: { method?: string; idempotencyKey?: string },
    ): Promise<string> {
      const method = options?.method ?? "GET";
      const headers: Record<string, string> = {
        "X-API-Key": config.apiKey,
        "Content-Type": "application/json",
      };
      if (options?.idempotencyKey) headers["Idempotency-Key"] = options.idempotencyKey;
      const response = await config.fetch(endpoint, {
        method,
        headers,
        ...(method === "GET" ? {} : { body: String(json) }),
      });
      const text = await response.text();
      if (!response.ok) {
        throw new HttpClientException({
          message: "Adyen request failed",
          statusCode: response.status,
          responseBody: text,
        });
      }
      return text;
    },
  };
  return new Client(
    new Config({
      apiKey: config.apiKey,
      environment: config.environment === "live" ? EnvironmentEnum.LIVE : EnvironmentEnum.TEST,
      liveEndpointUrlPrefix: config.liveUrlPrefix,
    }),
    httpClient,
  );
}

export function createAdyenProvider(config: AdyenConfig): OrderPaymentProvider {
  const isConfigured = () =>
    Boolean(config.apiKey && config.merchantAccount && config.hmacKey) &&
    (config.environment === "test" || Boolean(config.liveUrlPrefix));

  const hmac = new hmacValidator();

  const requireConfigured = () => {
    if (!isConfigured())
      throw new PaymentProviderError("not_configured", "Adyen is not configured");
  };

  // Built on first use: the library rejects a live config without its URL prefix, and an
  // unconfigured provider must still construct.
  const links = () => new CheckoutAPI(linkClient(config)).PaymentLinksApi;

  return {
    name: PROVIDER,
    webhookAck: "[accepted]",
    isConfigured,

    async createCheckout(request: CheckoutRequest): Promise<CheckoutResponse> {
      requireConfigured();
      try {
        const link = await links().paymentLinks(
          {
            reference: request.orderId,
            merchantAccount: config.merchantAccount,
            amount: { value: request.amountMinor, currency: request.currency },
            description: request.productName,
            returnUrl: request.returnUrl,
            metadata: request.metadata,
          },
          { idempotencyKey: request.idempotencyKey },
        );
        if (typeof link.id !== "string" || typeof link.url !== "string") {
          throw new PaymentProviderError("provider_error", "Adyen returned no payment link");
        }
        return { providerRef: link.id, checkoutUrl: link.url };
      } catch (error) {
        if (error instanceof PaymentProviderError) throw error;
        throw new PaymentProviderError("provider_error", "Adyen payment link failed", {
          status: error instanceof HttpClientException ? error.statusCode : undefined,
        });
      }
    },

    async getOrderStatus(providerRef: string): Promise<OrderStatus | null> {
      requireConfigured();
      try {
        const link = await links().getPaymentLink(providerRef);
        return STATUS_BY_LINK[String(link.status)] ?? null;
      } catch (error) {
        if (error instanceof HttpClientException && error.statusCode === 404) return null;
        throw new PaymentProviderError("provider_error", "Adyen status lookup failed", {
          status: error instanceof HttpClientException ? error.statusCode : undefined,
        });
      }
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
        const raw = isObject(entry) ? entry.NotificationRequestItem : null;
        if (!isObject(raw) || !hasSignedShape(raw)) {
          return { ok: false, status: 400, reason: "Malformed notification item" };
        }
        const item = raw as NotificationItem;
        const given = item.additionalData?.hmacSignature;
        if (typeof given !== "string") {
          return { ok: false, status: 400, reason: "Missing signature" };
        }
        let signed: boolean;
        try {
          signed = hmac.validateHMACSignature(config.hmacKey, given, signedData(item));
        } catch {
          // The library refuses a key that is not hex; that is a configuration fault, not a bad request.
          return { ok: false, status: 503, reason: "Adyen HMAC key is malformed" };
        }
        if (!signed) return { ok: false, status: 400, reason: "Invalid signature" };
        if (item.merchantAccountCode !== config.merchantAccount) {
          return { ok: false, status: 400, reason: "Wrong merchant account" };
        }
        events.push(toEvent(item));
      }
      return { ok: true, events };
    },
  };
}
