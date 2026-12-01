# Implementation Plan: admin-access (frontend)

**Goal:** Build the TOTP step-up a listed user sees on the `/admin` 404 page: enrolment on first visit, the challenge after that, then straight into the console.

**Architecture:** `AdminStepUp` is a client component rendered by `src/app/not-found.tsx`. It stays inert except on `/admin` URLs with a linked session. It calls `admin.whoami`; on `NOT_FOUND` it renders nothing. On `verify` it lists factors with the Supabase browser client and shows enrolment or the challenge. On success, or on `ready`, it calls `POST /api/admin/session` and reloads.

**Tech Stack:** React 19, Next.js 16 App Router, tRPC 11 client (`useTRPC` from `~/trpc/react`), Supabase MFA client API, Tailwind 4 tokens, `src/shared/components/ui/`, Storybook, Playwright with axe.

**Spec:** [requirements.md](requirements.md) and [design.md](design.md). Backend: [tasks-backend.md](tasks-backend.md).

**Owner:** Zhong Yan (`@tanzhongyan`). UI is built by Claude Opus 5.5 (S55).

## Global Constraints

- Gates: `make verify` while working, `make check` before merging. Branches `fe/<topic>`.
- The not-found page must look the same for every visitor until `admin.whoami` answers. The step-up never says why it is hidden.
- No new dependency: the QR code is the SVG that Supabase returns from `mfa.enroll`.

## Task Dependency Graph

| Task | Side | Needs                    | Blocks                    |
| ---- | ---- | ------------------------ | ------------------------- |
| F1   | FE   | backend tasks 4, 5 and 7 | admin-console frontend F1 |

## Tasks

- [ ] F1. (FE, Opus 5.5) TOTP step-up on the 404 page
  - Files: create `src/features/admin/components/admin-step-up.tsx`, `admin-step-up.stories.tsx`, `src/features/admin/hooks/use-admin-gate.ts`, `e2e/admin/step-up.spec.ts`; `src/app/not-found.tsx`; `src/features/admin/index.ts`
  - Produces: `AdminStepUp` with the states idle (renders nothing), enrol (QR code, the secret as text with a copy button, 6-digit code field), challenge (6-digit code field), verifying, error ("That code did not work. Try the newest one.", focus kept, announced in a live region) and opening; `useAdminGate()` that probes only on `/admin` URLs with a linked session
  - Proof: `bunx playwright test e2e/admin/step-up.spec.ts`
  - Click-through: at 375 px and 1440 px, in Light and Dark. Sign in as a fresh staff user with no factor and open `/admin`. Enrol by typing the secret into the helper, enter the code and land on the console. Leave the console and open `/admin` again: the console opens with no code. Enter a wrong code on the challenge and read the error. Sign in as a linked non-admin, open `/admin` and see the plain 404 with no step-up. Run axe on each state.
  - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.8, 6.1, 6.2, 6.3, 6.9, 6.10, 6.11_
