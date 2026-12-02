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
