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

- [x] F1. (FE, Opus 5.5) TOTP step-up on the 404 page
  - Files: create `src/features/admin/components/admin-step-up.tsx`, `admin-step-up.stories.tsx`, `src/features/admin/hooks/use-admin-gate.ts`, `e2e/admin/step-up.spec.ts`; `src/app/not-found.tsx`; `src/features/admin/index.ts`
  - Produces: `AdminStepUp` with the states idle (renders nothing), enrol (QR code, the secret as text with a copy button, 6-digit code field), challenge (6-digit code field), verifying, error ("That code did not work. Try the newest one.", focus kept, announced in a live region) and opening; `useAdminGate()` that probes only on `/admin` URLs with a linked session
  - Proof: `bunx playwright test e2e/admin/step-up.spec.ts`
  - Click-through: at 375 px and 1440 px, in Light and Dark. Sign in as a fresh staff user with no factor and open `/admin`. Enrol by typing the secret into the helper, enter the code and land on the console. Leave the console and open `/admin` again: the console opens with no code. Enter a wrong code on the challenge and read the error. Sign in as a linked non-admin, open `/admin` and see the plain 404 with no step-up. Run axe on each state.
  - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.8, 6.1, 6.2, 6.3, 6.9, 6.10, 6.11_

## From admin-console

**Goal:** Build every console screen at 375 px and 1440 px in Light and Dark, on the admin routes of the backend plan.

**Architecture:** `src/app/admin/layout.tsx` gates on the Admin_Cookie and renders `AdminShell`. Each page is a server component that renders one client screen. Screens call tRPC through `useTRPC()` from `~/trpc/react`. Presentational parts take plain props, so stories and component tests use the route fixtures from `packages/shared/contract/fixtures/routes.ts`.

**Tech Stack:** React 19, Next.js 16 App Router, tRPC 11 client, TanStack Query, Tailwind 4 tokens, `src/shared/components/ui/` (Base UI), Storybook, Playwright with axe.

**Spec:** [requirements.md](requirements.md) and [design.md](design.md). Backend: [tasks-backend.md](tasks-backend.md). Step-up and sign-in helper: [admin-access tasks](../admin/tasks-frontend.md).

**Owner:** Zhong Yan (`@tanzhongyan`). UI is built by Claude Opus 5.5 (S55).

### Screens in this spec

| Screen                            | URL                                                                                       | Task |
| --------------------------------- | ----------------------------------------------------------------------------------------- | ---- |
| Shell and navigation              | every `/admin` URL                                                                        | F1   |
| Overview                          | `/admin`                                                                                  | F1   |
| Revenue                           | `/admin/revenue`                                                                          | F2   |
| Daily schedule, Themes            | `/admin/daily`, `/admin/daily/themes`                                                     | F3   |
| Requests, Moderation queue        | `/admin/requests`, `/admin/requests/new`, `/admin/requests/[id]`, `/admin/requests/queue` | F4   |
| Rooms                             | `/admin/rooms`                                                                            | F5   |
| Shop items, Power-ups             | `/admin/shop`, `/admin/shop/new`, `/admin/shop/[id]`, `/admin/shop/power-ups`             | F6   |
| Users                             | `/admin/users`, `/admin/users/[id]`                                                       | F7   |
| Feedback                          | `/admin/feedback`                                                                         | F8   |
| Staff, Audit log, Payments, Flags | `/admin/staff`, `/admin/audit`, `/admin/payments`, `/admin/flags`                         | F9   |

### Global Constraints

- Gates: `make verify` while working, `make check` before merging. Branches `fe/<topic>`.
- Every e2e file signs in with `signInAsAdmin` from `e2e/helpers/admin-session.ts` (admin-access task 7) and runs at 375 px and 1440 px in Light and Dark, with axe on each screen state.
- A click-through check is done by hand in a browser on `make dev-all` and written up in the pull request. Screenshots alone never count.
- Client code imports no `~/server/**` module. Super_Admin pages call `requireSuperAdmin()` on the server.
- No new dependency. `table.tsx`, `select.tsx` and `checkbox.tsx` come from shadcn on Base UI.

### Task Dependency Graph

| Task | Side | Needs                                         | Blocks   |
| ---- | ---- | --------------------------------------------- | -------- |
| F1   | FE   | admin-access F1 and task 5, backend B1 and B9 | F2 to F9 |
| F2   | FE   | F1, B9                                        |          |
| F3   | FE   | F1, B3                                        |          |
| F4   | FE   | F1, B4                                        |          |
| F5   | FE   | F1, B5                                        |          |
| F6   | FE   | F1, B6                                        |          |
| F7   | FE   | F1, B7                                        |          |
| F8   | FE   | F1, B8                                        |          |
| F9   | FE   | F1, B10, admin-access task 6                  |          |

### Tasks

- [x] F1. (FE, Opus 5.5) Console shell and Overview
  - Files: create `src/shared/components/ui/table.tsx`, `select.tsx`, `checkbox.tsx`; create `src/app/admin/layout.tsx`, `src/app/admin/loading.tsx`; `src/app/admin/page.tsx`, `src/app/admin/error.tsx`; create `src/features/admin/components/{admin-shell,admin-nav,data-table,date-range-field,confirm-dialog,reason-field,audit-toast}.tsx` and `src/features/admin/screens/overview/*.tsx` with stories; `e2e/admin/shell.spec.ts`
  - Produces: the gated layout with `robots` meta `noindex, nofollow`; header with handle, role badge and "Leave console"; a navigation registry that each later ticket adds its screen to, shown as a grouped rail at 1440 px and a menu button under 768 px; `DataTable` with cursor paging, empty, loading and error states and stacked cards under 768 px; `DateRangeField` with the 90-day cap; `ConfirmDialog`, `ReasonField`, `AuditToast`; the Overview with per-day tables and token-coloured bars for diggers, first-time players, activation, share rate, matches finished and votes, top-20 labels for a date and round, ad slot impressions and house-card rate, "No data" cells and definition tooltips reachable by keyboard
  - Proof: `bunx playwright test e2e/admin/shell.spec.ts`
  - Click-through: at 375 px and 1440 px, in Light and Dark. Play a Daily run and copy the share card as a player. Sign in as a Staff with TOTP and open `/admin`. Set the range to the last 7 days and find today's digger and share counts. Tab to a definition tooltip and read it. Pick today and round 1 in top labels. On a phone, open and close the menu by keyboard. Press "Leave console" and land on the home page. Run axe on each state.
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8, 1.9, 1.10, 1.11, 1.12, 1.13, 11.1, 11.5, 11.6, 11.9, 11.10; admin-access 5.7, 7.5_

- [x] F2. (FE, Opus 5.5) Revenue
  - Files: create `src/features/admin/screens/revenue/*.tsx` with stories; create `src/app/admin/revenue/page.tsx`; `src/features/admin/components/admin-nav.tsx`; `e2e/admin/revenue.spec.ts`
  - Produces: monthly paid, refunded and disputed Orders by sponsor tier with counts, amounts in minor units with the currency code, and net revenue; no refund action
  - Proof: `bunx playwright test e2e/admin/revenue.spec.ts`
  - Click-through: at 375 px and 1440 px, in Light and Dark. Buy a sponsor tier as a player with Stripe test keys. As Staff, open Revenue, find the Order in this month's paid row and read the net. Change the range to a month with no Orders and see "No data". Run axe.
  - _Requirements: 11.7, 11.8, 11.9_

- [x] F3. (FE, Opus 5.5) Daily schedule and Themes
  - Files: create `src/features/admin/screens/daily/*.tsx` with stories; `src/app/admin/daily/page.tsx`, `src/app/admin/daily/themes/page.tsx`; `src/features/admin/components/admin-nav.tsx`; `e2e/admin/daily.spec.ts`
  - Produces: the month grid at 1440 px and the week list at 375 px with rotation and override badges; the override form with 7 ordered, searchable theme pickers prefilled from the date; rule errors naming the themes and shared classes; clear override with confirmation; a played date read-only with "Played, so it cannot change"; the Themes table with fail rates, sorting, filters and expandable classes with tiers
  - Proof: `bunx playwright test e2e/admin/daily.spec.ts`
  - Click-through: at 375 px and 1440 px, in Light and Dark. Override tomorrow's Daily with 7 new themes and see the override badge with your handle. Try a mix that shares 3 classes and read the error. Clear the override and see the rotation themes return. Override today's Daily before any round is stored and see the badge. Play one round of today as a player, reload and find today read-only. On Themes, sort by fail rate and expand one theme. Run axe.
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.7, 2.8, 2.9, 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7_

- [x] F4. (FE, Opus 5.5) Requests and Moderation queue
  - Files: create `src/features/admin/screens/requests/*.tsx` with stories; move `src/features/ad-bounties/components/{admin-ad-card,admin-ad-queue,admin-ad-queue-view}.tsx`, their stories and `src/features/ad-bounties/hooks/use-admin-queue.ts` into `src/features/admin/screens/requests/` and delete the originals; `src/app/admin/requests/page.tsx`, `new/page.tsx`, `[id]/page.tsx`, `queue/page.tsx`; `src/features/admin/components/admin-nav.tsx`; `e2e/admin/requests.spec.ts`
  - Produces: the status-filtered list; the request form with live count, link enabled by name, picture check, alt text and the beside-canvas preview; field-level server errors with values kept; draft edit; the one next-step button with conflict reload; the entry list with ranks; the queue with approve, reject, hide and restore, keyboard shortcuts listed on screen and focus moving to the next item
  - Proof: `bunx playwright test e2e/admin/requests.spec.ts`
  - Click-through: at 375 px and 1440 px, in Light and Dark. Create a Request with a reference picture and alt text, then fix a typo in the draft. Pick a picture that is too large and read the error with the other fields kept. Publish it and see it on `/board` as a player. Submit a drawing as a player, then approve it in the queue with the A key. Report a drawing three times, then restore it. Run axe.
  - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 4.8, 4.9, 4.10, 5.1, 5.2, 5.3, 5.5, 5.6_

- [x] F5. (FE, Opus 5.5) Rooms
  - Files: create `src/features/admin/screens/rooms/*.tsx` with stories; `src/app/admin/rooms/page.tsx`; `src/features/admin/components/admin-nav.tsx`; `e2e/admin/rooms.spec.ts`
  - Produces: the live list refreshed every 10 seconds and on demand; lookup by code; the room panel with host, settings and players; close and kick with `ConfirmDialog` and `ReasonField`; the timeout error with the latest state
  - Proof: `bunx playwright test e2e/admin/rooms.spec.ts`
  - Click-through: at 375 px and 1440 px, in Light and Dark, with `wrangler dev` running. Open a public room with two players in two browser windows and find it in the list. Kick one player with a reason and watch them leave the room. Look up a private room by code. Close the room and watch both windows show it closed. Run axe.
  - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7_

- [x] F6. (FE, Opus 5.5) Shop items and Power-ups
  - Files: create `src/features/admin/screens/shop/*.tsx` with stories; `src/app/admin/shop/page.tsx`, `new/page.tsx`, `[id]/page.tsx`, `power-ups/page.tsx`; `src/features/admin/components/admin-nav.tsx`; `e2e/admin/shop.spec.ts`
  - Produces: the item list with filters and search; the item form with the catalogue fields, art upload and a shop-card preview in Light and Dark; the sponsor tier field shown only to a Super_Admin; stock, end-date and retire errors from the server; the power-up list with edit in place
  - Proof: `bunx playwright test e2e/admin/shop.spec.ts`
  - Click-through: at 375 px and 1440 px, in Light and Dark. Create a limited frame with art, a stock of 5 and an end date next week. Find it in `/shop` as a player and redeem one. Back in the console, set its stock to 0 and read the "1 sold" error. Change its price, then retire it with confirmation and see it leave `/shop`. Change the reference peek price and see the new price in a Daily round. Run axe.
  - _Requirements: 7.1, 7.2, 7.3, 7.5, 7.6, 7.8, 7.9, 7.10, 7.11, 8.1, 8.2, 8.3, 8.5_

- [x] F7. (FE, Opus 5.5) Users
  - Files: create `src/features/admin/screens/users/*.tsx` with stories; `src/app/admin/users/page.tsx`, `[id]/page.tsx`; `src/features/admin/components/admin-nav.tsx`; `e2e/admin/users.spec.ts`
  - Produces: search by handle prefix or id; the player page with paged sections; the adjust form with amount, Reason and one idempotency key per open form; ban and unban with Reason; self and Admin targets disabled with the reason shown
  - Proof: `bunx playwright test e2e/admin/users.spec.ts`
  - Click-through: at 375 px and 1440 px, in Light and Dark. Find a player by the first letters of their handle and open their history. Add 50 points with a reason, then follow the toast link to the audit row as a Super_Admin. Try to take away more than the balance and read the error. Ban the player, try to vote as them in another window and see the banned message, then unban them. Run axe.
  - _Requirements: 9.1, 9.2, 9.4, 9.5, 9.6, 9.7, 9.8, 9.10, 9.11_

- [x] F8. (FE, Opus 5.5) Feedback
  - Files: create `src/features/admin/screens/feedback/*.tsx` with stories; `src/app/admin/feedback/page.tsx`; `src/features/admin/components/admin-nav.tsx`; `e2e/admin/feedback.spec.ts`
  - Produces: the feedback list with filters, text search and handled toggles; counts per day and per page; the sender link into Users
  - Proof: `bunx playwright test e2e/admin/feedback.spec.ts`
  - Click-through: at 375 px and 1440 px, in Light and Dark. Send feedback from the Daily page as a linked player. Find it in the console by searching a word from it. Mark it handled, filter to unhandled and see it gone. Open its sender and land on their Users page. Run axe.
  - _Requirements: 10.1, 10.2, 10.3, 10.4, 10.5_

- [x] F9. (FE, Opus 5.5) Staff, Audit log, Payments and Flags
  - Files: create `src/features/admin/screens/owner/*.tsx` with stories; `src/app/admin/staff/page.tsx`, `audit/page.tsx`, `payments/page.tsx`, `flags/page.tsx`; `src/features/admin/components/admin-nav.tsx`; `e2e/admin/owner.spec.ts`
  - Produces: the staff list with env super-admins marked "Set in env"; grant by handle or id, revoke and factor reset with confirmation; the audit table with filters and formatted JSON detail; the payment issues list with "Check again"; the read-only flags table with value sources
  - Proof: `bunx playwright test e2e/admin/owner.spec.ts`
  - Click-through: at 375 px and 1440 px, in Light and Dark. As a Super_Admin, see the Owner group in the navigation. Grant staff to a linked player, sign in as them in another window and open the console. Revoke them and see their next console action land on the 404. Filter the audit log to `staff.revoke` and open the row. Press "Check again" on a pending Order. Read the flags. As a Staff, see no Owner group, open `/admin/staff` and see the plain 404. Run axe.
  - _Requirements: 12.1, 12.2, 12.3, 12.4, 12.5, 12.6, 12.7_
