import type Stripe from "stripe";
import { PaymentProviderError } from "../errors";
import type { BillingPortalParams, CheckoutParams } from "../types";

const DEFAULT_PRODUCT_NAME = "OddSketch purchase";
const CURRENCY_RE = /^[a-zA-Z]{3}$/;

/** Validate checkout parameters and build Stripe Checkout Session creation params. */
export function toCheckoutSessionParams(
  params: CheckoutParams,
): Stripe.Checkout.SessionCreateParams {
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

  const lineItem: Stripe.Checkout.SessionCreateParams.LineItem = hasPrice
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

  return {
    mode,
    ...customerFields,
    line_items: [lineItem],
    success_url: params.successUrl,
    cancel_url: params.cancelUrl,
    ...(params.metadata !== undefined ? { metadata: params.metadata } : {}),
    ...(params.metadata !== undefined && mode === "payment"
      ? { payment_intent_data: { metadata: params.metadata } }
      : {}),
  };
}

/** Validate billing portal parameters and build Stripe Portal Session creation params. */
export function toPortalSessionParams(
  params: BillingPortalParams,
): Stripe.BillingPortal.SessionCreateParams {
  if (!params.customerId.startsWith("cus_")) {
    throw new PaymentProviderError("invalid_params", "customerId must be a Stripe cus_ id");
  }
  return {
    customer: params.customerId,
    return_url: params.returnUrl,
  };
}
