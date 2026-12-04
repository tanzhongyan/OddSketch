# Implementation Plan

- [x] 1. Port types, transition table and `applyPortEvent` (R1.1-1.3, R3.6, R3.8, R4.1-4.6)
  - `src/server/payments/port/types.ts`, `apply.ts`, `apply.test.ts`, `fakes.ts`
- [x] 2. Daily reconcile job and route handler (R5.1-5.3, R5.5)
  - `reconcile.ts`, `reconcile-handler.ts`, `src/app/api/cron/payments-reconcile/route.ts` and tests
- [x] 3. Adyen adapter against fakes (R1.2, R1.8 partly, R3.1, R3.2, R3.5)
  - `adyen.ts`, `adyen.test.ts`
- [x] 4. Order audit table and Postgres store with the audit row in the transaction (R4.7)
  - Needs a table from Server-A; `db-store.ts` logs a JSON line meanwhile
- [x] 5. Add `@adyen/api-library` and swap the HMAC check (R1.7)
- [x] 6. `ADYEN_*` and `PAYMENT_PROVIDER` in `env.js`, `.env.example`, `DEVELOPMENT.md`; register the provider (R1.4, R1.5, R1.8, R7.1)
- [x] 7. Entitlement hook registered by sponsor-and-cosmetics (R4)
- [x] 8. Webhook route for the port: verify, record `webhook_events`, apply every event, answer `webhookAck` (R3.3-3.5)
- [x] 9. Checkout creation with the idempotency key and rate limit (R2)
- [x] 10. Move the Stripe adapter onto the port and run the contract tests against both (R1.6)
- [x] 11. Receipt email on `checkout.completed` for Adyen (R6.2)
- [x] 12. Add the `30 18 * * *` cron entry to `vercel.json` (owned by Requests)

## From payments-one-port

Repo /Users/weishen/NonSchool/Github/OddSketch, local main. Copy requirements.md, design.md and tasks.md into `.kiro/specs/payments/`. Test first: write each test, run it red, then write the code. Tick payments-provider-port tasks 5, 6, 8, 9, 10 and 11 when their parts land.

Files you may change: `src/server/payments/**`, `src/app/api/webhooks/**`, `src/app/api/cron/payments-reconcile/route.ts`, `src/features/cosmetics/server/{sponsor.ts,entitlement.ts,index.ts}` and their tests, `src/features/admin/server/owner.ts` and its tests, `src/server/auth/supabase-admin.ts` (email field only), `src/server/db/schema.ts` (`webhook_events.order_id` only), the new drizzle migration and `drizzle/meta/*`, `package.json` and `bun.lock` (`@adyen/api-library` only), `ARCHITECTURE.md`, `DEVELOPMENT.md` and `.env.example` (Adyen webhook URL only), and the `.kiro/specs/payments/*` and `payments-provider-port/tasks.md` checkboxes. Nothing else. Never edit "(FE, Opus 5.5)" text.

- [x] 1. Port types: `CheckoutRequest` (`cancelUrl`, `metadata`), `PortEvent` (`refundedTotalMinor`, `rawType`, `payload`), optional `resolveOrderId`. Refund property test in `apply.test.ts`, then the `apply.ts` change (R5).
- [x] 2. Add `@adyen/api-library` ^32.3.0 (`bun add`). Move `port/adyen.ts` to `providers/adyen.ts` with `git mv`, plus its test. Swap the HMAC check to the library's `hmacValidator` and the calls to `PaymentLinksApi` behind the injected `AdyenLinks`. The existing 22 Adyen tests stay green (R1.5).
- [x] 3. Stripe adapter on the Port: rewrite `providers/stripe.ts` to the design (createCheckout, getOrderStatus, verifyWebhook mapping per R4, resolveOrderId, webhookAck). Port the current `stripe.test.ts` cases to the new shape first, red, then the code. Keep `stripe-client.ts` and `stripe-params.ts`.
- [x] 4. Contract suite `port/contract.test.ts` run against both adapters with fixtures (R1, R4).
- [x] 5. Registry: `providersFromEnv`, `getOrderProvider(name?)` (R1.3), with tests.
- [x] 6. Migration: `webhook_events.order_id` uuid null plus index, via `bun run db:generate`. Migrations drift test green.
- [x] 7. Webhook_Handler `port/webhook.ts` per the design, db tests first (R3). Point both routes at it.
- [x] 8. Receipt: `getAuthUser` returns `email`; `payments/receipt.ts`; wired into the handler's post-commit for Adyen `applied` `checkout.completed`. Unit test with the fake email transport (R8).
- [x] 9. Checkout: `startSponsorCheckout` inserts the pending Order first, then uses the Port; return URL carries the order id; `sponsorCheckoutStatus` matches id or providerRef. db tests first (R2).
- [x] 10. Admin payments: `owner.ts` reads orders, audit and `webhook_events.order_id`; reconcile through the Port. Move the existing admin payments db tests off Stripe payloads first, red, then the code. Contract output unchanged (R7).
- [x] 11. Remove the old path: `payments/types.ts` (old interface), `payments/webhook.ts`, `payments/index.ts`, `sponsorPaymentHook` and their tests, once `grep` shows no users. `make knip` clean.
- [x] 12. Docs: ADR 0004 dependency note (`ARCHITECTURE.md`); `DEVELOPMENT.md` and `.env.example` Adyen webhook URL.
- [x] 13. Verify in order: unit tests for touched code, then `make check` under the shared lock (`mkdir /Users/weishen/.kiro/crew/workspace/scratch/make-check.lock`, wait 60 s if it exists, `rmdir` after) on a fresh migrated `OddSketch_pay`. No per-task e2e; the final batch e2e covers the shop flow. Commit in a few batches with explicit paths.
  - Done 2026-12-03: `make check` exits 0 on main with this work in place.

After the build: a separate full code review (this touches working Stripe code).

## From payments-stripe

**Goal:** Make `stripeProvider.createCheckout` and `createBillingPortal` call Stripe through the client of the [payments-stripe-sdk](../payments/tasks.md) plan, add `STRIPE_SECRET_KEY`, and carry `clientReferenceId` on webhook events. No route or table is added.

**Architecture:** `stripe-params.ts` validates `CheckoutParams` and maps them to the library's types. The client maps failures to a typed `PaymentProviderError`. The provider reads the key from `env` and calls the client. Tests inject a fake HTTP client; nothing reaches the network.

**Tech Stack:** TypeScript strict, zod 4 (`@t3-oss/env-nextjs`), Vitest.

**Spec:** `.kiro/specs/payments/requirements.md` and `design.md`. Read both first.

### Global Constraints

- No tRPC or API route. No schema change. The `stripe` dependency belongs to the payments-stripe-sdk plan.
- The secret key is read only via `{ env }` from `~/shared/config/env`, never logged, never in an error message.
- Money is integer minor units. Currency is sent lowercased to Stripe.
- `make knip` clean without ignores (cover new exports in tests); `make anti-slop`, `make lint`, `make typecheck` green.
- Test commands: `bun run test:unit src/server/payments`.
- Comments and docs describe the code only; they never mention tools, assistants or how the change was produced.

#### Task 1: Stripe checkout and billing portal (requirements 1 to 6)

**Files:**

- Create: `src/server/payments/errors.ts`, `src/server/payments/errors.test.ts`, `src/server/payments/providers/stripe-params.ts`, `src/server/payments/providers/stripe-params.test.ts`
- Modify: `src/server/payments/types.ts`, `src/server/payments/providers/stripe.ts`, `src/server/payments/providers/stripe.test.ts`, `src/shared/config/env.js`, `.env.example`, `README.md` (env table), `RUNBOOK.md` (secret rotation list), `OPERATIONS.md`
- Modify only if an existing expected object needs the new `clientReferenceId` field: `src/server/payments/webhook.test.ts`, `src/app/api/webhooks/stripe/route.db.test.ts`

- [x] 1.1 `errors.ts` per design "Error type"; small test that `code`, `details` and `name` are set and that it is an `Error`.
- [x] 1.2 `types.ts`: add `mode?`, `productName?`, `idempotencyKey?` to `CheckoutParams`; add `clientReferenceId: string | null` to `NormalizedPaymentEvent`.
- [x] 1.3 Tests first, then `stripe-params.ts` per design ("Checkout and portal rules"). Tests assert the exact params for the inline-amount path, the price path, subscription mode, `cus_` customer vs `client_reference_id`, metadata, and every `invalid_params` case of requirements 2.3 and 3.2.
- [x] 1.4 `env.js`: `STRIPE_SECRET_KEY: z.string().regex(/^(sk|rk)_/).optional()` in `server`, plus the `runtimeEnv` line, with a one-line doc comment like its neighbours. Document it in `.env.example` (commented placeholder `sk_test_...`), the README env table, the RUNBOOK rotation list and `OPERATIONS.md` (step 2 and the removal section). Do not read or write any `.env` file other than `.env.example`.
- [x] 1.5 `stripe.ts`: `createCheckout` and `createBillingPortal` call the client. `not_configured` when `env.STRIPE_SECRET_KEY` is unset, checked before any request. Check that a 2xx reply has non-empty string `id` and `url` (checkout) or `url` (portal), else `provider_error`. Add `clientReferenceId` to `normalizeStripeEvent`. Tests in `stripe.test.ts` with an injected fake HTTP client and `vi.stubEnv("STRIPE_SECRET_KEY", ...)` (if `env` is parsed once at import, use `vi.resetModules()` and a dynamic import, or `vi.mock` of `~/shared/config/env`): unset key gives `not_configured` and no request; a happy checkout returns `{ checkoutUrl, sessionId }`; a happy portal returns `{ portalUrl }`; a webhook event with `client_reference_id` carries it and one without carries `null`. Update existing expected event objects for the new field only.
- [x] 1.6 Run: `bun run test:unit src/server/payments`, `bun run test --project=db src/app/api/webhooks`, `make typecheck`, `make lint`, `make knip`, `make anti-slop`, `make policy`.

#### Final gate

- [x] 2.1 `make check` green; push to `main`; CI and Template self-test green.

## From payments-stripe-sdk

**Goal:** Build the Stripe provider in `src/server/payments/providers/` on the official `stripe` package: checkout, billing portal and webhook verification, with the `PaymentProvider` interface, error codes and webhook route behaviour of the requirements.

**Architecture:** `stripe-client.ts` builds a lazily created, pinned Stripe client and maps library errors to `PaymentProviderError`. `stripe-params.ts` validates `CheckoutParams` and returns the library's param types. `stripe.ts` calls the library for checkout, portal and webhook verification. Tests inject the library's fetch-based HTTP client over a fake `fetch`; nothing reaches the network.

**Tech Stack:** TypeScript strict, Bun, `stripe` (latest, caret range), Vitest.

**Spec:** `.kiro/specs/payments/requirements.md` and `design.md`. Read both first.

### Global Constraints

- Only one new dependency: `stripe`, added with `bun add stripe` (latest release, caret range); its rationale goes in the pull request description and ADR 0003.
- No change to `types.ts`, `errors.ts`, `webhook.ts`, `index.ts`, `env.js` or any route file.
- Secrets read only via `{ env }` from `~/shared/config/env`; never logged or put in an error message.
- `make knip` clean without ignores (cover new exports in tests); `make anti-slop`, `make lint`, `make typecheck`, `make dupes`, `make policy` green.
- Comments and docs describe the code only; they never mention tools, assistants or how the change was produced.
- Test commands: `bun run test:unit src/server/payments`; `bun run test --project=db src/app/api/webhooks`.

#### Task 1: Library-backed provider (requirements 1 to 4, 5.1, 6)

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

#### Task 2: Docs (requirement 5.1)

**Files:**

- Modify: `OPERATIONS.md`

- [x] 2.1 `OPERATIONS.md`: say the Stripe provider uses the official `stripe` package with its default API version (`Stripe.API_VERSION`, `2026-11-18.endive` at the time of writing); tell the reader to create the Stripe webhook endpoint with that same API version and to check it again when a dependency update moves the package to a new major version.
- [x] 2.2 Run: `make lint`, `make policy`.

#### Final gate

- [x] 3.1 `make check` green; push to `main`; CI and Template self-test green.
