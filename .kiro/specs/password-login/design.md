# Design: Email and password sign-in (behind a flag)

Checked against Supabase docs on 2026-12-03: [Convert an anonymous user](https://supabase.com/docs/guides/auth/auth-anonymous/convert), [Password-based Auth](https://supabase.com/docs/guides/auth/passwords).

## How Supabase does it (facts the plan rests on)

- A guest becomes permanent with `updateUser({ email })`. Supabase sends an email-change confirm link. The password can only be set after that link is clicked: `updateUser({ password })`. Needs manual linking on (`enable_manual_linking = true`, already on locally).
- After linking, call `refreshSession()`: the old session JWT still says `is_anonymous: true` until refreshed, and the server's `linked` check (`src/server/auth/index.ts:38`) reads that claim.
- The browser client is `createClient` from `@supabase/supabase-js` (implicit flow, as the Google return already uses). Confirm and reset links come back with the session in the URL; no `/auth/confirm` server route is needed.
- Reset: `resetPasswordForEmail(email, { redirectTo })`; on return the client fires `PASSWORD_RECOVERY`, then `updateUser({ password })`.
- Error codes to map: `email_exists` (and `user_already_exists`), `invalid_credentials`, `email_not_confirmed`, `weak_password`, `over_email_send_rate_limit`.

## Files

- Flag: add `password_login` to `FLAG_REGISTRY` and `flagsSchema` in `packages/shared/contract/api/flags.ts`, and to every fixture and test that lists all flags (`packages/shared/contract/fixtures/routes.ts`, `api.test.ts`, the shop flag tests, `src/features/admin/server/owner.db.test.ts`). The client reads it through the existing `flags.get` route.
- Provider: `packages/shared/contract/api/profile.ts` provider enum becomes `["google", "email"]`; `providerOf` in `src/features/profile/server/router.ts` keeps `"email"`; the account panel says "Signed in with email".
- `src/features/auth/email.ts` (new): `startEmailSignUp(email)` (`updateUser({ email }, { emailRedirectTo: <origin>/account/password })`), `logInWithPassword(email, password)` (stores the guest-merge key first, the same way the Google path does, then `signInWithPassword`), `sendPasswordReset(email)` (redirect to `/account/password`), `setPassword(password)` (`updateUser({ password })` then `refreshSession()`), `resendConfirm(email)` (`resend({ type: "email_change", email })`). Each returns `{ ok: true } | { ok: false; code: "email_taken" | "bad_login" | "not_confirmed" | "weak_password" | "rate_limited" | "failed" }`. Nothing logs the password.
- `src/features/auth/components/email-sign-in.tsx` (new): the "or use email" toggle and the Sign up / Log in / Forgot password form, copy from requirements.md; "rate_limited" shows "Too many emails. Try again in a few minutes."
- `src/features/auth/use-sign-in.ts`: reads `password_login` with react-query (`flags.get`) and returns `belowProviders: ReactNode` (`createElement(EmailSignIn, ...)`, or null when the flag is off). A password log-in settles through the same guest-merge path and toasts as Google.
- `src/shared/components/crayon/link-cta.tsx`: new optional prop `belowProviders?: ReactNode`, rendered under the provider buttons. Callers already spread `useSignIn()`.
- `src/app/account/password/page.tsx` (new, client): "Choose a password" (two fields, at least 6 characters, `autocomplete="new-password"`), then `setPassword`, a toast, and back to `/`. With no session it says the link expired and offers "Send a new link". With the flag off it is "not found".
- `supabase/config.toml`: `[auth.email] enable_confirmations = true`; add `http://127.0.0.1:3000/**` to `additional_redirect_urls`.
- `docs/runbook.md`: "Turning on email sign-in": cloud Email provider on, Confirm email on, manual linking on, minimum length 6, site URL and redirect URLs (`https://<site>/account/password`), custom SMTP before real players, then flip `password_login`.
