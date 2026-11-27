# Requirements: Stripe Official SDK

## Intent

`src/server/payments/providers/` talks to Stripe through a hand-written `fetch` client (`stripe-api.ts`) and a hand-written webhook signature check (`stripe.ts` `verifyWebhook`). Both work, but they re-implement what Stripe's official Node library (`stripe` on npm) already provides and maintains: typed request and response shapes, automatic retries with idempotency keys, typed errors and webhook signature verification. This spec swaps the hand-written code for the library without changing what callers see.

OddSketch still sells nothing, so the scope stays generic plumbing, as in `.kiro/specs/payments-stripe/`.

## Goals

- `createCheckout`, `createBillingPortal` and `verifyWebhook` use the `stripe` package.
- Network failures are retried by the library, reusing one idempotency key across retries.
- The `PaymentProvider` interface, `PaymentProviderError` codes and the webhook route behave as today for every caller.
- No test reaches the network.

## Non-goals

- No checkout route, products catalogue, customer table, subscription status, fulfilment in `onEvent` or migration. These wait for a product decision (what is sold).
- No change to `src/server/payments/webhook.ts` (event recording, dedupe by `(provider, eventId)`, transaction, analytics).
- No thin events or event destinations (v2 API); the endpoint keeps receiving snapshot events.
- No frontend and no Stripe.js or publishable key.

## Constraints

- One new runtime dependency, `stripe`, logged in `docs/dependencies.md` with its rationale, as `AGENTS.md` requires.
- The secret key and webhook secret are read only through `{ env }`, never logged, never in an error message.
- Money stays integer minor units. `make knip` without ignores, `make anti-slop`, `make policy`, `make dupes` stay green.

## Requirements

### 1. Dependency and client

1.1 THE SYSTEM SHALL depend on the latest `stripe` release with a caret range (`^23.2.0` at the time of writing), as `bun add stripe` writes it. Automated dependency updates are set up separately.
1.2 THE SYSTEM SHALL build one Stripe client per process, lazily on first use, from `env.STRIPE_SECRET_KEY`, so a build or test without the key does not fail at import.
1.3 THE client SHALL be constructed the standard way, `new Stripe(secretKey)`, with the library's defaults: the API version the installed package is built for (`Stripe.API_VERSION`, `2026-11-18.endive` for 23.2.0), its default retry and timeout behaviour.
1.4 WHILE `STRIPE_SECRET_KEY` is unset, `createCheckout` and `createBillingPortal` SHALL fail with `not_configured` before any request, as today.

### 2. Checkout and portal

2.1 `createCheckout` SHALL keep today's rules: one-time payment from an inline amount or a price, subscription only with a price, exactly one of `amountMinor` and `priceId`, positive safe-integer amount, three-letter currency sent lowercased, `cus_` id as `customer` else as `client_reference_id`, metadata forwarded, default product name "OddSketch purchase". Invalid input SHALL fail with `invalid_params` before any request.
2.2 THE SYSTEM SHALL pass the caller's `idempotencyKey` to the library as the request's idempotency key; without one, the library's own key SHALL be used for its retries.
2.3 `createBillingPortal` SHALL keep requiring a `cus_` id and returning `{ portalUrl }`.
2.4 A reply without a non-empty `id` and `url` (checkout) or `url` (portal) SHALL fail with `provider_error`.

### 3. Errors

3.1 Every failure SHALL stay a `PaymentProviderError`.
3.2 A Stripe API error (invalid request, authentication, permission, rate limit, idempotency, API) SHALL map to `provider_error` with `details.status` from the HTTP status and `details.providerType` from the Stripe error type.
3.3 A connection failure or timeout after the library's retries SHALL map to `timeout`.
3.4 No error message or detail SHALL contain the secret key.

### 4. Webhook verification

4.1 `verifyWebhook` SHALL verify the `stripe-signature` header with the library, using `env.STRIPE_WEBHOOK_SECRET` and a 300 second tolerance, on the raw body string.
4.2 It SHALL keep today's results: 503 when the webhook secret is unset, 400 when the header is missing, 400 for any failed verification (bad signature, malformed header, outside tolerance), 400 for a payload without a string `id` and `type`, and the same normalized event (including `clientReferenceId` and the money checks) on success.
4.3 Verification SHALL not need `STRIPE_SECRET_KEY`, so a deployment that only receives webhooks keeps working.
4.4 `verifyWebhook` SHALL stay synchronous, matching the `PaymentProvider` interface; the route runs on the Node.js runtime, where the library's synchronous check is available.

### 5. Removal

5.1 `providers/stripe-api.ts`, its tests and the hand-written HMAC code SHALL be deleted.
5.2 `docs/recipes/payments.md` and `.kiro/specs/payments-stripe/design.md` SHALL say the provider now uses the library, and the recipe SHALL tell the reader to create the Stripe webhook endpoint with the same API version the client pins.

### 6. Testing

6.1 Outbound calls SHALL be tested through the library with an injected fake HTTP client (the library's fetch-based client wrapping a fake `fetch`), asserting method, path, idempotency key and the form fields Stripe receives.
6.2 Webhook tests SHALL sign payloads with the library's test header helper and cover the 4.2 cases.
6.3 Error mapping SHALL be tested for a 400 Stripe error, a 500 reply and a connection failure.

## Decisions

- D1. Caret range on `stripe`, the npm default. Upgrades arrive through automated dependency updates.
- D2. Keep the four `PaymentProviderError` codes; `timeout` also covers connection failures after retries, because callers handle both the same way (try again later).
- D3. Library defaults for API version, retries and timeout, as in Stripe's own Node examples. The API version follows the installed package, so the webhook endpoint is created with `Stripe.API_VERSION`.
- D4. Move from API version `2024-06-20` to the package's version. No webhook endpoint exists yet, so nothing has to be migrated.
