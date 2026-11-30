# Implementation Plan: Stripe Payments Plumbing

**Goal:** Make `stripeProvider.createCheckout` and `createBillingPortal` call Stripe through the client of the [payments-stripe-sdk](../payments-stripe-sdk/tasks.md) plan, add `STRIPE_SECRET_KEY`, and carry `clientReferenceId` on webhook events. No route or table is added.

**Architecture:** `stripe-params.ts` validates `CheckoutParams` and maps them to the library's types. The client maps failures to a typed `PaymentProviderError`. The provider reads the key from `env` and calls the client. Tests inject a fake HTTP client; nothing reaches the network.

**Tech Stack:** TypeScript strict, zod 4 (`@t3-oss/env-nextjs`), Vitest.

**Spec:** `.kiro/specs/payments-stripe/requirements.md` and `design.md`. Read both first.

## Global Constraints

- No tRPC or API route. No schema change. The `stripe` dependency belongs to the payments-stripe-sdk plan.
- The secret key is read only via `{ env }` from `~/shared/config/env`, never logged, never in an error message.
- Money is integer minor units. Currency is sent lowercased to Stripe.
- `make knip` clean without ignores (cover new exports in tests); `make anti-slop`, `make lint`, `make typecheck` green.
- Test commands: `bun run test:unit src/server/payments`.
- Comments and docs describe the code only; they never mention tools, assistants or how the change was produced.

### Task 1: Stripe checkout and billing portal (requirements 1 to 6)

**Files:**

- Create: `src/server/payments/errors.ts`, `src/server/payments/errors.test.ts`, `src/server/payments/providers/stripe-params.ts`, `src/server/payments/providers/stripe-params.test.ts`
- Modify: `src/server/payments/types.ts`, `src/server/payments/providers/stripe.ts`, `src/server/payments/providers/stripe.test.ts`, `src/shared/config/env.js`, `.env.example`, `README.md` (env table), `RUNBOOK.md` (secret rotation list), `docs/recipes/payments.md`
- Modify only if an existing expected object needs the new `clientReferenceId` field: `src/server/payments/webhook.test.ts`, `src/app/api/webhooks/stripe/route.db.test.ts`

- [x] 1.1 `errors.ts` per design "Error type"; small test that `code`, `details` and `name` are set and that it is an `Error`.
- [x] 1.2 `types.ts`: add `mode?`, `productName?`, `idempotencyKey?` to `CheckoutParams`; add `clientReferenceId: string | null` to `NormalizedPaymentEvent`.
- [x] 1.3 Tests first, then `stripe-params.ts` per design ("Checkout and portal rules"). Tests assert the exact params for the inline-amount path, the price path, subscription mode, `cus_` customer vs `client_reference_id`, metadata, and every `invalid_params` case of requirements 2.3 and 3.2.
- [x] 1.4 `env.js`: `STRIPE_SECRET_KEY: z.string().regex(/^(sk|rk)_/).optional()` in `server`, plus the `runtimeEnv` line, with a one-line doc comment like its neighbours. Document it in `.env.example` (commented placeholder `sk_test_...`), the README env table, the RUNBOOK rotation list and `docs/recipes/payments.md` (step 2 and the removal section). Do not read or write any `.env` file other than `.env.example`.
- [x] 1.5 `stripe.ts`: `createCheckout` and `createBillingPortal` call the client. `not_configured` when `env.STRIPE_SECRET_KEY` is unset, checked before any request. Check that a 2xx reply has non-empty string `id` and `url` (checkout) or `url` (portal), else `provider_error`. Add `clientReferenceId` to `normalizeStripeEvent`. Tests in `stripe.test.ts` with an injected fake HTTP client and `vi.stubEnv("STRIPE_SECRET_KEY", ...)` (if `env` is parsed once at import, use `vi.resetModules()` and a dynamic import, or `vi.mock` of `~/shared/config/env`): unset key gives `not_configured` and no request; a happy checkout returns `{ checkoutUrl, sessionId }`; a happy portal returns `{ portalUrl }`; a webhook event with `client_reference_id` carries it and one without carries `null`. Update existing expected event objects for the new field only.
- [x] 1.6 Run: `bun run test:unit src/server/payments`, `bun run test --project=db src/app/api/webhooks`, `make typecheck`, `make lint`, `make knip`, `make anti-slop`, `make policy`.

### Final gate

- [x] 2.1 `make check` green; push to `main`; CI and Template self-test green.
