# Design: Stripe Payments Plumbing

The `stripe-api.ts` client and "Why no SDK" are superseded by `.kiro/specs/payments-stripe-sdk/`.

Requirements: `.kiro/specs/payments-stripe/requirements.md`.

## Why no SDK

Two Stripe endpoints are needed (`POST /v1/checkout/sessions`, `POST /v1/billing_portal/sessions`). Plain `fetch` with a form-encoded body covers both in about 100 lines. The `stripe` package would add a dependency (ledger entry, bundle and upgrade churn) for two calls. If a later feature needs many endpoints, swapping in the SDK stays local to `providers/stripe-api.ts`.

## Files

| File                                                                  | Change                                                                                                                                                                             |
| --------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/server/payments/types.ts`                                        | `CheckoutParams` gains `mode?: "payment" \| "subscription"`, `productName?: string`, `idempotencyKey?: string`; `NormalizedPaymentEvent` gains `clientReferenceId: string \| null` |
| `src/server/payments/errors.ts` (new)                                 | `PaymentProviderError`                                                                                                                                                             |
| `src/server/payments/providers/stripe-api.ts` (new)                   | form encoder, request builders, `stripePost`                                                                                                                                       |
| `src/server/payments/providers/stripe.ts`                             | `createCheckout`, `createBillingPortal` call `stripe-api`; `normalizeStripeEvent` reads `client_reference_id`                                                                      |
| `src/shared/config/env.js`                                            | `STRIPE_SECRET_KEY`                                                                                                                                                                |
| `.env.example`, `README.md`, `RUNBOOK.md`, `docs/recipes/payments.md` | document the key                                                                                                                                                                   |
| tests                                                                 | `errors.test.ts`, `stripe-api.test.ts`, additions to `stripe.test.ts`                                                                                                              |

## Error type

```ts
export type PaymentErrorCode = "not_configured" | "invalid_params" | "provider_error" | "timeout";
export class PaymentProviderError extends Error {
  constructor(
    readonly code: PaymentErrorCode,
    message: string,
    readonly details?: { status?: number; providerType?: string },
  ) {
    super(message);
    this.name = "PaymentProviderError";
  }
}
```

## `stripe-api.ts`

- `STRIPE_API_BASE = "https://api.stripe.com"`, `STRIPE_API_VERSION = "2024-06-20"` (Q1), `STRIPE_TIMEOUT_MS = 10_000`.
- `encodeForm(value, prefix?)`: flattens nested objects and arrays into Stripe's bracket form (`line_items[0][price_data][currency]=sgd`, `metadata[k]=v`), skips `undefined`, returns `URLSearchParams`.
- `buildCheckoutForm(params: CheckoutParams): URLSearchParams`. Pure, validates per requirement 2.3 and throws `invalid_params`:
  - `mode = params.mode ?? "payment"`.
  - `amountMinor` path: `line_items[0][price_data][unit_amount]`, `[currency]` lowercased, `[product_data][name] = params.productName ?? "OddSketch purchase"`, `[quantity]=1`.
  - `priceId` path: `line_items[0][price]`, `[quantity]=1`.
  - `customerId.startsWith("cus_")` → `customer`, else `client_reference_id` (2.4).
  - `success_url`, `cancel_url`, `metadata[...]`.
- `buildPortalForm({ customerId, returnUrl })`: throws `invalid_params` unless `cus_`; sets `customer`, `return_url`.
- `stripePost<T>(path, form, { secretKey, idempotencyKey?, fetchImpl = fetch })`:
  - headers `Authorization: Bearer <key>`, `Content-Type: application/x-www-form-urlencoded`, `Stripe-Version`, optional `Idempotency-Key`;
  - `signal: AbortSignal.timeout(STRIPE_TIMEOUT_MS)`; an `AbortError`/`TimeoutError` becomes `timeout`; any other thrown fetch error becomes `provider_error` with the error's message;
  - non-2xx: parse `{ error: { type, message } }` when possible, throw `provider_error` with `status` and `providerType`; the message never contains the key;
  - 2xx: returns parsed JSON.

## `stripe.ts`

```ts
async createCheckout(params) {
  const secretKey = requireSecretKey();          // not_configured when env.STRIPE_SECRET_KEY is unset
  const form = buildCheckoutForm(params);
  const res = await stripePost<{ id?: unknown; url?: unknown }>("/v1/checkout/sessions", form, { secretKey, idempotencyKey: params.idempotencyKey });
  // 4.4: id and url must be non-empty strings
  return { checkoutUrl: res.url, sessionId: res.id };
}
```

`createBillingPortal` is the same shape against `/v1/billing_portal/sessions`, returning `{ portalUrl: res.url }`. The provider uses the global `fetch`; tests stub it with `vi.stubGlobal("fetch", ...)` and set the key with `vi.stubEnv` or a module-level override. Unit tests of `stripePost` pass `fetchImpl` directly.

`normalizeStripeEvent` adds `clientReferenceId: typeof obj.client_reference_id === "string" && obj.client_reference_id.length > 0 ? obj.client_reference_id : null`.

## Security notes

- The key never leaves the server: `stripe-api.ts` is under `src/server/`, which `"use client"` files cannot import.
- No route accepts a price or amount from a client in this spec.
- Error messages carry Stripe's message (safe) and status, not request headers.

## Testing

| Req      | Test                                                                                                                           |
| -------- | ------------------------------------------------------------------------------------------------------------------------------ |
| 1.1      | env schema accepts `sk_test_x`, `rk_live_x`, rejects `pk_x` (`env` test or a schema unit test)                                 |
| 1.3      | `stripe.test.ts`: key unset → `not_configured`, fetch not called                                                               |
| 2.1–2.7  | `stripe-api.test.ts`: form body for each path, customer vs client reference, metadata, idempotency header; validation failures |
| 3.1, 3.2 | `stripe-api.test.ts` and `stripe.test.ts`                                                                                      |
| 4.1–4.4  | `stripe-api.test.ts`: 400 with Stripe error body, 500 without body, timeout, missing `url`; assert key absent from message     |
| 5.1, 5.2 | `stripe.test.ts`: event with and without `client_reference_id`; existing tests updated for the new field                       |

Gate: `make check` green, then CI on `main`.
