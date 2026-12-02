# Requirements Document

## Introduction

This spec makes payments provider-neutral. The `PaymentProvider` port in `src/server/payments/` ships with two adapters, Stripe and Adyen, and the environment chooses one. The port covers checkout, webhook verification, order state, refunds, disputes, failed payments, reconciliation and entitlement hooks. The provider issues receipts and invoices and calculates tax where it can. There is no manual invoice, refund ledger or fulfilment step on the OddSketch side.

OddSketch sells only sponsor tiers and supporter cosmetics (see [sponsor-and-cosmetics](../sponsor-and-cosmetics/requirements.md)). Players never buy points.

The Stripe adapter is specified in [payments-stripe](../payments-stripe/requirements.md) and [payments-stripe-sdk](../payments-stripe-sdk/requirements.md). This spec holds the provider-neutral rules and the Adyen adapter.

## Glossary

- **Payment_Port**: The `PaymentProvider` interface in `src/server/payments/types.ts`. Until the Stripe adapter moves (task 10), the order-based port and the Adyen adapter live in `src/server/payments/port/` (`OrderPaymentProvider`, `port/adyen.ts`); see design.md.
- **Stripe_Adapter**: The adapter in `src/server/payments/providers/stripe.ts`.
- **Adyen_Adapter**: The adapter in `src/server/payments/providers/adyen.ts`.
- **Product**: A server-side catalogue entry with a key, an amount in integer minor units and a currency.
- **Order**: A database row for one checkout: provider, provider reference, user id, product key, amount, currency and status.
- **Order_Status**: One of `pending`, `paid`, `failed`, `expired`, `refunded`, `partially_refunded`, `disputed`.
- **Entitlement_Hook**: A function the sponsor-and-cosmetics spec registers to grant or revoke what an Order bought.
- **Linked_Player**: A player with a linked Google or Discord account.

## Requirements

### Requirement 1: Port and provider selection

**User Story:** As a developer, I want payments behind one interface, so that a provider can be replaced without touching product code.

#### Acceptance Criteria

1. THE Payment_Port SHALL expose `createCheckout`, `getOrderStatus`, `verifyWebhook`, `isConfigured` and a normalised event type, with no provider types in its signatures.
2. THE `verifyWebhook` method SHALL return a list of normalised events, because Adyen sends several notification items in one request.
3. THE normalised event type SHALL cover `checkout.completed`, `checkout.expired`, `payment.failed`, `payment.refunded` (full or partial, with the refunded amount), `payment.disputed`, `dispute.closed` (won or lost) and `unhandled`.
4. THE app SHALL select the provider with `PAYMENT_PROVIDER` set to `stripe` or `adyen`.
5. IF `PAYMENT_PROVIDER` names an adapter with missing secrets, THEN THE app SHALL fail at boot in production and preview, and answer 503 on its webhook route elsewhere.
6. THE contract tests of the Payment_Port SHALL run the same cases against both adapters.
7. THE Adyen_Adapter SHALL use the official `@adyen/api-library` for requests and HMAC checks, and the pull request description and ADR 0003 SHALL carry its dependency rationale.
8. THE Adyen_Adapter SHALL read `ADYEN_API_KEY`, `ADYEN_MERCHANT_ACCOUNT`, `ADYEN_HMAC_KEY`, `ADYEN_ENVIRONMENT` and, for live, `ADYEN_LIVE_URL_PREFIX` through `{ env }` and document them in `DEVELOPMENT.md` and `.env.example`.

### Requirement 2: Products, orders and checkout

**User Story:** As a Linked_Player, I want to pay on a hosted page and return to the game, so that my card details never touch OddSketch.

#### Acceptance Criteria

1. THE server SHALL hold the Product catalogue and SHALL accept only a product key from the client, never an amount or currency.
2. THE server SHALL store every amount as integer minor units with an ISO 4217 currency code.
3. WHEN a Linked_Player starts a checkout, THE server SHALL create an Order with status `pending`, then call the provider's hosted checkout (Stripe Checkout, or an Adyen payment link) and return the checkout URL.
4. IF the caller is a Guest, THEN THE server SHALL refuse with a link-account error and create no Order.
5. THE server SHALL derive the idempotency key from user id, product key and a 10-minute bucket, so a double click returns the same checkout.
6. THE server SHALL rate-limit checkout creation to 5 per hour per user.
7. THE server SHALL store only provider references on an Order and never card data.

### Requirement 3: Webhooks and idempotency

**User Story:** As the owner, I want webhooks that are verified and recorded once, so that a replayed or forged event changes nothing.

#### Acceptance Criteria

1. WHEN a webhook arrives, THE app SHALL verify the provider signature on the raw body before reading any field: the `stripe-signature` header for Stripe and the per-item HMAC for Adyen.
2. IF the signature is missing or wrong, THEN THE app SHALL answer 400 and record nothing.
3. THE app SHALL record each event once per `(provider, eventId)` in `webhook_events`.
4. WHEN the same event arrives again, THE app SHALL answer success and change nothing.
5. THE app SHALL answer Adyen with the acknowledgement body the provider requires, only after every item is recorded.
6. THE webhook handler SHALL apply an Order_Status change only when the Order's current status and the new status form a transition in the Order_Status transition table below.
7. THE Stripe replay tolerance of 300 seconds SHALL stay.
8. IF an event would cause a transition that is not in the Order_Status transition table, THEN THE webhook handler SHALL ignore the event as stale, answer success, change no status and call no Entitlement_Hook.
9. THE app SHALL revoke the entitlement when an Order enters `disputed` or `refunded`, and SHALL restore it when a dispute closes as won (`disputed` to `paid`).

Order_Status transition table:

| From                 | To                                              |
| -------------------- | ----------------------------------------------- |
| `pending`            | `paid`, `failed`, `expired`                     |
| `paid`               | `refunded`, `partially_refunded`, `disputed`    |
| `partially_refunded` | `refunded`, `disputed`                          |
| `disputed`           | `paid` (dispute won), `refunded` (dispute lost) |
| `failed`             | none                                            |
| `expired`            | none                                            |
| `refunded`           | none                                            |

### Requirement 4: Order lifecycle, entitlements and revocation

**User Story:** As a payer, I want my purchase to arrive when I pay and leave when I am refunded, so that the shop stays honest.

#### Acceptance Criteria

1. WHEN a `checkout.completed` event arrives for a `pending` Order, THE app SHALL set the Order `paid` and call the Entitlement_Hook to grant, in one database transaction.
2. WHEN a `payment.failed` or `checkout.expired` event arrives, THE app SHALL set the Order `failed` or `expired` and grant nothing.
3. WHEN a full `payment.refunded` event arrives, THE app SHALL set the Order `refunded` and call the Entitlement_Hook to revoke.
4. WHEN a partial refund arrives, THE app SHALL set `partially_refunded` and keep the entitlement.
5. WHEN `payment.disputed` arrives, THE app SHALL set `disputed` and call the Entitlement_Hook to suspend the entitlement until the dispute closes.
6. WHEN a dispute closes as won, THE app SHALL restore the entitlement; WHEN it closes as lost, THE app SHALL set `refunded` and revoke.
7. THE app SHALL write an audit row for every Order status change, with the event id, old status, new status and time.
8. THE app SHALL hold no refund button; refunds are issued in the provider dashboard and reach OddSketch only as webhooks.

### Requirement 5: Reconciliation

**User Story:** As the owner, I want stuck or mismatched orders found automatically, so that nobody pays and gets nothing.

#### Acceptance Criteria

1. THE `src/server/cron.ts` job `payments.reconcile` SHALL run daily (Vercel Hobby allows only daily crons) and call `getOrderStatus` for every Order `pending` for more than 1 hour.
2. WHEN the provider reports a final status, THE job SHALL apply it through the same code path as a webhook.
3. WHEN an Order stays `pending` for more than 48 hours, THE job SHALL set it `expired`.
4. IF the provider status and the Order status disagree after the job, THEN THE job SHALL log a JSON line at error level and expose the Order in the admin payments view (see [admin-console](../admin-console/requirements.md)).
5. THE job SHALL be idempotent: a second run on the same data SHALL change nothing.

### Requirement 6: Receipts, invoices and tax

**User Story:** As a payer, I want a receipt, and as the owner I want no paperwork, so that tax and invoices are the provider's job.

#### Acceptance Criteria

1. THE Stripe_Adapter SHALL turn on Stripe-issued receipts and invoice creation for checkout and SHALL turn on Stripe Tax when the account has it enabled.
2. THE Adyen_Adapter SHALL send an automated receipt email through `src/server/email.ts` on `checkout.completed`, because Adyen sends no customer receipt.
3. THE Product prices SHALL be tax-inclusive, and tax calculation and remittance SHALL stay with the provider and the owner's business account.
4. THE app SHALL create no invoice, credit note or receipt by hand.

### Requirement 7: Other payment aspects

**User Story:** As the owner, I want a checklist of things that usually go wrong with payments, so that none is missed.

#### Acceptance Criteria

1. THE app SHALL reject a production start that holds a test-mode key (`sk_test_` or `ADYEN_ENVIRONMENT=test`), and a preview start that holds a live key.
2. THE app SHALL cover each item in the table below in the design or tests.
3. WHEN a webhook handler throws, THE app SHALL answer 500 so that the provider retries, and SHALL log the event id without the payload.

| Aspect                         | Handling                                                                                 |
| ------------------------------ | ---------------------------------------------------------------------------------------- |
| Strong customer authentication | Hosted pages handle it                                                                   |
| Card data scope                | Hosted checkout keeps OddSketch out of card data scope                                   |
| Currency                       | One display currency per Product; chosen by owner (open question 2)                      |
| Minimum charge                 | Product prices stay above each provider's minimum                                        |
| Abandoned checkout             | `checkout.expired` and the reconcile job close it                                        |
| Duplicate payment              | Idempotency key and one open Order per user and product                                  |
| Out-of-order events            | Forward-only status rule (Requirement 3.6)                                               |
| Secret rotation                | Listed in `RUNBOOK.md`; webhook secrets rotate with an overlap window                    |
| Fraud screening                | Provider's own tools (Stripe Radar, Adyen Risk)                                          |
| Age                            | Players are 16 and over; terms of sale state it                                          |
| Chargeback fees                | Owner bears them; the shop hides high-risk tiers if disputes spike                       |
| Accounting                     | Provider reports and invoices are the record; OddSketch keeps Orders and audit rows only |
| Data retention                 | Orders kept 7 years if the owner's tax rules require it (open question 3)                |

## Open questions

1. Which provider is the production default? Recommended default: Stripe, with Adyen shipped and tested behind `PAYMENT_PROVIDER`.
2. Which currency do Products use? Recommended default: SGD, as the team is in Singapore.
3. How long are Orders kept? Recommended default: 7 years, as payment records.
4. Does the Adyen account exist and who holds it? Recommended default: Adyen is built against its test environment first.
