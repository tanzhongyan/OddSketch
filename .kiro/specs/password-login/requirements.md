# Requirements: Email and password sign-in (behind a flag)

Agreed with WeiShen on 2026-12-03.

## Introduction

Players start as Supabase anonymous guests and can link Google. This adds email and password through Supabase Auth, hidden behind a new feature flag until WeiShen turns it on. No own JWT code: Supabase issues the session JWT and the server already checks it.

## Requirements

### P1. Flag

1. A new flag `password_login` ("Email and password sign-in") SHALL exist with safe default `false`.
2. While it is off, no email or password control SHALL show anywhere, and the email sign-in calls SHALL not be reachable from the UI.

### P2. Where it shows

1. While the flag is on, every place that shows the Google sign-in (the shared `LinkCtaView`: account panel, link dialog, sponsor page, link-required notice) SHALL show "or use email" below the Google button.
2. "or use email" SHALL open a small form in place, with two tabs: "Sign up" and "Log in".

### P3. Sign up (guest becomes a real account)

1. Sign up takes an email. It SHALL attach the email to the current guest account, so the same player keeps all points, digs and items.
2. Supabase SHALL email a confirm link. The form SHALL say "Check your email to confirm".
3. The confirm link SHALL bring the player to a "Choose a password" page; after that the account can log in with email and password.
4. Passwords SHALL be at least 6 characters. No other rules.
5. An email already used by another player SHALL show "That email already has a player. Log in instead." and change nothing.

### P4. Log in (another device, or after signing out)

1. Log in takes email and password. A guest who logs in SHALL keep guest points and items through the existing guest merge, with the same toasts as Google.
2. Wrong email or password SHALL show "Email or password is wrong." and never say which one.
3. An email that is not confirmed yet SHALL show "Confirm your email first. Send the link again?" with a resend action.

### P5. Forgot password

1. The log-in tab SHALL have "Forgot password?". It SHALL send a reset link, and say "If that email has a player, a reset link is on its way."
2. The reset link SHALL open the same "Choose a password" page.

### P6. Supabase settings

1. Local `supabase/config.toml`: `[auth.email] enable_confirmations = true`; `minimum_password_length` stays 6.
2. Cloud: Email provider on, "Confirm email" on, minimum length 6, and the site URL and redirect URLs set. A custom SMTP sender is needed before real players use it (Supabase's built-in mailer sends only a few emails an hour). These are dashboard steps for WeiShen, listed in `docs/runbook.md`.

### P7. Limits

1. Works on phones from 320px; fields use the right input types (`email`, `password`, `autocomplete`).
2. Passwords are never logged, stored by the app, or sent anywhere but Supabase.
3. Local email is checked in the Docker Supabase test inbox.
