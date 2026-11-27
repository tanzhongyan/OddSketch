# Implementation Plan: Stripe Official SDK

**Goal:** Replace the hand-written Stripe `fetch` client and webhook HMAC check in `src/server/payments/providers/` with the official `stripe` package, keeping the `PaymentProvider` interface, error codes and webhook route behaviour.

**Architecture:** `stripe-client.ts` builds a lazily created, pinned Stripe client and maps library errors to `PaymentProviderError`. `stripe-params.ts` validates `CheckoutParams` and returns the library's param types. `stripe.ts` calls the library for checkout, portal and webhook verification. Tests inject the library's fetch-based HTTP client over a fake `fetch`; nothing reaches the network.

**Tech Stack:** TypeScript strict, Bun, `stripe` (latest, caret range), Vitest.

**Spec:** `.kiro/specs/payments-stripe-sdk/requirements.md` and `design.md`. Read both first.

## Global Constraints

- Only one new dependency: `stripe`, added with `bun add stripe` (latest release, caret range).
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
- Delete: `src/server/payments/providers/stripe-api.ts`, `stripe-api.test.ts`
- Modify only to swap the hand-made signature for the library helper if needed: `src/app/api/webhooks/stripe/route.db.test.ts`

- [x] 1.1 `bun add stripe`. Confirm `package.json` has a caret range on the latest release (`^23.x`).
- [x] 1.2 `stripe-params.ts` per design: move the validation rules from `buildCheckoutForm` and `buildPortalForm` (read `stripe-api.ts` and `stripe-api.test.ts` before deleting them) into `toCheckoutSessionParams(params): Stripe.Checkout.SessionCreateParams` and `toPortalSessionParams(params): Stripe.BillingPortal.SessionCreateParams`. Same `invalid_params` cases and messages, same default product name, currency lowercased, `cus_` to `customer` else `client_reference_id`, metadata forwarded, quantity 1. Port every validation test from `stripe-api.test.ts` into `stripe-params.test.ts`, asserting the returned objects.
- [x] 1.3 `stripe-client.ts` per design: `createStripeClient(secretKey, httpClient?)` (standard `new Stripe(secretKey)` with library defaults; pass `{ httpClient }` only when given), `getStripe()` (lazy, cached per key, `not_configured` without `env.STRIPE_SECRET_KEY`), `getWebhookVerifier()` (no secret key needed, never sends a request), `toPaymentError(error)` (pass through `PaymentProviderError`; `StripeConnectionError` to `timeout`; other `StripeError` to `provider_error` with `details.status = statusCode`, `details.providerType = type`; anything else to `provider_error` with a fixed message). Tests: `getStripe` throws `not_configured` without the key and returns the same instance for the same key; `toPaymentError` for each branch, built from real `Stripe.errors.*` instances.
- [x] 1.4 `stripe.ts`: `createCheckout` and `createBillingPortal` per design (`getStripe()` first, then params, then `stripe.checkout.sessions.create(body, { idempotencyKey })` / `stripe.billingPortal.sessions.create(body)`, empty `id`/`url` to `provider_error`, every throw through `toPaymentError`). `verifyWebhook` per design steps 1 to 6, including the future-skew check and `receivedAt = nowSeconds * 1000`. Remove `node:crypto`, the HMAC code and the `stripe-api` import. Keep `normalizeStripeEvent`, `EVENT_TYPE_MAP` and `isConfigured` as they are.
- [x] 1.5 `stripe.test.ts`: keep every existing webhook case; signatures may stay hand-made with `createHmac` or move to `getWebhookVerifier().generateTestHeaderString({ payload, secret, timestamp })`. Update only reason strings that design says collapse into "Bad signature". Replace the outbound tests: mock `./stripe-client` `getStripe` (keep the real `toPaymentError` and `createStripeClient` via `vi.importActual`) to return `createStripeClient("sk_test_x", Stripe.createFetchHttpClient(fakeFetch))`; assert URL path `/v1/checkout/sessions` and `/v1/billing_portal/sessions`, method POST, the `Idempotency-Key` header when given, and form fields in the body (`line_items[0][price_data][unit_amount]`, `customer` or `client_reference_id`, `metadata[...]`). Error cases: fake fetch answering 400 `{ error: { type: "invalid_request_error", message: "bad" } }` gives `provider_error` with status 400 and that type; 500 with a non-JSON body gives `provider_error`; a rejecting fetch gives `timeout` (the test client may be built with `maxNetworkRetries: 0`, or fake timers used, so the test does not wait on retry back-off); no message contains the key. Keep the `not_configured` and env-schema tests.
- [x] 1.6 Delete `stripe-api.ts` and `stripe-api.test.ts`. `git grep -n "stripe-api\|stripePost\|buildCheckoutForm\|STRIPE_API_VERSION"` returns only files under `.kiro/specs/payments-stripe/`.
- [x] 1.7 Run: `bun run test:unit src/server/payments`, `bun run test --project=db src/app/api/webhooks`, `make typecheck`, `make lint`, `make knip`, `make anti-slop`, `make dupes`.

### Task 2: Docs (requirement 5.2, dependency ledger)

**Files:**

- Modify: `docs/dependencies.md`, `docs/decisions/0003-frontend-dependency-policy.md` (only if it keeps a list of approved runtime additions; otherwise leave it), `docs/recipes/payments.md`, `.kiro/specs/payments-stripe/design.md`

- [x] 2.1 `docs/dependencies.md`: add a runtime row for `stripe` in the table's existing format. Purpose: Stripe API client and webhook signature verification. Why the default was not enough: hand-written requests had no retries, typed responses or maintained signature checks. Replaced: hand-written `fetch` client and HMAC check.
- [x] 2.2 `docs/recipes/payments.md`: say the Stripe provider uses the official `stripe` package with its default API version (`Stripe.API_VERSION`, `2026-11-18.endive` at the time of writing); tell the reader to create the Stripe webhook endpoint with that same API version and to check it again when a dependency update moves the package to a new major version. Remove any mention of `2024-06-20` or `stripe-api.ts`.
- [x] 2.3 `.kiro/specs/payments-stripe/design.md`: add one line under the title saying the `stripe-api.ts` client and "Why no SDK" are superseded by `.kiro/specs/payments-stripe-sdk/`. Do not rewrite the rest.
- [x] 2.4 Run: `make lint`, `make policy`.

### Final gate

- [x] 3.1 `make check` green; push to `main`; CI and Template self-test green.
