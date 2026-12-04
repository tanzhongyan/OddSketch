# Requirements Document

## Introduction

This spec makes payments provider-neutral. The `PaymentProvider` port in `src/server/payments/` ships with two adapters, Stripe and Adyen, and the environment chooses one. The port covers checkout, webhook verification, order state, refunds, disputes, failed payments, reconciliation and entitlement hooks. The provider issues receipts and invoices and calculates tax where it can. There is no manual invoice, refund ledger or fulfilment step on the OddSketch side.

OddSketch sells only sponsor tiers and supporter cosmetics (see [sponsor-and-cosmetics](../sponsor/requirements.md)). Players never buy points.

The Stripe adapter is specified in [payments-stripe](../payments/requirements.md) and [payments-stripe-sdk](../payments/requirements.md). This spec holds the provider-neutral rules and the Adyen adapter.

## Glossary

- **Payment_Port**: The `PaymentProvider` interface in `src/server/payments/types.ts`. Until the Stripe adapter moves (task 10), the order-based port and the Adyen adapter live in `src/server/payments/port/` (`OrderPaymentProvider`, `port/adyen.ts`); see design.md.
- **Stripe_Adapter**: The adapter in `src/server/payments/providers/stripe.ts`.
- **Adyen_Adapter**: The adapter in `src/server/payments/providers/adyen.ts`.
- **Product**: A server-side catalogue entry with a key, an amount in integer minor units and a currency.
- **Order**: A database row for one checkout: provider, provider reference, user id, product key, amount, currency and status.
- **Order_Status**: One of `pending`, `paid`, `failed`, `expired`, `refunded`, `partially_refunded`, `disputed`.
- **Entitlement_Hook**: A function the sponsor-and-cosmetics spec registers to grant or revoke what an Order bought.
- **Linked_Player**: A player with a linked Google account.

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
4. IF the provider status and the Order status disagree after the job, THEN THE job SHALL log a JSON line at error level and expose the Order in the admin payments view (see [admin-console](../admin/requirements.md)).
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

## From payments-one-port

### Introduction

Today there are two payment code paths. Stripe runs on the old `PaymentProvider` (`src/server/payments/types.ts`, `webhook.ts`, `providers/stripe.ts`, `sponsorPaymentHook`). Adyen exists only as `port/adyen.ts` on the order port (`port/types.ts`). Adyen has no checkout path, no webhook route, no official library and no receipt. This spec moves Stripe onto the order port and finishes Adyen on it, so both providers share one checkout, one webhook path, one entitlement hook and one admin view. It finishes payments-provider-port tasks 5, 6, 8, 9, 10 and 11. There is no Adyen account yet: Adyen is built and tested on fakes, and stays off until keys are set.

### Glossary

- **Port**: `OrderPaymentProvider` in `src/server/payments/port/types.ts`.
- **Order**: a row in `orders`. **Audit**: a row in `order_status_audit`.
- **Webhook_Handler**: the one handler both webhook routes call.
- **Active_Provider**: the provider `PAYMENT_PROVIDER` names (`stripe` default, or `adyen`).

### Requirement 1: one provider interface

1. THE Stripe adapter and the Adyen adapter SHALL both implement the Port, in `src/server/payments/providers/stripe.ts` and `src/server/payments/providers/adyen.ts`.
2. THE old `PaymentProvider` interface, `src/server/payments/webhook.ts`, `src/server/payments/index.ts` and `sponsorPaymentHook` SHALL be removed once nothing uses them.
3. THE registry SHALL hold every configured provider by name. New checkouts use the Active_Provider. Webhooks and reconciliation use the provider the Order names, so in-flight orders settle after a switch.
4. THE Stripe signature check SHALL stay as it is: official `stripe` SDK `constructEvent`, 300 s tolerance, future-timestamp refusal.
5. THE Adyen adapter SHALL use the official `@adyen/api-library` for payment links and for the HMAC check (payments-provider-port R1.7).

### Requirement 2: checkout

1. WHEN a Linked_Player starts a sponsor checkout, THE server SHALL insert the Order as `pending` first, then call the Active_Provider with the order id as idempotency key, then store the returned `providerRef`.
2. THE return URL SHALL carry the order id (`/sponsor?checkout=done&session_id=<orderId>`) for both providers. THE checkout status lookup SHALL find the Order by order id or by `providerRef`, scoped to the caller. The frontend does not change.
3. THE checkout SHALL pass metadata `{orderId, playerId, tier, productKey}` to the provider.
4. WHEN the Active_Provider is not configured, THE sponsor page SHALL show checkout closed, as today.

### Requirement 3: webhooks

1. `/api/webhooks/payments/[provider]` and `/api/webhooks/stripe` SHALL both call the Webhook_Handler.
2. THE Webhook_Handler SHALL verify the signature on the raw body before reading any field. It answers 404 for an unknown provider, 503 when that provider is not configured, and 400 on a bad signature.
3. FOR each event, THE Webhook_Handler SHALL record a `webhook_events` row (provider, event id, raw type, payload, order id when known), apply it through `applyPortEvent`, and mark the row `processed`.
4. A redelivered event whose row is `processed` SHALL change nothing. A row still `received` (an earlier attempt failed) SHALL be applied again. The audit's per-event uniqueness keeps that to one change.
5. WHEN applying fails, THE Webhook_Handler SHALL answer 500 so the provider retries.
6. ON success, THE Webhook_Handler SHALL answer with the provider's `webhookAck` (`[accepted]` for Adyen, `{"received":true}` JSON for Stripe), after every item is recorded and applied.
7. THE analytics events sent after commit SHALL stay as they are today: checkout completed, refunded, dispute opened.

### Requirement 4: Stripe events on the Port

1. `checkout.session.completed` and `checkout.session.async_payment_succeeded` with `payment_status=paid` SHALL map to `checkout.completed`, with amount and currency.
2. `checkout.session.expired` SHALL map to `checkout.expired`, and `checkout.session.async_payment_failed` to `payment.failed`.
3. `charge.refunded` SHALL map to `payment.refunded` carrying the cumulative `amount_refunded`.
4. `charge.dispute.created` SHALL map to `payment.disputed`. `charge.dispute.closed` with `won` or `warning_closed` SHALL map to `dispute.closed` won, and with `lost` to lost.
5. WHEN an event carries no order id in its metadata (disputes), THE Stripe adapter SHALL resolve it from the payment intent's metadata.
6. `payment_intent.payment_failed` SHALL be ignored. A declined card inside an open Checkout can still be paid; the session ends as paid or expired. This is a behaviour change from today.

### Requirement 5: refunds count once

1. A refund event SHALL carry either this refund's amount (Adyen) or the cumulative total (Stripe). THE apply step SHALL add only the difference above the Order's `refunded_minor`, and a total at or below it changes nothing.

### Requirement 6: entitlement

1. THE grant, revoke, suspend and restore of sponsor items and bonus points SHALL run only through `sponsorEntitlementHook`, in the same transaction as the Order change.

### Requirement 7: admin payments

1. `admin.payments.issues` and `admin.payments.reconcile` SHALL read `orders`, `order_status_audit` and `webhook_events.order_id` instead of Stripe payload fields. Their contract output stays the same.
2. Reconcile SHALL read the provider's status through the Port's `getOrderStatus(providerRef)`.

### Requirement 8: Adyen receipt

1. WHEN an Adyen `checkout.completed` moves an Order to `paid` (not on a repeat), THE server SHALL email a receipt after commit, through `src/server/email.ts`, to the buyer's Supabase account email. It lists the item, amount, currency, order id and date.
2. WHEN the account has no email, or sending fails, THE server SHALL log it and the payment SHALL still count.

### Requirement 9: configuration

1. `@adyen/api-library` (^32.3.0) SHALL be added. Its rationale (official, MIT, typed, maintained by Adyen) goes in ADR 0004 (`ARCHITECTURE.md`) and the commit message.
2. `ADYEN_*` and `PAYMENT_PROVIDER` stay as already documented in `src/shared/config/env.js`, `.env.example` and `DEVELOPMENT.md`; update only what changes (webhook URL `/api/webhooks/payments/adyen`).
3. With no Adyen keys, nothing about Adyen runs and every test passes.

## From payments-stripe

### Intent

The payments layer verifies Stripe webhooks and records each event once (`src/server/payments/webhook.ts`). The two outbound calls, `createCheckout` and `createBillingPortal`, call Stripe through the official client described in [payments-stripe-sdk](../payments/requirements.md). This spec defines what those calls accept and return, so a later product feature (a sponsor tier, S32) only has to choose a price and react to the webhook.

This is generic plumbing. OddSketch sells nothing yet, so no route, table or screen is added.

### Goals

- `stripeProvider.createCheckout` returns a real Stripe Checkout URL for a one-time payment or a subscription.
- `stripeProvider.createBillingPortal` returns a real customer portal URL.
- Webhook events carry the reference that ties a payment back to a player.
- Everything is tested without network access; no test calls Stripe.

### Non-goals

- No tRPC route or API route that starts a checkout. A public route would let a client choose a price; it waits for a product decision.
- No products catalogue, customer table, subscription status column or migration.
- No domain effects in `onEvent` (no credits, no points).
- No new payment provider and no frontend.

### Constraints

- Money stays in integer minor units (`amountMinor`), as `AGENTS.md` requires.
- The secret key is read only through `{ env }` from `~/shared/config/env`, never logged and never returned in an error message.
- Layer rules (`make anti-slop`), `make knip` and `make policy` hold; dependency rationale goes in the pull request description and ADR 0003.

### Requirements

#### 1. Configuration

1.1 THE SYSTEM SHALL accept an optional server environment variable `STRIPE_SECRET_KEY`, validated to start with `sk_` or `rk_` (restricted keys).
1.2 `STRIPE_SECRET_KEY` SHALL be documented in `.env.example`, the `README.md` environment table, the secret rotation list in `RUNBOOK.md` and `OPERATIONS.md`.
1.3 WHILE `STRIPE_SECRET_KEY` is unset, `createCheckout` and `createBillingPortal` SHALL fail with a typed `not_configured` error and make no network request.
1.4 `isConfigured()` SHALL keep its current meaning (webhook secret set), because the webhook route uses it to answer 503.

#### 2. Checkout

2.1 WHEN `createCheckout` is called with `amountMinor`, THE SYSTEM SHALL create a Checkout Session in `payment` mode with one line item priced inline from `amountMinor`, `currency` and a product name.
2.2 WHEN it is called with `priceId`, THE SYSTEM SHALL use that Stripe price, in `payment` mode by default or `subscription` mode when asked.
2.3 Exactly one of `amountMinor` and `priceId` SHALL be given; `subscription` mode SHALL require `priceId`; `amountMinor` SHALL be a positive safe integer; `currency` SHALL be three letters. Otherwise THE SYSTEM SHALL fail with `invalid_params` before any request.
2.4 WHEN `customerId` is a Stripe customer id (`cus_...`), THE SYSTEM SHALL attach the session to that customer; otherwise THE SYSTEM SHALL send it as the session's client reference, so the webhook can name the player.
2.5 `metadata` SHALL be forwarded to the session as Stripe metadata.
2.6 WHEN the caller passes an idempotency key, THE SYSTEM SHALL send it as Stripe's `Idempotency-Key` header.
2.7 THE SYSTEM SHALL return `{ checkoutUrl, sessionId }` from Stripe's reply.

#### 3. Billing portal

3.1 WHEN `createBillingPortal` is called with a `cus_...` id, THE SYSTEM SHALL create a portal session and return `{ portalUrl }`.
3.2 IF `customerId` is not a `cus_...` id, THEN THE SYSTEM SHALL fail with `invalid_params` before any request.

#### 4. Errors and timeouts

4.1 Every failure SHALL be a `PaymentProviderError` with a `code` of `not_configured`, `invalid_params`, `provider_error` or `timeout`.
4.2 WHEN Stripe answers with a non-2xx status, THE SYSTEM SHALL fail with `provider_error`, carrying Stripe's error type and message and the HTTP status, never the secret key.
4.3 WHEN Stripe does not answer within the client's timeout, or the connection fails after the client's retries, THE SYSTEM SHALL fail with `timeout`.
4.4 WHEN a 2xx reply lacks the expected `id` or `url`, THE SYSTEM SHALL fail with `provider_error`.

#### 5. Webhook reference

5.1 THE normalized webhook event SHALL carry `clientReferenceId` (string or null) read from the Stripe object, so a future `onEvent` can find the player who paid.
5.2 Existing webhook behaviour (signature check, replay window, idempotency, event mapping) SHALL be unchanged and its tests SHALL pass unedited, apart from the added field in expected objects.

#### 6. Testing

6.1 Unit tests SHALL cover each requirement above through the client's injected fake HTTP client, asserting the exact path, method, idempotency key and form fields sent.
6.2 No test SHALL reach the network or need a real key.

### Open questions

- Q1. Which route starts a sponsor checkout (S32)? Default: none here; the sponsor-and-cosmetics spec adds it.

## From payments-stripe-sdk

### Intent

`src/server/payments/providers/` talks to Stripe through Stripe's official Node library (`stripe` on npm). It provides typed request and response shapes, automatic retries with idempotency keys, typed errors and webhook signature verification, so the repository holds no hand-written HTTP or signature code.

OddSketch sells only sponsor tiers (S32), so the scope stays generic plumbing, as in [payments-stripe](../payments/requirements.md).

### Goals

- `createCheckout`, `createBillingPortal` and `verifyWebhook` use the `stripe` package.
- Network failures are retried by the library, reusing one idempotency key across retries.
- The `PaymentProvider` interface, `PaymentProviderError` codes and the webhook route behave as the interface documents for every caller.
- No test reaches the network.

### Non-goals

- No checkout route, products catalogue, customer table, subscription status, fulfilment in `onEvent` or migration. These wait for a product decision (what is sold).
- No change to `src/server/payments/webhook.ts` (event recording, dedupe by `(provider, eventId)`, transaction, analytics).
- No thin events or event destinations (v2 API); the endpoint keeps receiving snapshot events.
- No frontend and no Stripe.js or publishable key.

### Constraints

- One runtime dependency, `stripe`, with its rationale in the pull request description and ADR 0003, as `AGENTS.md` requires.
- The secret key and webhook secret are read only through `{ env }`, never logged, never in an error message.
- Money stays integer minor units. `make knip` without ignores, `make anti-slop`, `make policy`, `make dupes` stay green.

### Requirements

#### 1. Dependency and client

1.1 THE SYSTEM SHALL depend on the latest `stripe` release with a caret range (`^23.2.0` at the time of writing), as `bun add stripe` writes it. Renovate keeps it current.
1.2 THE SYSTEM SHALL build one Stripe client per process, lazily on first use, from `env.STRIPE_SECRET_KEY`, so a build or test without the key does not fail at import.
1.3 THE client SHALL be constructed the standard way, `new Stripe(secretKey)`, with the library's defaults: the API version the installed package is built for (`Stripe.API_VERSION`, `2026-11-18.endive` for 23.2.0), its default retry and timeout behaviour.
1.4 WHILE `STRIPE_SECRET_KEY` is unset, `createCheckout` and `createBillingPortal` SHALL fail with `not_configured` before any request.

#### 2. Checkout and portal

2.1 `createCheckout` SHALL follow these rules: one-time payment from an inline amount or a price, subscription only with a price, exactly one of `amountMinor` and `priceId`, positive safe-integer amount, three-letter currency sent lowercased, `cus_` id as `customer` else as `client_reference_id`, metadata forwarded, default product name "OddSketch purchase". Invalid input SHALL fail with `invalid_params` before any request.
2.2 THE SYSTEM SHALL pass the caller's `idempotencyKey` to the library as the request's idempotency key; without one, the library's own key SHALL be used for its retries.
2.3 `createBillingPortal` SHALL keep requiring a `cus_` id and returning `{ portalUrl }`.
2.4 A reply without a non-empty `id` and `url` (checkout) or `url` (portal) SHALL fail with `provider_error`.

#### 3. Errors

3.1 Every failure SHALL stay a `PaymentProviderError`.
3.2 A Stripe API error (invalid request, authentication, permission, rate limit, idempotency, API) SHALL map to `provider_error` with `details.status` from the HTTP status and `details.providerType` from the Stripe error type.
3.3 A connection failure or timeout after the library's retries SHALL map to `timeout`.
3.4 No error message or detail SHALL contain the secret key.

#### 4. Webhook verification

4.1 `verifyWebhook` SHALL verify the `stripe-signature` header with the library, using `env.STRIPE_WEBHOOK_SECRET` and a 300 second tolerance, on the raw body string.
4.2 It SHALL return these results: 503 when the webhook secret is unset, 400 when the header is missing, 400 for any failed verification (bad signature, malformed header, outside tolerance), 400 for a payload without a string `id` and `type`, and the same normalized event (including `clientReferenceId` and the money checks) on success.
4.3 Verification SHALL not need `STRIPE_SECRET_KEY`, so a deployment that only receives webhooks keeps working.
4.4 `verifyWebhook` SHALL stay synchronous, matching the `PaymentProvider` interface; the route runs on the Node.js runtime, where the library's synchronous check is available.

#### 5. Documentation

5.1 `OPERATIONS.md` SHALL say the provider uses the library with its default API version, and SHALL tell the reader to create the Stripe webhook endpoint with the same API version the client uses.

#### 6. Testing

6.1 Outbound calls SHALL be tested through the library with an injected fake HTTP client (the library's fetch-based client wrapping a fake `fetch`), asserting method, path, idempotency key and the form fields Stripe receives.
6.2 Webhook tests SHALL sign payloads with the library's test header helper and cover the 4.2 cases.
6.3 Error mapping SHALL be tested for a 400 Stripe error, a 500 reply and a connection failure.

### Decisions

- D1. Caret range on `stripe`, the npm default. Upgrades arrive through automated dependency updates.
- D2. Keep the four `PaymentProviderError` codes; `timeout` also covers connection failures after retries, because callers handle both the same way (try again later).
- D3. Library defaults for API version, retries and timeout, as in Stripe's own Node examples. The API version follows the installed package, so the webhook endpoint is created with `Stripe.API_VERSION`.
