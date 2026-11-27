import Stripe from "stripe";
import { env } from "~/shared/config/env";
import { PaymentProviderError } from "../errors";

let cachedClient: Stripe | undefined;
let cachedKey: string | undefined;
let cachedVerifier: Stripe["webhooks"] | undefined;

/** Build a Stripe client using the package defaults, with an optional test HTTP client. */
export function createStripeClient(secretKey: string, httpClient?: Stripe.HttpClient): Stripe {
  return httpClient ? new Stripe(secretKey, { httpClient }) : new Stripe(secretKey);
}

/** Return a lazily created Stripe client for the configured secret key. */
export function getStripe(): Stripe {
  const key = env.STRIPE_SECRET_KEY;
  if (!key) {
    throw new PaymentProviderError("not_configured", "STRIPE_SECRET_KEY is not configured");
  }
  if (!cachedClient || cachedKey !== key) {
    cachedClient = createStripeClient(key);
    cachedKey = key;
  }
  return cachedClient;
}

/** Return Stripe's webhook verifier without requiring `STRIPE_SECRET_KEY`. */
export function getWebhookVerifier(): Stripe["webhooks"] {
  cachedVerifier ??= createStripeClient("webhook_verifier_only").webhooks;
  return cachedVerifier;
}

/** Map Stripe SDK and unknown errors to `PaymentProviderError`. */
export function toPaymentError(error: unknown): PaymentProviderError {
  if (error instanceof PaymentProviderError) {
    return error;
  }
  if (error instanceof Stripe.errors.StripeConnectionError) {
    return new PaymentProviderError("timeout", "Stripe request timed out");
  }
  if (error instanceof Stripe.errors.StripeError) {
    const providerType = error.rawType ?? error.type;
    return new PaymentProviderError("provider_error", error.message || "Stripe API error", {
      ...(error.statusCode !== undefined ? { status: error.statusCode } : {}),
      ...(providerType ? { providerType } : {}),
    });
  }
  return new PaymentProviderError("provider_error", "Stripe request failed");
}
