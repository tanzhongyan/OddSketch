# Design: Stripe Payments Plumbing

Requirements: `.kiro/specs/payments-stripe/requirements.md`. The client, error mapping and webhook verification are in `.kiro/specs/payments-stripe-sdk/design.md`.

## Files

| File                                                                  | Change                                                                                                                                                                             |
| --------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/server/payments/types.ts`                                        | `CheckoutParams` gains `mode?: "payment" \| "subscription"`, `productName?: string`, `idempotencyKey?: string`; `NormalizedPaymentEvent` gains `clientReferenceId: string \| null` |
| `src/server/payments/errors.ts` (new)                                 | `PaymentProviderError`                                                                                                                                                             |
| `src/server/payments/providers/stripe-params.ts` (new)                | parameter validation and mapping to the library's types                                                                                                                            |
| `src/server/payments/providers/stripe.ts`                             | `createCheckout`, `createBillingPortal` call the client; `normalizeStripeEvent` reads `client_reference_id`                                                                        |
| `src/shared/config/env.js`                                            | `STRIPE_SECRET_KEY`                                                                                                                                                                |
| `.env.example`, `README.md`, `RUNBOOK.md`, `docs/recipes/payments.md` | document the key                                                                                                                                                                   |
| tests                                                                 | `errors.test.ts`, `stripe-params.test.ts`, additions to `stripe.test.ts`                                                                                                           |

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

## Checkout and portal rules

`toCheckoutSessionParams` and `toPortalSessionParams` (`providers/stripe-params.ts`, see the sdk design) apply requirements 2 and 3:

- `mode = params.mode ?? "payment"`.
- `amountMinor` path: one inline line item with `unit_amount`, lowercased `currency`, product name `params.productName ?? "OddSketch purchase"` and quantity 1.
- `priceId` path: one line item with that price and quantity 1.
- A `cus_` `customerId` becomes `customer`; any other value becomes `client_reference_id` (2.4).
- `success_url`, `cancel_url` and `metadata` are forwarded.
- The portal needs a `cus_` id and a `return_url`.

`normalizeStripeEvent` adds `clientReferenceId: typeof obj.client_reference_id === "string" && obj.client_reference_id.length > 0 ? obj.client_reference_id : null`.

## Security notes

- The key never leaves the server: the Stripe client is under `src/server/`, which `"use client"` files cannot import.
- No route accepts a price or amount from a client in this spec.
- Error messages carry Stripe's message (safe) and status, not request headers.

## Testing

| Req      | Test                                                                                                                                             |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1.1      | env schema accepts `sk_test_x`, `rk_live_x`, rejects `pk_x` (`env` test or a schema unit test)                                                   |
| 1.3      | `stripe.test.ts`: key unset → `not_configured`, no request                                                                                       |
| 2.1–2.7  | `stripe-params.test.ts` and `stripe.test.ts`: fields for each path, customer vs client reference, metadata, idempotency key; validation failures |
| 3.1, 3.2 | `stripe-params.test.ts` and `stripe.test.ts`                                                                                                     |
| 4.1–4.4  | `stripe.test.ts`: 400 with Stripe error body, 500 without body, connection failure, missing `url`; assert key absent from message                |
| 5.1, 5.2 | `stripe.test.ts`: event with and without `client_reference_id`; existing tests updated for the new field                                         |

Gate: `make check` green, then CI on `main`.
