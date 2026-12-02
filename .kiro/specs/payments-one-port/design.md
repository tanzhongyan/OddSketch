# Design: payments-one-port

## Shape after the change

```
sponsor checkout ─▶ registry.activeProvider().createCheckout ─▶ Stripe | Adyen
webhook routes ─▶ port/webhook.ts handlePortWebhook ─▶ provider.verifyWebhook ─▶ PortEvent[]
                 ─▶ webhook_events row ─▶ applyPortEvent ─▶ orders + order_status_audit + sponsorEntitlementHook (one tx)
                 ─▶ after commit: analytics, Adyen receipt
admin payments ─▶ orders + order_status_audit + webhook_events.order_id
reconcile cron / admin reconcile ─▶ provider.getOrderStatus(providerRef) ─▶ applyStatusChange
```

## Port changes (`src/server/payments/port/types.ts`)

- `CheckoutRequest` gains `cancelUrl?: string` (Stripe only) and `metadata: Record<string, string>`.
- `PortEvent` gains `refundedTotalMinor?: number` (Stripe, cumulative) next to `refundedMinor` (Adyen, this refund), and `rawType: string`, `payload: Record<string, unknown>` for the webhook_events row.
- `OrderPaymentProvider` gains optional `resolveOrderId?(event: PortEvent): Promise<string | null>`.
- `apply.ts`: for a refund, `add = refundedMinor ?? max(0, refundedTotalMinor - order.refundedMinor)`. `add = 0` returns `stale`.

## Registry (`port/registry.ts`)

- `providersFromEnv(env)` builds Stripe when `STRIPE_WEBHOOK_SECRET` is set and Adyen when its three keys are set.
- `getOrderProvider(name?)`: with a name, that provider; without one, the Active_Provider. Null when not configured.
- `entitlementHook` and `registerEntitlementHook` stay.

## Stripe adapter (`providers/stripe.ts`, rewritten on the Port)

- `createCheckout`: `toCheckoutSessionParams` (kept, inputs mapped) with `client_reference_id = orderId`, metadata on the session and the payment intent, `success_url = returnUrl`, `cancel_url = cancelUrl`, idempotency key. Returns `{checkoutUrl: session.url, providerRef: session.id}`.
- `getOrderStatus(sessionId)`: `checkout.sessions.retrieve`. `complete` with `paid` means paid, `expired` means expired, `open` means pending; a refunded or disputed charge is not read here (reconciliation only fixes stuck pending orders). Not found means null.
- `verifyWebhook`: the current SDK check, then the mapping in requirement 4. `orderId` comes from `metadata.orderId`, or for a charge from `charge.metadata.orderId`. `eventId` is the Stripe event id.
- `resolveOrderId`: disputes; reads `payment_intent` metadata with `paymentIntents.retrieve` (the current `resolveEventMetadata` logic).
- `webhookAck: '{"received":true}'`, sent with content-type `application/json`.
- `createBillingPortal`: removed if `grep -rn createBillingPortal src` shows no caller outside payments; otherwise kept as a Stripe-only export.

## Adyen adapter (`providers/adyen.ts`, moved from `port/adyen.ts`)

- Production builds `new Client({ apiKey, environment: "TEST" | "LIVE", liveEndpointUrlPrefix })` and `new CheckoutAPI(client).PaymentLinksApi`. The adapter takes a small injected `AdyenLinks` interface (`create(request, idempotencyKey)`, `get(linkId)`) so tests pass a fake; the default wraps `paymentLinks` and `getPaymentLink`.
- The HMAC check uses `new hmacValidator().validateHMAC(item, hmacKey)` from the library. The test helper keeps its own node:crypto signer, so the tests check the library against an independent implementation.
- Payment link request: `reference = orderId`, `merchantAccount`, `amount`, `description = productName`, `returnUrl`, `metadata`.
- Event mapping, merchant account check, status map and `webhookAck: "[accepted]"` stay as in `port/adyen.ts`.

## Webhook_Handler (`port/webhook.ts`)

```
provider = getOrderProvider(name) ?? 404;  configured ?? 503
raw = readRawBody; v = provider.verifyWebhook(raw, headers); !ok -> v.status
for e in v.events:
  e.orderId ??= await provider.resolveOrderId?.(e)
  row = insert webhook_events(provider, eventId, type=rawType, payload, order_id, status='received') on conflict do nothing returning id
  existing = row ? null : select status ...;  if existing.status == 'processed' -> skip
  result = await applyPortEvent(deps, e)            // own tx: order + audit + hook
  update webhook_events set status='processed'
  if result == 'applied': postCommit(e)            // analytics; Adyen receipt on checkout.completed
any throw -> log, 500
return 200 provider.webhookAck
```
Migration: `webhook_events.order_id uuid null` plus an index on `(order_id)`, made with `bun run db:generate`.

## Checkout (`features/cosmetics/server/sponsor.ts`)

`startSponsorCheckout`: owned check, then `getOrderProvider()`. Insert the Order (`provider = active.name`, `providerRef = null`) with on-conflict-do-nothing. Call `createCheckout`, then set `providerRef` where `id = orderId and status = 'pending'`. `sponsorCheckoutStatus(sessionId)` matches `orders.id = sessionId` (only when it is a uuid) or `orders.provider_ref = sessionId`, and `player_id`.

## Admin (`features/admin/server/owner.ts`)

`loadOrderSnapshot` reads `orders` (stored status, amount, currency, provider, player, created), the tier from `PRODUCTS` by `productKey`, `latestEventStatus` from the newest audit `to_status`, and stuck events from `webhook_events` where `order_id` matches, `status = 'received'` and the row is older than 1 h. Reconcile calls `getOrderProvider(order.provider).getOrderStatus(order.providerRef)` and, on a different status, `applyStatusChange`, keeping today's audit and error behaviour. The contract output is unchanged.

## Receipt (`server/payments/receipt.ts`)

`sendAdyenReceipt(order)`: `getAuthUser` is extended to return `email`; `sendEmail({to, subject: "Your OddSketch receipt", html, text})`. Called only after commit, for `provider = adyen` and result `applied`. Errors are logged (`payments.receipt_failed`) and swallowed.

## Testing

- Contract tests: one suite run against both adapters with recorded fixtures (`port/contract.test.ts`): checkout request shape, every event mapping, bad signature, multi-item Adyen batch.
- Webhook_Handler db tests: first delivery applies once, redelivery is a no-op, a failed apply returns 500 and the retry applies, Adyen ack body, unknown provider 404.
- Refund property test: any order of partial and cumulative refund events never counts more than the total.
- Sponsor checkout and status db tests; admin payments db tests (existing ones moved off Stripe payloads).
- Receipt unit test with the fake email transport; no email when the account has none.
- e2e: the shop's sponsor flow fixtures stay green in the final `make e2e`.

## Risk

This touches working Stripe code, so it gets a full code review after the build. Real Adyen calls are untested until there is an account; the first live check is one test payment in Adyen's test environment.
