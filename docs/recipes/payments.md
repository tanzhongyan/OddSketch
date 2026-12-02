# Global Payments & Low-Value Pricing

The template puts every payment provider behind one order port, `OrderPaymentProvider` in `src/server/payments/port/types.ts`. Webhooks from every provider go through one handler, `src/server/payments/port/webhook.ts`, which records each event and applies it through one path. Your product logic works against `PortEvent` regardless of which global or regional processor you pick.

## Stripe Provider

The built-in Stripe provider (`src/server/payments/providers/stripe.ts`) uses the official `stripe` package with its default API version (`Stripe.API_VERSION`, `2026-11-18.endive` at the time of writing). When configuring Stripe, create the webhook endpoint with that same API version, and check it again whenever a dependency update moves `stripe` to a new major version.

## Adding or Swapping a Payment Provider

1. Create `src/server/payments/providers/<name>.ts` implementing `OrderPaymentProvider`:
   - `isConfigured()` — returns `true` when required env keys are set.
   - `createCheckout(request)` — returns `{ checkoutUrl, providerRef }`.
   - `getOrderStatus(providerRef)` — returns the provider's order status, or `null` when unknown.
   - `verifyWebhook(rawBody, headers)` — verifies the signature and timestamp, then maps provider events to `PortEvent`s.
   - `webhookAck` — the body the provider expects back on success.
2. Register the provider in `src/server/payments/port/registry.ts`.
3. Point the gateway webhook dashboard at `POST /api/webhooks/payments/<name>`.

Example skeleton for another gateway (e.g., Airwallex, Paddle, Lemon Squeezy, HitPay, or Adyen):

```ts
import type { PaymentProvider } from "../types";

export const customProvider: PaymentProvider = {
  name: "hitpay",
  isConfigured: () => Boolean(process.env.HITPAY_SALT),
  async createCheckout(params) {
    // Call gateway REST API with params.amountMinor (integer cents) and params.currency
    return { checkoutUrl: "https://...", sessionId: "req_..." };
  },
  async createBillingPortal() {
    throw new Error("Portal not supported on one-time rail");
  },
  verifyWebhook(rawBody, headers) {
    // Verify HMAC-SHA256 signature with timingSafeEqual and parse into NormalizedPaymentEvent
    return { ok: false, status: 400, reason: "Implement verification" };
  },
};
```

## Minimizing Fees on High-Volume, Low-Value Transactions

Standard card rails charge a fixed per-transaction fee (for example ~$0.30–$0.50 + ~2.9%–3.4%) which crushes margins on micro-purchases under $5. Two proven ways to protect margins globally:

1. **Prepaid Credit Packs (Gateway-Agnostic):** Sell $10 / $20 / $50 bundles in one checkout, then pass `{ onEvent: async (tx, event) => { ... } }` to `handlePaymentWebhook` so an integer `credit_balance` column updates inside the Postgres idempotency transaction. Individual micro-actions deduct integer credits in Postgres with **$0 gateway fee**.
2. **Local Instant Bank / QR Rails:** Support low-fixed-fee local rails behind your `PaymentProvider` adapter where available (PayNow in Singapore, SEPA/iDEAL in Europe, Pix in Brazil, UPI in India, ACH in the US) while keeping the rest of your app code unchanged.

## Removing Payments Completely

If your app has no billing or paid tiers:

1. Delete `src/server/payments/`, `src/app/api/webhooks/`, and `webhookEvents` from `src/server/db/schema.ts`.
2. Remove `PAYMENT_PROVIDER`, `STRIPE_SECRET_KEY`, and `STRIPE_WEBHOOK_SECRET` from `src/shared/config/env.js`, `.env.example`, and `README.md`.
3. Run `make db-generate && make verify`.
