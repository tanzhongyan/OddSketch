# Design: Stripe Official SDK

Requirements: `.kiro/specs/payments-stripe-sdk/requirements.md`. Supersedes "Why no SDK" and the `stripe-api.ts` section of `.kiro/specs/payments-stripe/design.md`.

## Library facts this design relies on

Checked against the published `stripe@23.2.0` package:

- `import Stripe from "stripe"`; `new Stripe(key, { apiVersion, maxNetworkRetries, timeout, httpClient, appInfo })`. Defaults: 1 retry, 80 000 ms timeout. Requires Node 20+.
- `Stripe.API_VERSION`/`ApiVersion` is `2026-11-18.endive`; the types describe only that version.
- Per request options: `{ idempotencyKey, timeout, maxNetworkRetries }`. The library adds an idempotency key to retried POSTs when none is given.
- Errors: `Stripe.errors.StripeError` with `type`, `statusCode`, `code`, `requestId`; subclasses `StripeInvalidRequestError`, `StripeAPIError`, `StripeAuthenticationError`, `StripePermissionError`, `StripeRateLimitError`, `StripeConnectionError`, `StripeIdempotencyError`, `StripeSignatureVerificationError`.
- Webhooks: `stripe.webhooks.constructEvent(payload, header, secret, tolerance?)` (sync, Node crypto) and `constructEventAsync`; `generateTestHeaderString({ payload, secret, timestamp? })` for tests.
- `Stripe.createFetchHttpClient(fetchFn)` builds an HTTP client over any `fetch`, which is the test seam.
- The package's `bun`, `worker` and `browser` export conditions load a fetch and Web Crypto build where only `constructEventAsync` works. Next.js server code resolves the Node build, and the webhook route has no edge runtime, so the sync call is safe there. Scripts under Bun do not verify webhooks.

## Files

| File                                                                | Change                                                                                                                        |
| ------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `package.json`, `bun.lock`                                          | add `stripe` (`bun add stripe`, caret range)                                                                                  |
| `docs/dependencies.md`                                              | ledger row: Stripe API client and webhook verification; replaces the hand-written `fetch` client                              |
| `src/server/payments/providers/stripe-client.ts` (new)              | `createStripeClient`, `getStripe`, `getWebhookVerifier`, `toPaymentError`                                                     |
| `src/server/payments/providers/stripe-params.ts` (new)              | `toCheckoutSessionParams`, `toPortalSessionParams` (validation moved from `stripe-api.ts`, now returning library param types) |
| `src/server/payments/providers/stripe.ts`                           | calls the library; HMAC code removed                                                                                          |
| `src/server/payments/providers/stripe-api.ts`, `stripe-api.test.ts` | deleted                                                                                                                       |
| tests                                                               | `stripe-client.test.ts`, `stripe-params.test.ts`, `stripe.test.ts` rewritten for the library                                  |
| `docs/recipes/payments.md`, `.kiro/specs/payments-stripe/design.md` | note the library and the pinned API version                                                                                   |

`types.ts`, `errors.ts`, `webhook.ts`, `index.ts`, `env.js` and the routes do not change.

## `stripe-client.ts`

```ts
export function createStripeClient(secretKey: string, httpClient?: Stripe.HttpClient): Stripe; // new Stripe(secretKey) with library defaults; httpClient only for tests
export function getStripe(): Stripe; // lazy singleton; throws PaymentProviderError("not_configured") without env.STRIPE_SECRET_KEY
export function getWebhookVerifier(): Stripe["webhooks"]; // a client that needs no secret key
export function toPaymentError(error: unknown): PaymentProviderError;
```

- `getStripe` caches per key value, so a test that stubs a different key gets a new client.
- `getWebhookVerifier` uses `Stripe.webhooks` through a client built with a fixed non-secret placeholder key; it never sends a request (requirement 4.3).
- `toPaymentError`: an existing `PaymentProviderError` passes through; `StripeConnectionError` becomes `timeout`; any other `StripeError` becomes `provider_error` with `{ status: statusCode, providerType: type }` and Stripe's message; anything else becomes `provider_error` with a fixed message. The library never puts the key in its messages; a test still asserts it.
- A test-only exported seam is avoided: tests pass `httpClient` to `createStripeClient` and use a `vi.mock` of `./stripe-client` `getStripe` where they test `stripe.ts`.

## `stripe-params.ts`

Same rules as today's `buildCheckoutForm` and `buildPortalForm` (requirement 2.1), returning `Stripe.Checkout.SessionCreateParams` and `Stripe.BillingPortal.SessionCreateParams`. The library does the form encoding.

## `stripe.ts`

```ts
async createCheckout(params) {
  const stripe = getStripe();                            // not_configured first, as today
  const body = toCheckoutSessionParams(params);          // invalid_params before any request
  try {
    const session = await stripe.checkout.sessions.create(body, { idempotencyKey: params.idempotencyKey });
    if (!session.id || !session.url) throw new PaymentProviderError("provider_error", "Stripe checkout response missing id or url");
    return { checkoutUrl: session.url, sessionId: session.id };
  } catch (error) { throw toPaymentError(error); }
}
```

`createBillingPortal` follows the same shape with `stripe.billingPortal.sessions.create`. The order of checks is today's: a missing key is reported before invalid input.

`verifyWebhook`:

1. No `env.STRIPE_WEBHOOK_SECRET` → `{ ok: false, status: 503 }`.
2. No `stripe-signature` header → `400 "Missing signature"`.
3. Future skew: the library only rejects signatures that are too old (`now - t > tolerance`), while today's check also rejects `t` more than 300 s in the future. Keep that: read the `t=` value from the header; if it parses as an integer and `t - nowSeconds > 300`, return `400 "Signature timestamp outside tolerance"`.
4. `getWebhookVerifier().constructEvent(rawBody, header, secret, 300, undefined, nowSeconds * 1000)`. The library's `receivedAt` is in **milliseconds** (it divides by 1000), so the seconds value is multiplied. `StripeSignatureVerificationError` → `400 "Bad signature"`.
5. `constructEvent` runs `JSON.parse` after the signature passes; a `SyntaxError` → `400 "Invalid JSON payload"`. Event lacking string `id`/`type` → `400 "Invalid event"`.
6. `normalizeStripeEvent(event)` unchanged.

The reason strings for a malformed header and an expired timestamp collapse into "Bad signature". Only the status is part of the route's contract (`webhook.ts` returns the reason in the body, and nothing reads it).

## Testing

| Req           | Test                                                                                                                                                                                                  |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1.2, 1.4      | `stripe-client.test.ts`: no key → `not_configured`, no HTTP call; same key → same client                                                                                                              |
| 1.3           | client uses `Stripe.API_VERSION` (no override)                                                                                                                                                        |
| 2.1           | `stripe-params.test.ts`: each valid shape and each `invalid_params` case                                                                                                                              |
| 2.2 to 2.4    | `stripe.test.ts` with `createStripeClient(key, Stripe.createFetchHttpClient(fakeFetch))`: path `/v1/checkout/sessions`, POST, `Idempotency-Key` header, form fields, missing `url` → `provider_error` |
| 3             | fake fetch returning 400 `{ error: { type: "invalid_request_error" } }`, 500, and rejecting → `provider_error`, `provider_error`, `timeout`; key absent from messages                                 |
| 4             | `generateTestHeaderString` signed payloads: good, wrong secret, old timestamp, missing header, no secret, missing `id`                                                                                |
| webhook route | `route.db.test.ts` keeps passing; switch its hand-made signature to `generateTestHeaderString` only if it builds one by hand                                                                          |

Gate: `make check` green, then CI and Template self-test on `main`.
