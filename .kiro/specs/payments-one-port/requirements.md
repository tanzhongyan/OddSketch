# Requirements: payments-one-port

## Introduction

Today there are two payment code paths. Stripe runs on the old `PaymentProvider` (`src/server/payments/types.ts`, `webhook.ts`, `providers/stripe.ts`, `sponsorPaymentHook`). Adyen exists only as `port/adyen.ts` on the order port (`port/types.ts`). Adyen has no checkout path, no webhook route, no official library and no receipt. This spec moves Stripe onto the order port and finishes Adyen on it, so both providers share one checkout, one webhook path, one entitlement hook and one admin view. It finishes payments-provider-port tasks 5, 6, 8, 9, 10 and 11. There is no Adyen account yet: Adyen is built and tested on fakes, and stays off until keys are set.

## Glossary

- **Port**: `OrderPaymentProvider` in `src/server/payments/port/types.ts`.
- **Order**: a row in `orders`. **Audit**: a row in `order_status_audit`.
- **Webhook_Handler**: the one handler both webhook routes call.
- **Active_Provider**: the provider `PAYMENT_PROVIDER` names (`stripe` default, or `adyen`).

## Requirement 1: one provider interface

1. THE Stripe adapter and the Adyen adapter SHALL both implement the Port, in `src/server/payments/providers/stripe.ts` and `src/server/payments/providers/adyen.ts`.
2. THE old `PaymentProvider` interface, `src/server/payments/webhook.ts`, `src/server/payments/index.ts` and `sponsorPaymentHook` SHALL be removed once nothing uses them.
3. THE registry SHALL hold every configured provider by name. New checkouts use the Active_Provider. Webhooks and reconciliation use the provider the Order names, so in-flight orders settle after a switch.
4. THE Stripe signature check SHALL stay as it is: official `stripe` SDK `constructEvent`, 300 s tolerance, future-timestamp refusal.
5. THE Adyen adapter SHALL use the official `@adyen/api-library` for payment links and for the HMAC check (payments-provider-port R1.7).

## Requirement 2: checkout

1. WHEN a Linked_Player starts a sponsor checkout, THE server SHALL insert the Order as `pending` first, then call the Active_Provider with the order id as idempotency key, then store the returned `providerRef`.
2. THE return URL SHALL carry the order id (`/sponsor?checkout=done&session_id=<orderId>`) for both providers. THE checkout status lookup SHALL find the Order by order id or by `providerRef`, scoped to the caller. The frontend does not change.
3. THE checkout SHALL pass metadata `{orderId, playerId, tier, productKey}` to the provider.
4. WHEN the Active_Provider is not configured, THE sponsor page SHALL show checkout closed, as today.

## Requirement 3: webhooks

1. `/api/webhooks/payments/[provider]` and `/api/webhooks/stripe` SHALL both call the Webhook_Handler.
2. THE Webhook_Handler SHALL verify the signature on the raw body before reading any field. It answers 404 for an unknown provider, 503 when that provider is not configured, and 400 on a bad signature.
3. FOR each event, THE Webhook_Handler SHALL record a `webhook_events` row (provider, event id, raw type, payload, order id when known), apply it through `applyPortEvent`, and mark the row `processed`.
4. A redelivered event whose row is `processed` SHALL change nothing. A row still `received` (an earlier attempt failed) SHALL be applied again. The audit's per-event uniqueness keeps that to one change.
5. WHEN applying fails, THE Webhook_Handler SHALL answer 500 so the provider retries.
6. ON success, THE Webhook_Handler SHALL answer with the provider's `webhookAck` (`[accepted]` for Adyen, `{"received":true}` JSON for Stripe), after every item is recorded and applied.
7. THE analytics events sent after commit SHALL stay as they are today: checkout completed, refunded, dispute opened.

## Requirement 4: Stripe events on the Port

1. `checkout.session.completed` and `checkout.session.async_payment_succeeded` with `payment_status=paid` SHALL map to `checkout.completed`, with amount and currency.
2. `checkout.session.expired` SHALL map to `checkout.expired`, and `checkout.session.async_payment_failed` to `payment.failed`.
3. `charge.refunded` SHALL map to `payment.refunded` carrying the cumulative `amount_refunded`.
4. `charge.dispute.created` SHALL map to `payment.disputed`. `charge.dispute.closed` with `won` or `warning_closed` SHALL map to `dispute.closed` won, and with `lost` to lost.
5. WHEN an event carries no order id in its metadata (disputes), THE Stripe adapter SHALL resolve it from the payment intent's metadata.
6. `payment_intent.payment_failed` SHALL be ignored. A declined card inside an open Checkout can still be paid; the session ends as paid or expired. This is a behaviour change from today.

## Requirement 5: refunds count once

1. A refund event SHALL carry either this refund's amount (Adyen) or the cumulative total (Stripe). THE apply step SHALL add only the difference above the Order's `refunded_minor`, and a total at or below it changes nothing.

## Requirement 6: entitlement

1. THE grant, revoke, suspend and restore of sponsor items and bonus points SHALL run only through `sponsorEntitlementHook`, in the same transaction as the Order change.

## Requirement 7: admin payments

1. `admin.payments.issues` and `admin.payments.reconcile` SHALL read `orders`, `order_status_audit` and `webhook_events.order_id` instead of Stripe payload fields. Their contract output stays the same.
2. Reconcile SHALL read the provider's status through the Port's `getOrderStatus(providerRef)`.

## Requirement 8: Adyen receipt

1. WHEN an Adyen `checkout.completed` moves an Order to `paid` (not on a repeat), THE server SHALL email a receipt after commit, through `src/server/email.ts`, to the buyer's Supabase account email. It lists the item, amount, currency, order id and date.
2. WHEN the account has no email, or sending fails, THE server SHALL log it and the payment SHALL still count.

## Requirement 9: configuration

1. `@adyen/api-library` (^32.3.0) SHALL be added. Its rationale (official, MIT, typed, maintained by Adyen) goes in ADR 0004 (`docs/decisions/0004-adyen-api-library.md`) and the commit message.
2. `ADYEN_*` and `PAYMENT_PROVIDER` stay as already documented in `src/shared/config/env.js`, `.env.example` and `DEVELOPMENT.md`; update only what changes (webhook URL `/api/webhooks/payments/adyen`).
3. With no Adyen keys, nothing about Adyen runs and every test passes.
