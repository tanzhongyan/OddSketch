# 0004. Use the official Adyen API library for Adyen payments

Status: accepted (2026-12-02)

## Context

Adyen is the second payment provider behind the order port (`src/server/payments/port`). It needs three things: payment-link creation, verification of notification HMAC signatures, and a typed client for the Checkout API. The repo had a hand-written HTTP client for Adyen.

## Decision

Use `@adyen/api-library` (^32.3.0) for Adyen payment links and for HMAC signature comparison.

Why this library: it is published by Adyen, MIT licensed, typed, and maintained by Adyen. The hand-written client did not track Adyen's API versions.

## How it is used

- Payment links go through `CheckoutAPI`'s `PaymentLinksApi`. Its HTTP client delegates to the injected `fetch`, so tests stay local.
- The Adyen client is built lazily. The library throws at construction in LIVE mode when the live endpoint prefix is missing.
- Notification HMAC checks use `hmacValidator.validateHMACSignature` for the constant-time comparison only. The signed string is built in `src/server/payments/providers/adyen.ts`. The library's own signed-data builder does not escape `:` and `\`, and Adyen's documented algorithm requires that escaping.

## Consequences

- The checkout base path is `v72`, the library default. It was `v71`.
- Upgrading the library can change the API version. Check the checkout path and the HMAC tests in `src/server/payments/providers/adyen.test.ts` when upgrading.
- The design's `AdyenLinks` injection was not built. The injection point is `fetch` instead.
