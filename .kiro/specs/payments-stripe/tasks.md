# Implementation Plan: Stripe Payments Plumbing

**Goal:** Make `stripeProvider.createCheckout` and `createBillingPortal` call Stripe's REST API, add `STRIPE_SECRET_KEY`, and carry `clientReferenceId` on webhook events. No route, table or dependency is added.

**Architecture:** A small `fetch`-based client in `src/server/payments/providers/stripe-api.ts` builds Stripe's form-encoded bodies and maps failures to a typed `PaymentProviderError`. The provider reads the key from `env` and calls the client. Tests inject a fake `fetch`; nothing reaches the network.

**Tech Stack:** TypeScript strict, zod 4 (`@t3-oss/env-nextjs`), Vitest.

**Spec:** `.kiro/specs/payments-stripe/requirements.md` and `design.md`. Read both first.

## Global Constraints

- No `stripe` package or any new dependency. No tRPC or API route. No schema change.
- The secret key is read only via `{ env }` from `~/shared/config/env`, never logged, never in an error message.
- Money is integer minor units. Currency is sent lowercased to Stripe.
- `make knip` clean without ignores (cover new exports in tests); `make anti-slop`, `make lint`, `make typecheck` green.
- Test commands: `bun run test:unit src/server/payments`.
- Comments and docs describe the code only; they never mention tools, assistants or how the change was produced.

### Task 1: Stripe checkout and billing portal (requirements 1 to 6)

**Files:**

- Create: `src/server/payments/errors.ts`, `src/server/payments/errors.test.ts`, `src/server/payments/providers/stripe-api.ts`, `src/server/payments/providers/stripe-api.test.ts`
- Modify: `src/server/payments/types.ts`, `src/server/payments/providers/stripe.ts`, `src/server/payments/providers/stripe.test.ts`, `src/shared/config/env.js`, `.env.example`, `README.md` (env table), `RUNBOOK.md` (secret rotation list), `docs/recipes/payments.md`
- Modify only if an existing expected object needs the new `clientReferenceId` field: `src/server/payments/webhook.test.ts`, `src/app/api/webhooks/stripe/route.db.test.ts`

- [x] 1.1 `errors.ts` per design "Error type"; small test that `code`, `details` and `name` are set and that it is an `Error`.
- [x] 1.2 `types.ts`: add `mode?`, `productName?`, `idempotencyKey?` to `CheckoutParams`; add `clientReferenceId: string | null` to `NormalizedPaymentEvent`.
- [x] 1.3 Tests first, then `stripe-api.ts` per design: `encodeForm`, `buildCheckoutForm`, `buildPortalForm`, `stripePost`, constants. Tests assert the exact form entries for the inline-amount path, the price path, subscription mode, `cus_` customer vs `client_reference_id`, metadata; every `invalid_params` case of requirement 2.3 and 3.2; `stripePost` sends URL `https://api.stripe.com/v1/...`, method POST, the Authorization, Content-Type, Stripe-Version and optional Idempotency-Key headers; a 400 with `{ error: { type, message } }` maps to `provider_error` with status and type; a 500 with a non-JSON body maps to `provider_error`; an abort maps to `timeout` (use a fake fetch that rejects with a `DOMException` named `TimeoutError`, and one named `AbortError`); the error message never contains the key.
- [x] 1.4 `env.js`: `STRIPE_SECRET_KEY: z.string().regex(/^(sk|rk)_/).optional()` in `server`, plus the `runtimeEnv` line, with a one-line doc comment like its neighbours. Document it in `.env.example` (commented placeholder `sk_test_...`), the README env table, the RUNBOOK rotation list and `docs/recipes/payments.md` (step 2 and the removal section). Do not read or write any `.env` file other than `.env.example`.
- [x] 1.5 `stripe.ts`: replace both placeholder throws per design. `not_configured` when `env.STRIPE_SECRET_KEY` is unset, checked before any fetch. Check that a 2xx reply has non-empty string `id` and `url` (checkout) or `url` (portal), else `provider_error`. Add `clientReferenceId` to `normalizeStripeEvent`. Tests in `stripe.test.ts` with `vi.stubGlobal("fetch", ...)` and `vi.stubEnv("STRIPE_SECRET_KEY", ...)` (if `env` is parsed once at import, use `vi.resetModules()` and a dynamic import, or `vi.mock` of `~/shared/config/env`): unset key gives `not_configured` and no fetch call; a happy checkout returns `{ checkoutUrl, sessionId }`; a happy portal returns `{ portalUrl }`; a webhook event with `client_reference_id` carries it and one without carries `null`. Update existing expected event objects for the new field only.
- [x] 1.6 Run: `bun run test:unit src/server/payments`, `bun run test --project=db src/app/api/webhooks`, `make typecheck`, `make lint`, `make knip`, `make anti-slop`, `make policy`.

### Final gate

- [x] 2.1 `make check` green; push to `main`; CI and Template self-test green.
