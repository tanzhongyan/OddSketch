# Requirements: Stripe Payments Plumbing

## Intent

The payments layer verifies Stripe webhooks and records each event once (`src/server/payments/webhook.ts`). The two outbound calls, `createCheckout` and `createBillingPortal`, call Stripe through the official client described in [payments-stripe-sdk](../payments-stripe-sdk/requirements.md). This spec defines what those calls accept and return, so a later product feature (a sponsor tier, S32) only has to choose a price and react to the webhook.

This is generic plumbing. OddSketch sells nothing yet, so no route, table or screen is added.

## Goals

- `stripeProvider.createCheckout` returns a real Stripe Checkout URL for a one-time payment or a subscription.
- `stripeProvider.createBillingPortal` returns a real customer portal URL.
- Webhook events carry the reference that ties a payment back to a player.
- Everything is tested without network access; no test calls Stripe.

## Non-goals

- No tRPC route or API route that starts a checkout. A public route would let a client choose a price; it waits for a product decision.
- No products catalogue, customer table, subscription status column or migration.
- No domain effects in `onEvent` (no credits, no points).
- No new payment provider and no frontend.

## Constraints

- Money stays in integer minor units (`amountMinor`), as `AGENTS.md` requires.
- The secret key is read only through `{ env }` from `~/shared/config/env`, never logged and never returned in an error message.
- Layer rules (`make anti-slop`), `make knip` and `make policy` hold; dependency rationale goes in the pull request description and ADR 0003.

## Requirements

### 1. Configuration

1.1 THE SYSTEM SHALL accept an optional server environment variable `STRIPE_SECRET_KEY`, validated to start with `sk_` or `rk_` (restricted keys).
1.2 `STRIPE_SECRET_KEY` SHALL be documented in `.env.example`, the `README.md` environment table, the secret rotation list in `RUNBOOK.md` and `docs/recipes/payments.md`.
1.3 WHILE `STRIPE_SECRET_KEY` is unset, `createCheckout` and `createBillingPortal` SHALL fail with a typed `not_configured` error and make no network request.
1.4 `isConfigured()` SHALL keep its current meaning (webhook secret set), because the webhook route uses it to answer 503.

### 2. Checkout

2.1 WHEN `createCheckout` is called with `amountMinor`, THE SYSTEM SHALL create a Checkout Session in `payment` mode with one line item priced inline from `amountMinor`, `currency` and a product name.
2.2 WHEN it is called with `priceId`, THE SYSTEM SHALL use that Stripe price, in `payment` mode by default or `subscription` mode when asked.
2.3 Exactly one of `amountMinor` and `priceId` SHALL be given; `subscription` mode SHALL require `priceId`; `amountMinor` SHALL be a positive safe integer; `currency` SHALL be three letters. Otherwise THE SYSTEM SHALL fail with `invalid_params` before any request.
2.4 WHEN `customerId` is a Stripe customer id (`cus_...`), THE SYSTEM SHALL attach the session to that customer; otherwise THE SYSTEM SHALL send it as the session's client reference, so the webhook can name the player.
2.5 `metadata` SHALL be forwarded to the session as Stripe metadata.
2.6 WHEN the caller passes an idempotency key, THE SYSTEM SHALL send it as Stripe's `Idempotency-Key` header.
2.7 THE SYSTEM SHALL return `{ checkoutUrl, sessionId }` from Stripe's reply.

### 3. Billing portal

3.1 WHEN `createBillingPortal` is called with a `cus_...` id, THE SYSTEM SHALL create a portal session and return `{ portalUrl }`.
3.2 IF `customerId` is not a `cus_...` id, THEN THE SYSTEM SHALL fail with `invalid_params` before any request.

### 4. Errors and timeouts

4.1 Every failure SHALL be a `PaymentProviderError` with a `code` of `not_configured`, `invalid_params`, `provider_error` or `timeout`.
4.2 WHEN Stripe answers with a non-2xx status, THE SYSTEM SHALL fail with `provider_error`, carrying Stripe's error type and message and the HTTP status, never the secret key.
4.3 WHEN Stripe does not answer within the client's timeout, or the connection fails after the client's retries, THE SYSTEM SHALL fail with `timeout`.
4.4 WHEN a 2xx reply lacks the expected `id` or `url`, THE SYSTEM SHALL fail with `provider_error`.

### 5. Webhook reference

5.1 THE normalized webhook event SHALL carry `clientReferenceId` (string or null) read from the Stripe object, so a future `onEvent` can find the player who paid.
5.2 Existing webhook behaviour (signature check, replay window, idempotency, event mapping) SHALL be unchanged and its tests SHALL pass unedited, apart from the added field in expected objects.

### 6. Testing

6.1 Unit tests SHALL cover each requirement above through the client's injected fake HTTP client, asserting the exact path, method, idempotency key and form fields sent.
6.2 No test SHALL reach the network or need a real key.

## Open questions

- Q1. Which route starts a sponsor checkout (S32)? Default: none here; the sponsor-and-cosmetics spec adds it.
