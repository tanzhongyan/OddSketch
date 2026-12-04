# Design Document

## Overview

The port lives in `src/server/payments/port/`. It sits beside the older Stripe-shaped `PaymentProvider` in `src/server/payments/types.ts`, which stays untouched until the Stripe adapter is moved onto the port.

## Components

| File                        | Role                                                                                                          |
| --------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `port/types.ts`             | `OrderPaymentProvider`, `PortEvent`, `OrderStore`, `EntitlementHook`, `OrderStatus`                           |
| `port/apply.ts`             | The transition table and `applyPortEvent`, the one code path for webhooks and reconciliation (R3.6, R3.8, R4) |
| `port/reconcile.ts`         | `reconcileOrders`, the daily job (R5)                                                                         |
| `port/reconcile-handler.ts` | The cron route handler: 401 without the secret, 503 without a provider                                        |
| `port/adyen.ts`             | Adyen adapter: payment links, per-item HMAC, status lookup. All HTTP goes through an injected `fetch`         |
| `port/fakes.ts`             | In-memory order store and provider used by every test                                                         |
| `port/db-store.ts`          | Postgres `OrderStore` over the `orders` table                                                                 |
| `port/registry.ts`          | Registration points for the provider and the entitlement hook                                                 |

## Key decisions

- **Order lookup.** An event carries `orderId` when the provider echoes our reference (Adyen `merchantReference`) and `providerRef` otherwise. `orderId` wins. Adyen needs both because the payment link id is only known to us after checkout creation.
- **Atomic change.** `OrderStore.transition` compares the old status, updates, writes the audit row and runs the entitlement hook in one transaction. A hook failure rolls the status back and the webhook answers 500 so the provider retries (R4.1, R7.3).
- **Stale events.** A change the transition table forbids returns `stale`, writes nothing and calls no hook. A `dispute.closed` event is stale unless the order is `disputed`.
- **Reconcile.** Final provider statuses go through `applyStatusChange`, the same path as a webhook. A status a pending order cannot reach (for example `refunded`) is a mismatch: a JSON error line and an entry in the report for the admin payments view.
- **Adyen is tested against fakes only.** No test calls Adyen. HMAC checks use `node:crypto` until `@adyen/api-library` is installed (R1.7).

## Open items

- Audit rows: `port/db-store.ts` logs a JSON line until an order audit table exists.
- Env: `ADYEN_*` are not yet in `env.js`; nothing registers the provider, so the reconcile route answers 503.
- Entitlement hook: not registered by the sponsor spec yet; hook calls throw until it is.

## From payments-one-port

### Shape after the change

```
sponsor checkout ─▶ registry.activeProvider().createCheckout ─▶ Stripe | Adyen
webhook routes ─▶ port/webhook.ts handlePortWebhook ─▶ provider.verifyWebhook ─▶ PortEvent[]
                 ─▶ webhook_events row ─▶ applyPortEvent ─▶ orders + order_status_audit + sponsorEntitlementHook (one tx)
                 ─▶ after commit: analytics, Adyen receipt
admin payments ─▶ orders + order_status_audit + webhook_events.order_id
reconcile cron / admin reconcile ─▶ provider.getOrderStatus(providerRef) ─▶ applyStatusChange
```

### Port changes (`src/server/payments/port/types.ts`)

- `CheckoutRequest` gains `cancelUrl?: string` (Stripe only) and `metadata: Record<string, string>`.
- `PortEvent` gains `refundedTotalMinor?: number` (Stripe, cumulative) next to `refundedMinor` (Adyen, this refund), and `rawType: string`, `payload: Record<string, unknown>` for the webhook_events row.
- `OrderPaymentProvider` gains optional `resolveOrderId?(event: PortEvent): Promise<string | null>`.
- `apply.ts`: for a refund, `add = refundedMinor ?? max(0, refundedTotalMinor - order.refundedMinor)`. `add = 0` returns `stale`.

### Registry (`port/registry.ts`)

- `providersFromEnv(env)` builds Stripe when `STRIPE_WEBHOOK_SECRET` is set and Adyen when its three keys are set.
- `getOrderProvider(name?)`: with a name, that provider; without one, the Active_Provider. Null when not configured.
- `entitlementHook` and `registerEntitlementHook` stay.

### Stripe adapter (`providers/stripe.ts`, rewritten on the Port)

- `createCheckout`: `toCheckoutSessionParams` (kept, inputs mapped) with `client_reference_id = orderId`, metadata on the session and the payment intent, `success_url = returnUrl`, `cancel_url = cancelUrl`, idempotency key. Returns `{checkoutUrl: session.url, providerRef: session.id}`.
- `getOrderStatus(sessionId)`: `checkout.sessions.retrieve`. `complete` with `paid` means paid, `expired` means expired, `open` means pending; a refunded or disputed charge is not read here (reconciliation only fixes stuck pending orders). Not found means null.
- `verifyWebhook`: the current SDK check, then the mapping in requirement 4. `orderId` comes from `metadata.orderId`, or for a charge from `charge.metadata.orderId`. `eventId` is the Stripe event id.
- `resolveOrderId`: disputes; reads `payment_intent` metadata with `paymentIntents.retrieve` (the current `resolveEventMetadata` logic).
- `webhookAck: '{"received":true}'`, sent with content-type `application/json`.
- `createBillingPortal`: removed if `grep -rn createBillingPortal src` shows no caller outside payments; otherwise kept as a Stripe-only export.

### Adyen adapter (`providers/adyen.ts`, moved from `port/adyen.ts`)

- Production builds `new Client({ apiKey, environment: "TEST" | "LIVE", liveEndpointUrlPrefix })` and `new CheckoutAPI(client).PaymentLinksApi`. The adapter takes a small injected `AdyenLinks` interface (`create(request, idempotencyKey)`, `get(linkId)`) so tests pass a fake; the default wraps `paymentLinks` and `getPaymentLink`.
- The HMAC check uses `new hmacValidator().validateHMAC(item, hmacKey)` from the library. The test helper keeps its own node:crypto signer, so the tests check the library against an independent implementation.
- Payment link request: `reference = orderId`, `merchantAccount`, `amount`, `description = productName`, `returnUrl`, `metadata`.
- Event mapping, merchant account check, status map and `webhookAck: "[accepted]"` stay as in `port/adyen.ts`.

### Webhook_Handler (`port/webhook.ts`)

```
provider = getOrderProvider(name) ?? 404;  configured ?? 503
raw = readRawBody; v = provider.verifyWebhook(raw, headers); !ok -> v.status
for e in v.events:
  e.orderId ??= await provider.resolveOrderId?.(e)
  row = insert webhook_events(provider, eventId, type=rawType, payload, order_id, status='received') on conflict do nothing returning id
  existing = row ? null : select status ...;  if existing.status == 'processed' -> skip
  result = await applyPortEvent(deps, e)            // own tx: order + audit + hook
  update webhook_events set status='processed'
  if result == 'applied': postCommit(e)            // analytics; Adyen receipt on checkout.completed
any throw -> log, 500
return 200 provider.webhookAck
```
Migration: `webhook_events.order_id uuid null` plus an index on `(order_id)`, made with `bun run db:generate`.

### Checkout (`features/cosmetics/server/sponsor.ts`)

`startSponsorCheckout`: owned check, then `getOrderProvider()`. Insert the Order (`provider = active.name`, `providerRef = null`) with on-conflict-do-nothing. Call `createCheckout`, then set `providerRef` where `id = orderId and status = 'pending'`. `sponsorCheckoutStatus(sessionId)` matches `orders.id = sessionId` (only when it is a uuid) or `orders.provider_ref = sessionId`, and `player_id`.

### Admin (`features/admin/server/owner.ts`)

`loadOrderSnapshot` reads `orders` (stored status, amount, currency, provider, player, created), the tier from `PRODUCTS` by `productKey`, `latestEventStatus` from the newest audit `to_status`, and stuck events from `webhook_events` where `order_id` matches, `status = 'received'` and the row is older than 1 h. Reconcile calls `getOrderProvider(order.provider).getOrderStatus(order.providerRef)` and, on a different status, `applyStatusChange`, keeping today's audit and error behaviour. The contract output is unchanged.

### Receipt (`server/payments/receipt.ts`)

`sendAdyenReceipt(order)`: `getAuthUser` is extended to return `email`; `sendEmail({to, subject: "Your OddSketch receipt", html, text})`. Called only after commit, for `provider = adyen` and result `applied`. Errors are logged (`payments.receipt_failed`) and swallowed.

### Testing

- Contract tests: one suite run against both adapters with recorded fixtures (`port/contract.test.ts`): checkout request shape, every event mapping, bad signature, multi-item Adyen batch.
- Webhook_Handler db tests: first delivery applies once, redelivery is a no-op, a failed apply returns 500 and the retry applies, Adyen ack body, unknown provider 404.
- Refund property test: any order of partial and cumulative refund events never counts more than the total.
- Sponsor checkout and status db tests; admin payments db tests (existing ones moved off Stripe payloads).
- Receipt unit test with the fake email transport; no email when the account has none.
- e2e: the shop's sponsor flow fixtures stay green in the final `make e2e`.

### Risk

This touches working Stripe code, so it gets a full code review after the build. Real Adyen calls are untested until there is an account; the first live check is one test payment in Adyen's test environment.

## From payments-stripe

Requirements: `.kiro/specs/payments/requirements.md`. The client, error mapping and webhook verification are in `.kiro/specs/payments/design.md`.

### Files

| File                                                       | Change                                                                                                                                                                             |
| ---------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/server/payments/types.ts`                             | `CheckoutParams` gains `mode?: "payment" \| "subscription"`, `productName?: string`, `idempotencyKey?: string`; `NormalizedPaymentEvent` gains `clientReferenceId: string \| null` |
| `src/server/payments/errors.ts` (new)                      | `PaymentProviderError`                                                                                                                                                             |
| `src/server/payments/providers/stripe-params.ts` (new)     | parameter validation and mapping to the library's types                                                                                                                            |
| `src/server/payments/providers/stripe.ts`                  | `createCheckout`, `createBillingPortal` call the client; `normalizeStripeEvent` reads `client_reference_id`                                                                        |
| `src/shared/config/env.js`                                 | `STRIPE_SECRET_KEY`                                                                                                                                                                |
| `.env.example`, `README.md`, `RUNBOOK.md`, `OPERATIONS.md` | document the key                                                                                                                                                                   |
| tests                                                      | `errors.test.ts`, `stripe-params.test.ts`, additions to `stripe.test.ts`                                                                                                           |

### Error type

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

### Checkout and portal rules

`toCheckoutSessionParams` and `toPortalSessionParams` (`providers/stripe-params.ts`, see the sdk design) apply requirements 2 and 3:

- `mode = params.mode ?? "payment"`.
- `amountMinor` path: one inline line item with `unit_amount`, lowercased `currency`, product name `params.productName ?? "OddSketch purchase"` and quantity 1.
- `priceId` path: one line item with that price and quantity 1.
- A `cus_` `customerId` becomes `customer`; any other value becomes `client_reference_id` (2.4).
- `success_url`, `cancel_url` and `metadata` are forwarded.
- The portal needs a `cus_` id and a `return_url`.

`normalizeStripeEvent` adds `clientReferenceId: typeof obj.client_reference_id === "string" && obj.client_reference_id.length > 0 ? obj.client_reference_id : null`.

### Security notes

- The key never leaves the server: the Stripe client is under `src/server/`, which `"use client"` files cannot import.
- No route accepts a price or amount from a client in this spec.
- Error messages carry Stripe's message (safe) and status, not request headers.

### Testing

| Req      | Test                                                                                                                                             |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1.1      | env schema accepts `sk_test_x`, `rk_live_x`, rejects `pk_x` (`env` test or a schema unit test)                                                   |
| 1.3      | `stripe.test.ts`: key unset → `not_configured`, no request                                                                                       |
| 2.1–2.7  | `stripe-params.test.ts` and `stripe.test.ts`: fields for each path, customer vs client reference, metadata, idempotency key; validation failures |
| 3.1, 3.2 | `stripe-params.test.ts` and `stripe.test.ts`                                                                                                     |
| 4.1–4.4  | `stripe.test.ts`: 400 with Stripe error body, 500 without body, connection failure, missing `url`; assert key absent from message                |
| 5.1, 5.2 | `stripe.test.ts`: event with and without `client_reference_id`; existing tests updated for the new field                                         |

Gate: `make check` green, then CI on `main`.

## From payments-stripe-sdk

Requirements: `.kiro/specs/payments/requirements.md`.

### Library facts this design relies on

Checked against the published `stripe@23.2.0` package:

- `import Stripe from "stripe"`; `new Stripe(key, { apiVersion, maxNetworkRetries, timeout, httpClient, appInfo })`. Defaults: 1 retry, 80 000 ms timeout. Requires Node 20+.
- `Stripe.API_VERSION`/`ApiVersion` is `2026-11-18.endive`; the types describe only that version.
- Per request options: `{ idempotencyKey, timeout, maxNetworkRetries }`. The library adds an idempotency key to retried POSTs when none is given.
- Errors: `Stripe.errors.StripeError` with `type`, `statusCode`, `code`, `requestId`; subclasses `StripeInvalidRequestError`, `StripeAPIError`, `StripeAuthenticationError`, `StripePermissionError`, `StripeRateLimitError`, `StripeConnectionError`, `StripeIdempotencyError`, `StripeSignatureVerificationError`.
- Webhooks: `stripe.webhooks.constructEvent(payload, header, secret, tolerance?)` (sync, Node crypto) and `constructEventAsync`; `generateTestHeaderString({ payload, secret, timestamp? })` for tests.
- `Stripe.createFetchHttpClient(fetchFn)` builds an HTTP client over any `fetch`, which is the test seam.
- The package's `bun`, `worker` and `browser` export conditions load a fetch and Web Crypto build where only `constructEventAsync` works. Next.js server code resolves the Node build, and the webhook route has no edge runtime, so the sync call is safe there. Scripts under Bun do not verify webhooks.

### Files

| File                                                   | Change                                                                                         |
| ------------------------------------------------------ | ---------------------------------------------------------------------------------------------- |
| `package.json`, `bun.lock`                             | add `stripe` (`bun add stripe`, caret range)                                                   |
| `src/server/payments/providers/stripe-client.ts` (new) | `createStripeClient`, `getStripe`, `getWebhookVerifier`, `toPaymentError`                      |
| `src/server/payments/providers/stripe-params.ts` (new) | `toCheckoutSessionParams`, `toPortalSessionParams` (validation, returning library param types) |
| `src/server/payments/providers/stripe.ts`              | calls the library; HMAC code removed                                                           |
| tests                                                  | `stripe-client.test.ts`, `stripe-params.test.ts`, `stripe.test.ts` rewritten for the library   |
| `OPERATIONS.md`                                        | note the library and its API version                                                           |

`types.ts`, `errors.ts`, `webhook.ts`, `index.ts`, `env.js` and the routes do not change.

### `stripe-client.ts`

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

### `stripe-params.ts`

The rules of requirement 2.1, returning `Stripe.Checkout.SessionCreateParams` and `Stripe.BillingPortal.SessionCreateParams`. The library does the form encoding.

### `stripe.ts`

```ts
async createCheckout(params) {
  const stripe = getStripe();                            // not_configured first
  const body = toCheckoutSessionParams(params);          // invalid_params before any request
  try {
    const session = await stripe.checkout.sessions.create(body, { idempotencyKey: params.idempotencyKey });
    if (!session.id || !session.url) throw new PaymentProviderError("provider_error", "Stripe checkout response missing id or url");
    return { checkoutUrl: session.url, sessionId: session.id };
  } catch (error) { throw toPaymentError(error); }
}
```

`createBillingPortal` follows the same shape with `stripe.billingPortal.sessions.create`. A missing key is reported before invalid input.

`verifyWebhook`:

1. No `env.STRIPE_WEBHOOK_SECRET` → `{ ok: false, status: 503 }`.
2. No `stripe-signature` header → `400 "Missing signature"`.
3. Future skew: the library only rejects signatures that are too old (`now - t > tolerance`), so the check also rejects `t` more than 300 s in the future: read the `t=` value from the header; if it parses as an integer and `t - nowSeconds > 300`, return `400 "Signature timestamp outside tolerance"`.
4. `getWebhookVerifier().constructEvent(rawBody, header, secret, 300, undefined, nowSeconds * 1000)`. The library's `receivedAt` is in **milliseconds** (it divides by 1000), so the seconds value is multiplied. `StripeSignatureVerificationError` → `400 "Bad signature"`.
5. `constructEvent` runs `JSON.parse` after the signature passes; a `SyntaxError` → `400 "Invalid JSON payload"`. Event lacking string `id`/`type` → `400 "Invalid event"`.
6. `normalizeStripeEvent(event)` unchanged.

The reason strings for a malformed header and an expired timestamp collapse into "Bad signature". Only the status is part of the route's contract (`webhook.ts` returns the reason in the body, and nothing reads it).

### Testing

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
