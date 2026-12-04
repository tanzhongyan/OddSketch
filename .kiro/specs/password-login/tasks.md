# Implementation Plan: Email and password sign-in (behind a flag)

**Goal:** Guests can turn into email-and-password players, log in on other devices and reset their password, all hidden behind `password_login`.

**Architecture:** Supabase Auth does the work (`updateUser`, `signInWithPassword`, `resetPasswordForEmail`); `email.ts` wraps it and maps errors; `EmailSignIn` sits under the Google button through `LinkCtaView`'s new `belowProviders` slot; one new page sets the password.

**Tech Stack:** Next.js, React 19, `@supabase/supabase-js`, tRPC, Zod, Vitest, Mailpit (local Supabase inbox on port 54324).

**Spec:** `.kiro/specs/password-login/requirements.md` and `design.md` (design lists the Supabase doc facts).

## Global Constraints

- Flag `password_login`, safe default false; flag off means no email UI anywhere.
- Passwords at least 6 characters; never logged or stored by the app.
- Same player id after sign-up (guest data kept); `refreshSession()` after setting the password.
- Do not edit files owned by the other plans (anything under `src/features/daily-dig/` or `src/features/home-hill/`, `src/shared/components/ad-slot*`).

## Review Focus

- Sign up with an email another player already uses: message shown, the guest is unchanged.
- The confirm or reset link opened in another browser or after it expired: the password page says so and offers a new link.
- A guest with points logs into an existing email player: the guest merge runs and the toast says what came along.
- Right after the password is set, the account shows "Signed in with email" (the session was refreshed).
- Flag flipped off while a form is open: nothing breaks, and the form is gone on the next render.

## Tasks

- [x] 1. Flag, provider and Supabase wrappers
  - Files: modify `packages/shared/contract/api/flags.ts`, `packages/shared/contract/api/profile.ts`, `packages/shared/contract/fixtures/routes.ts`, the flag-listing tests, `src/features/profile/server/router.ts`, `supabase/config.toml`; create `src/features/auth/email.ts`, `email.test.ts`; create `.kiro/specs/password-login/{requirements,design,tasks}.md` from the conductor's text.
  - Produces: flag `password_login`; provider `"email"`; the five functions and the result type in design.md.
  - Step 1: failing tests with a fake Supabase client: `startEmailSignUp` calls `updateUser({ email })` with `emailRedirectTo` ending `/account/password`; error `email_exists` gives `email_taken`; `logInWithPassword` maps `invalid_credentials` to `bad_login` and `email_not_confirmed` to `not_confirmed`, and stores the guest-merge key before signing in; `setPassword("12345")` gives `weak_password` without calling Supabase, and a good one calls `updateUser` then `refreshSession`; the flag registry has `password_login` with safe default false; `providerOf("email")` is `"email"`.
  - Step 2: `make test-unit` FAIL. Step 3: implement. Step 4: `make test-unit` PASS. Commit.
  - _Requirements: P1.1, P3.1-P3.5, P4.1-P4.3, P5.1, P6.1, P7.2_

- [ ] 2. Form, slot, password page and runbook (open: local Mailpit check and the Supabase dashboard steps are owner-only; the code is done)
  - Files: create `src/features/auth/components/email-sign-in.tsx`, `email-sign-in.test.tsx`, its stories, `src/app/account/password/page.tsx`; modify `src/features/auth/use-sign-in.ts`, `src/shared/components/crayon/link-cta.tsx`, `src/features/account/components/account-panel.tsx`, `OPERATIONS.md`.
  - Consumes: task 1's functions and flag.
  - Step 1: failing tests: flag off renders no "or use email"; flag on shows it under the Google button; each error code shows the spec's exact copy; the password page rejects 5 characters and mismatched fields; the account panel shows "Signed in with email".
  - Step 2: `make test-unit` FAIL. Step 3: implement. Step 4: `make test-unit` PASS.
  - Step 5: local check with the Docker Supabase and `FEATURE_FLAGS_OVERRIDE` turning the flag on: sign up as a guest, open the confirm mail in Mailpit (`http://127.0.0.1:54324`), set a password, sign out, log in, then reset the password. Write what happened in the done note.
  - Step 6: stories (closed, sign up, log in, each error; 320px); `make test-unit`, lint and typecheck PASS; commit.
  - _Requirements: P1.2, P2.1-P2.2, P3.2-P3.3, P4.1-P4.3, P5.1-P5.2, P6.2, P7.1, P7.3_
