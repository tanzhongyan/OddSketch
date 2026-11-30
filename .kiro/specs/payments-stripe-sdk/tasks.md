# Implementation Plan: Stripe Official SDK

**Goal:** Build the Stripe provider in `src/server/payments/providers/` on the official `stripe` package: checkout, billing portal and webhook verification, with the `PaymentProvider` interface, error codes and webhook route behaviour of the requirements.

**Architecture:** `stripe-client.ts` builds a lazily created, pinned Stripe client and maps library errors to `PaymentProviderError`. `stripe-params.ts` validates `CheckoutParams` and returns the library's param types. `stripe.ts` calls the library for checkout, portal and webhook verification. Tests inject the library's fetch-based HTTP client over a fake `fetch`; nothing reaches the network.

**Tech Stack:** TypeScript strict, Bun, `stripe` (latest, caret range), Vitest.

**Spec:** `.kiro/specs/payments-stripe-sdk/requirements.md` and `design.md`. Read both first.

## Global Constraints

- Only one new dependency: `stripe`, added with `bun add stripe` (latest release, caret range); its rationale goes in the pull request description and ADR 0003.
- No change to `types.ts`, `errors.ts`, `webhook.ts`, `index.ts`, `env.js` or any route file.
- Secrets read only via `{ env }` from `~/shared/config/env`; never logged or put in an error message.
- `make knip` clean without ignores (cover new exports in tests); `make anti-slop`, `make lint`, `make typecheck`, `make dupes`, `make policy` green.
- Comments and docs describe the code only; they never mention tools, assistants or how the change was produced.
- Test commands: `bun run test:unit src/server/payments`; `bun run test --project=db src/app/api/webhooks`.

### Task 1: Library-backed provider (requirements 1 to 4, 5.1, 6)

**Files:**

- Modify: `package.json`, `bun.lock` (via `bun add`)
- Create: `src/server/payments/providers/stripe-client.ts`, `stripe-client.test.ts`, `stripe-params.ts`, `stripe-params.test.ts`
- Modify: `src/server/payments/providers/stripe.ts`, `stripe.test.ts`
- Modify only to swap the hand-made signature for the library helper if needed: `src/app/api/webhooks/stripe/route.db.test.ts`

- [x] 1.1 `bun add stripe`. Confirm `package.json` has a caret range on the latest release (`^23.x`).
- [x] 1.2 `stripe-params.ts` per design: implement the validation rules of requirement 2.1 and 2.3 as `toCheckoutSessionParams(params): Stripe.Checkout.SessionCreateParams` and `toPortalSessionParams(params): Stripe.BillingPortal.SessionCreateParams`. `invalid_params` cases and messages, default product name, currency lowercased, `cus_` to `customer` else `client_reference_id`, metadata forwarded, quantity 1. Tests in `stripe-params.test.ts` assert the returned objects for every valid shape and every invalid case.
- [x] 1.3 `stripe-client.ts` per design: `createStripeClient(secretKey, httpClient?)` (standard `new Stripe(secretKey)` with library defaults; pass `{ httpClient }` only when given), `getStripe()` (lazy, cached per key, `not_configured` without `env.STRIPE_SECRET_KEY`), `getWebhookVerifier()` (no secret key needed, never sends a request), `toPaymentError(error)` (pass through `PaymentProviderError`; `StripeConnectionError` to `timeout`; other `StripeError` to `provider_error` with `details.status = statusCode`, `details.providerType = type`; anything else to `provider_error` with a fixed message). Tests: `getStripe` throws `not_configured` without the key and returns the same instance for the same key; `toPaymentError` for each branch, built from real `Stripe.errors.*` instances.
- [x] 1.4 `stripe.ts`: `createCheckout` and `createBillingPortal` per design (`getStripe()` first, then params, then `stripe.checkout.sessions.create(body, { idempotencyKey })` / `stripe.billingPortal.sessions.create(body)`, empty `id`/`url` to `provider_error`, every throw through `toPaymentError`). `verifyWebhook` per design steps 1 to 6, including the future-skew check and `receivedAt = nowSeconds * 1000`. The provider holds no HMAC code. `normalizeStripeEvent`, `EVENT_TYPE_MAP` and `isConfigured` stay as they are.
- [x] 1.5 `stripe.test.ts`: cover the webhook cases of requirement 4.2, signing payloads with `getWebhookVerifier().generateTestHeaderString({ payload, secret, timestamp })`; a malformed header and an expired timestamp both give "Bad signature". Outbound tests: mock `./stripe-client` `getStripe` (keep the real `toPaymentError` and `createStripeClient` via `vi.importActual`) to return `createStripeClient("sk_test_x", Stripe.createFetchHttpClient(fakeFetch))`; assert URL path `/v1/checkout/sessions` and `/v1/billing_portal/sessions`, method POST, the `Idempotency-Key` header when given, and form fields in the body (`line_items[0][price_data][unit_amount]`, `customer` or `client_reference_id`, `metadata[...]`). Error cases: fake fetch answering 400 `{ error: { type: "invalid_request_error", message: "bad" } }` gives `provider_error` with status 400 and that type; 500 with a non-JSON body gives `provider_error`; a rejecting fetch gives `timeout` (the test client may be built with `maxNetworkRetries: 0`, or fake timers used, so the test does not wait on retry back-off); no message contains the key. Cover `not_configured` and the env schema.
- [x] 1.6 `git grep -n "stripe-api\|stripePost\|buildCheckoutForm\|STRIPE_API_VERSION" src docs` returns nothing.
- [x] 1.7 Run: `bun run test:unit src/server/payments`, `bun run test --project=db src/app/api/webhooks`, `make typecheck`, `make lint`, `make knip`, `make anti-slop`, `make dupes`.

### Task 2: Docs (requirement 5.1)

**Files:**

- Modify: `docs/recipes/payments.md`

- [x] 2.1 `docs/recipes/payments.md`: say the Stripe provider uses the official `stripe` package with its default API version (`Stripe.API_VERSION`, `2026-11-18.endive` at the time of writing); tell the reader to create the Stripe webhook endpoint with that same API version and to check it again when a dependency update moves the package to a new major version.
- [x] 2.2 Run: `make lint`, `make policy`.

### Final gate

- [x] 3.1 `make check` green; push to `main`; CI and Template self-test green.
