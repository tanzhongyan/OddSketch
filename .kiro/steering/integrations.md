---
inclusion: auto
name: integrations
description: Setup steps for Supabase, Vercel, Cloudflare, Google OAuth, Stripe, Resend, PostHog and Sentry. Use when adding or changing sign-in, payments, email, analytics, error tracking or cron jobs.
---

# Integrations

Each service has its setup steps, env keys and required or optional status in the Integrations section of #[[file:OPERATIONS.md]]. Read the matching entry before you build against a service.

OddSketch specifics:

- Sign-in is Supabase anonymous auth, then a linked Google account or email. Identity is verified from the bearer token in `src/server/auth/`.
- Payments go through one order port with Stripe and Adyen adapters. Points are never sold on their own.
