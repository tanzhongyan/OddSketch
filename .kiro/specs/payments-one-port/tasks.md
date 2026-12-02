# Plan: payments-one-port

Repo /Users/weishen/NonSchool/Github/OddSketch, local main. Copy requirements.md, design.md and tasks.md into `.kiro/specs/payments-one-port/`. Test first: write each test, run it red, then write the code. Tick payments-provider-port tasks 5, 6, 8, 9, 10 and 11 when their parts land.

Files you may change: `src/server/payments/**`, `src/app/api/webhooks/**`, `src/app/api/cron/payments-reconcile/route.ts`, `src/features/cosmetics/server/{sponsor.ts,entitlement.ts,index.ts}` and their tests, `src/features/admin/server/owner.ts` and its tests, `src/server/auth/supabase-admin.ts` (email field only), `src/server/db/schema.ts` (`webhook_events.order_id` only), the new drizzle migration and `drizzle/meta/*`, `package.json` and `bun.lock` (`@adyen/api-library` only), `docs/decisions/0004-adyen-api-library.md`, `DEVELOPMENT.md` and `.env.example` (Adyen webhook URL only), and the `.kiro/specs/payments-one-port/*` and `payments-provider-port/tasks.md` checkboxes. Nothing else. Never edit "(FE, Opus 5.5)" text.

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
- [x] 12. Docs: ADR 0004 dependency note (`docs/decisions/0004-adyen-api-library.md`); `DEVELOPMENT.md` and `.env.example` Adyen webhook URL.
- [x] 13. Verify in order: unit tests for touched code, then `make check` under the shared lock (`mkdir /Users/weishen/.kiro/crew/workspace/scratch/make-check.lock`, wait 60 s if it exists, `rmdir` after) on a fresh migrated `OddSketch_pay`. No per-task e2e; the final batch e2e covers the shop flow. Commit in a few batches with explicit paths.
  - Done 2026-12-03: `make check` exits 0 on main with this work in place.

After the build: a separate full code review (this touches working Stripe code).
