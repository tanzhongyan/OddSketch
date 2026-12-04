# Tasks

UI and auth: dispatch with model opus. The UI repro shots are in the session scratchpad (`ui-repro/`); capture new before and after shots in the ticket.

- [ ] 1 AS1: remove the env-derived fixtures from `layout.tsx`; give fixtures their own cache key; add the guard test.
- [ ] 2 Trace the Google "Switch to that player" flow end to end (`link-cta.tsx`, `use-sign-in.ts`, `mergeGuest`, the auth callback route). Write a failing test for the sign-out on return.
- [ ] 3 AS2: shared switch dialog for Google and email; carry merge intent across the OAuth redirect; idempotent merge.
- [ ] 4 AS3 e2e test with email accounts; gates `make verify`; before and after shots at 390 and 1440 px.
