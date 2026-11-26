import { PaymentProviderError } from "../errors";
import type { BillingPortalParams, CheckoutParams } from "../types";

export const STRIPE_API_BASE = "https://api.stripe.com";
export const STRIPE_API_VERSION = "2024-06-20";
export const STRIPE_TIMEOUT_MS = 10_000;

const DEFAULT_PRODUCT_NAME = "OddSketch purchase";
const CURRENCY_RE = /^[a-zA-Z]{3}$/;

function appendFormValue(params: URLSearchParams, key: string, value: unknown): void {
  if (value === undefined) return;
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) {
      appendFormValue(params, `${key}[${i}]`, value[i]);
    }
    return;
  }
  if (typeof value === "object" && value !== null) {
    for (const [k, v] of Object.entries(value)) {
      appendFormValue(params, `${key}[${k}]`, v);
    }
    return;
  }
  params.append(key, String(value));
}

/**
 * Flatten nested objects and arrays into Stripe's bracketed form encoding
 * (for example `line_items[0][price_data][currency]=sgd`), skipping `undefined`.
 */
export function encodeForm(value: Record<string, unknown>, prefix?: string): URLSearchParams {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(value)) {
    const key = prefix ? `${prefix}[${k}]` : k;
    appendFormValue(params, key, v);
  }
  return params;
}

/** Validate checkout parameters and encode a Stripe Checkout Session creation body. */
export function buildCheckoutForm(params: CheckoutParams): URLSearchParams {
  const mode = params.mode ?? "payment";
  if (params.priceId !== undefined && params.priceId.trim().length === 0) {
    throw new PaymentProviderError("invalid_params", "priceId must be non-empty");
  }

  const hasAmount = params.amountMinor !== undefined;
  const hasPrice = params.priceId !== undefined;
  if (hasAmount === hasPrice) {
    throw new PaymentProviderError(
      "invalid_params",
      "Provide exactly one of amountMinor or priceId",
    );
  }
  if (mode === "subscription" && !hasPrice) {
    throw new PaymentProviderError("invalid_params", "subscription mode requires priceId");
  }
  if (hasAmount && (!Number.isSafeInteger(params.amountMinor) || (params.amountMinor ?? 0) <= 0)) {
    throw new PaymentProviderError("invalid_params", "amountMinor must be a positive safe integer");
  }
  if (!CURRENCY_RE.test(params.currency)) {
    throw new PaymentProviderError("invalid_params", "currency must be a 3-letter ISO code");
  }

  const lineItem = hasPrice
    ? { price: params.priceId, quantity: 1 }
    : {
        price_data: {
          currency: params.currency.toLowerCase(),
          unit_amount: params.amountMinor,
          product_data: { name: params.productName ?? DEFAULT_PRODUCT_NAME },
        },
        quantity: 1,
      };

  const customerFields = params.customerId.startsWith("cus_")
    ? { customer: params.customerId }
    : { client_reference_id: params.customerId };

  return encodeForm({
    mode,
    ...customerFields,
    line_items: [lineItem],
    success_url: params.successUrl,
    cancel_url: params.cancelUrl,
    metadata: params.metadata,
  });
}

/** Validate billing portal parameters and encode a Stripe Portal Session creation body. */
export function buildPortalForm(params: BillingPortalParams): URLSearchParams {
  if (!params.customerId.startsWith("cus_")) {
    throw new PaymentProviderError("invalid_params", "customerId must be a Stripe cus_ id");
  }
  return encodeForm({
    customer: params.customerId,
    return_url: params.returnUrl,
  });
}

function redactSecret(message: string, secretKey: string): string {
  return secretKey.length > 0 ? message.replaceAll(secretKey, "[redacted]") : message;
}

function isAbortError(error: unknown): boolean {
  if (typeof error !== "object" || error === null || !("name" in error)) return false;
  return error.name === "TimeoutError" || error.name === "AbortError";
}

function parseStripeErrorBody(
  rawText: string,
  status: number,
  secretKey: string,
): { message: string; providerType?: string } {
  const fallback = `Stripe API error (${status})`;
  try {
    const parsed: unknown = JSON.parse(rawText);
    if (typeof parsed !== "object" || parsed === null || !("error" in parsed)) {
      return { message: fallback };
    }
    const errObj = (parsed as { error?: unknown }).error;
    if (typeof errObj !== "object" || errObj === null) {
      return { message: fallback };
    }
    const rawType = (errObj as { type?: unknown }).type;
    const rawMessage = (errObj as { message?: unknown }).message;
    const providerType = typeof rawType === "string" && rawType.length > 0 ? rawType : undefined;
    const message =
      typeof rawMessage === "string" && rawMessage.length > 0
        ? redactSecret(rawMessage, secretKey)
        : fallback;
    return providerType ? { message, providerType } : { message };
  } catch {
    return { message: fallback };
  }
}

export interface StripePostOptions {
  secretKey: string;
  idempotencyKey?: string;
  fetchImpl?: typeof fetch;
}

/** Send a form-encoded POST request to Stripe's REST API and map failures to PaymentProviderError. */
export async function stripePost<T>(
  path: string,
  form: URLSearchParams,
  options: StripePostOptions,
): Promise<T> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const headers: Record<string, string> = {
    Authorization: `Bearer ${options.secretKey}`,
    "Content-Type": "application/x-www-form-urlencoded",
    "Stripe-Version": STRIPE_API_VERSION,
  };
  if (options.idempotencyKey) {
    headers["Idempotency-Key"] = options.idempotencyKey;
  }

  let response: Response;
  try {
    response = await fetchImpl(`${STRIPE_API_BASE}${path}`, {
      method: "POST",
      headers,
      body: form.toString(),
      signal: AbortSignal.timeout(STRIPE_TIMEOUT_MS),
    });
  } catch (error) {
    if (isAbortError(error)) {
      throw new PaymentProviderError("timeout", "Stripe request timed out");
    }
    const rawMsg = error instanceof Error ? error.message : "Stripe request failed";
    throw new PaymentProviderError("provider_error", redactSecret(rawMsg, options.secretKey));
  }

  const rawText = await response.text();
  if (!response.ok) {
    const { message, providerType } = parseStripeErrorBody(
      rawText,
      response.status,
      options.secretKey,
    );
    throw new PaymentProviderError("provider_error", message, {
      status: response.status,
      ...(providerType ? { providerType } : {}),
    });
  }

  try {
    return JSON.parse(rawText) as T;
  } catch {
    throw new PaymentProviderError("provider_error", "Invalid JSON response from Stripe", {
      status: response.status,
    });
  }
}
