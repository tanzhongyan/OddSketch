# Implementation Plan

- [x] 1. Port types, transition table and `applyPortEvent` (R1.1-1.3, R3.6, R3.8, R4.1-4.6)
  - `src/server/payments/port/types.ts`, `apply.ts`, `apply.test.ts`, `fakes.ts`
- [x] 2. Daily reconcile job and route handler (R5.1-5.3, R5.5)
  - `reconcile.ts`, `reconcile-handler.ts`, `src/app/api/cron/payments-reconcile/route.ts` and tests
- [x] 3. Adyen adapter against fakes (R1.2, R1.8 partly, R3.1, R3.2, R3.5)
  - `adyen.ts`, `adyen.test.ts`
- [ ] 4. Order audit table and Postgres store with the audit row in the transaction (R4.7)
  - Needs a table from Server-A; `db-store.ts` logs a JSON line meanwhile
- [x] 5. Add `@adyen/api-library` and swap the HMAC check (R1.7)
- [x] 6. `ADYEN_*` and `PAYMENT_PROVIDER` in `env.js`, `.env.example`, `DEVELOPMENT.md`; register the provider (R1.4, R1.5, R1.8, R7.1)
- [ ] 7. Entitlement hook registered by sponsor-and-cosmetics (R4)
- [x] 8. Webhook route for the port: verify, record `webhook_events`, apply every event, answer `webhookAck` (R3.3-3.5)
- [x] 9. Checkout creation with the idempotency key and rate limit (R2)
- [x] 10. Move the Stripe adapter onto the port and run the contract tests against both (R1.6)
- [x] 11. Receipt email on `checkout.completed` for Adyen (R6.2)
- [ ] 12. Add the `30 18 * * *` cron entry to `vercel.json` (owned by Requests)
