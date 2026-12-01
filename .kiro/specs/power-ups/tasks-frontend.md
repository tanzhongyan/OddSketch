# Implementation Plan: power-ups (frontend)

**Goal:** Build the shared power-up button, confirmation dialog, peek panel and depth hint list that the Daily and room screens use.

**Architecture:** Presentational components take plain props. One hook, `usePowerUp`, calls `powerups.list` and `powerups.use` through `~/trpc/react` and exposes `onOpen`, `onCancel` and `onApplied(roundMs)` callbacks. daily-dig maps them to its round reducer; ghost-rooms sends the proof over the room socket. No game rule lives in a component: tiers come from the contract prompt data and the picks from `effects.ts`.

**Tech Stack:** React 19, Next.js 16 App Router, tRPC 11 client, TanStack Query, Tailwind 4 tokens, `src/shared/components/ui/` and `src/shared/components/crayon/`, Storybook, Vitest, Playwright with `@axe-core/playwright`.

**Spec:** `.kiro/specs/power-ups/requirements.md` and `design.md`. Backend plan: `tasks-backend.md`. Owner: Zhong Yan (`@tanzhongyan`); UI built by Claude Opus 5.5.

## Global Constraints

- Gates: `make verify` while working, `make check` before merging.
- `"use client"` files never import `~/server/**`; the server is reached only through `~/trpc/react`.
- Every state is text, never colour alone. Touch targets are 44 px. Focus rings come from `src/shared/components/crayon/focus.ts`.
- Click-through checks run at 375 px and 1440 px, in Light and Dark, with the axe check passing. A screenshot alone never counts.
- A `(FE, non-UI)` ticket changes no screen, so it has no click-through check.

## Contract from backend

| Name            | Where                                | Shape                                                                                            |
| --------------- | ------------------------------------ | ------------------------------------------------------------------------------------------------ |
| `powerups.list` | tRPC query, protected                | `void -> { powerUps: PowerUpOffer[], balance }`                                                  |
| `powerups.use`  | tRPC mutation, linked                | `{ powerUpId, context, idempotencyKey } -> { balance, held, paidWith, proof }`                   |
| App codes       | `packages/shared/contract/errors.ts` | `insufficient_points`, `link_required`, `power_up_not_allowed`, `power_up_limit`, `round_closed` |
| Peek files      | `public/peek/<class-slug>.json`      | `peekFileSchema` in `src/features/power-ups/peek-file.ts`                                        |
| Prompt tiers    | contract prompt data (daily-dig)     | class labels with tiers per theme                                                                |

## Tasks

- [ ] F1. (FE, non-UI) Effects, peek file and the use hook
  - Files: create `src/features/power-ups/effects.ts`, `effects.test.ts`, `peek-file.ts`, `peek-file.test.ts`, `components/use-power-up.ts`
  - Produces: `peekClassOf`, `hintRows`, `roundMsAfter`, `peekFileSchema`, `peekUrl`, `fetchPeek`; `usePowerUp({ context, onOpen, onCancel, onApplied })` with one idempotency key per open dialog, reused on retry
  - Proof: `bun run test:unit src/features/power-ups`
  - _Requirements: 4.9, 5.3, 8.1, 8.2, 8.3, 9.1, 9.2, 9.3_

- [ ] F2. (FE, Opus 5.5) Power-up button and confirmation dialog
  - Files: create `components/power-up-button.tsx`, `power-up-button.stories.tsx`, `power-up-dialog.tsx`, `power-up-dialog.stories.tsx`
  - Produces: `PowerUpButton` with ready, used, guest and loading states and a menu of the offers allowed in the mode; `PowerUpDialog` with name, effect line, price, "Free today", "1 held", "Need N more points", pending and error states
  - Check: in Storybook at 375 px and 1440 px, Light and Dark: open the menu with the keyboard, pick Peek, confirm, then reopen and cancel with Escape and see focus return to the button; the Storybook axe panel shows no violations
  - Proof: `make stories-build`
  - _Requirements: 5.1, 5.5, 5.6, 5.7, 5.8, 6.1, 6.8, 6.9_

- [ ] F3. (FE, Opus 5.5) Peek panel and depth hint list
  - Files: create `components/peek-panel.tsx`, `peek-panel.stories.tsx`, `depth-hint-list.tsx`, `depth-hint-list.stories.tsx`
  - Produces: `PeekPanel` that draws six doodles at 96 px with the class name and the CC BY 4.0 credit links, beside the canvas from 700 px and as a sideways strip on phones; loading and error with Retry; `DepthHintList` deepest first with tombstones marked "Used"
  - Check: in Storybook at 375 px and 1440 px, Light and Dark: open the peek, scroll the phone strip sideways, follow both credit links, press Retry on the error story, close the panel; open the depth hint and read every tier; axe shows no violations
  - Proof: `make stories-build`
  - _Requirements: 8.1, 8.3, 8.5, 8.8, 8.9, 9.1, 9.2_

- [ ] F4. (FE, Opus 5.5) End-to-end power-up flows
  - Needs: F1 to F3, daily-dig's power-up wiring on the round screen, ghost-rooms' Holder button, backend B4 and B5
  - Files: create `e2e/power-ups.spec.ts`
  - Produces: specs that buy a peek in a ranked Daily round, see the timer restart at 30 s and the button read "Used"; cancel a dialog and see the timer resume; as a guest see the disabled button; as the Holder in a room use a peek and watch the fuse reset; let the fuse pop with the dialog open and see it close; run axe on the round screen with the peek open
  - Check: at 375 px and 1440 px, Light and Dark: play a Daily round and buy a peek mid-round, then use a depth hint as the Holder in a room; axe shows no violations
  - Proof: `bunx playwright test e2e/power-ups.spec.ts`
  - _Requirements: 5.1 to 5.8, 6.1 to 6.9, 8.9_
