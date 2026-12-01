# Implementation Plan: Shop and Profile (frontend)

**Goal:** Turn `/shop` into one filterable grid of cosmetics and power-ups where every card carries its own action, and let the profile list and equip owned items.

**Architecture:** Presentational components take plain props. Connected wrappers use TanStack Query over `ShopPort` and `ProfilePort`. Pages in `src/app/` are server components that read the flag and render the connected parts. Filter state lives in the URL.

**Tech Stack:** React 19, Next.js 16 App Router, tRPC 11 client, Tailwind 4 tokens, `src/shared/components/ui/` and `src/shared/components/crayon/`, Storybook 10, Vitest, Playwright with `@axe-core/playwright`.

**Spec:** `.kiro/specs/shop-and-profile/requirements.md` and `design.md`. Backend: `.kiro/specs/sponsor-and-cosmetics/` and `.kiro/specs/power-ups/` (Weishen, `@weishenl`). This file is Zhong Yan's (`@tanzhongyan`); UI built by Claude Opus 5.5.

## Global Constraints

- Gates: `make verify` while working, `make check` before merging.
- `"use client"` files never import `~/server/**`.
- Every state is text. Touch targets are 44 px. Gold is for sponsor items only.
- Click-through checks run at 375 px and 1440 px, in Light and Dark, with the axe check passing. A screenshot alone never counts.
- A `(FE, non-UI)` ticket changes no screen, so it has no click-through check.
- Shared files: app-shell-and-comfort tickets 5 (sign-in body in `link-dialog.tsx`, `shop-client.tsx` and `profile-client.tsx`) and 8 (`useDockRaise` in `try-it-on.tsx`) edit this feature. F3 rebases on them.

## Contract from backend

| Name              | Where                         | Shape                                                                                                                                            |
| ----------------- | ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `cosmetics.list`  | tRPC query, protected         | `void -> { catalogue, inventory, balance }`; items carry `rarity`, `obtain`, `description`, `stock`, `endsAt`, `grantsPowerUp`                   |
| `cosmetics.buy`   | tRPC mutation, linked, `shop` | `{ cosmeticId, idempotencyKey } -> { balance, item }`; codes `insufficient_points`, `sold_out`, `not_for_sale`, `already_owned`, `link_required` |
| `cosmetics.equip` | tRPC mutation, protected      | `{ cosmeticId } -> { equipped }`                                                                                                                 |
| `powerups.list`   | tRPC query, protected         | `void -> { powerUps: PowerUpOffer[], balance }`                                                                                                  |
| `powerups.buy`    | tRPC mutation, linked, `shop` | `{ powerUpId, idempotencyKey } -> { balance, held }`                                                                                             |
| `profile.me`      | tRPC query, protected         | `void -> Profile`                                                                                                                                |
| `daily.history`   | tRPC query, protected         | `{ limit } -> DailyHistory` with `assisted` per row                                                                                              |
| `saleState`       | `~/features/cosmetics`        | `(item, today) -> "retired" \| "not_for_sale" \| "ended" \| "sold_out" \| "on_sale"`                                                             |
| Flag              | `cosmetics_shop`, server read | `.kiro/specs/feature-flags/requirements.md`                                                                                                      |

## Tasks

- [ ] F1. (FE, non-UI) View model, filters and fixtures
  - Files: `src/features/shop/view-model.ts`, `view-model.test.ts`, create `filters.ts`, `filters.test.ts`; `ports.ts` and `fixtures.ts` gain `powerUps` and `buyPowerUp` and the `not_for_sale` scenario; delete the `COPY` table from `item-copy.ts`
  - Produces: `itemState` and `itemAction` with every row of the design's state table, `filterItems`, `sortItems`, `parseFilters`, `filtersToSearch`
  - Proof: `bun run test:unit src/features/shop`
  - _Requirements: 1.2, 1.3, 1.6, 2.2, 7.2, 7.3, 9.1_

- [ ] F2. (FE, Opus 5.5) Cards with their own action
  - Files: `components/item-card.tsx`, `item-card.stories.tsx`, create `components/offer-card.tsx`, `offer-card.stories.tsx`, `components/shop-filters.tsx`, `shop-filters.stories.tsx`; `packages/shared/tokens.ts` and `docs/design/DESIGN.md` "Rarity tags" (`rarity-legendary` becomes `rarity-limited`, add `rarity-unobtainable`, both checked by `make contrast`), then `make tokens`
  - Produces: one rarity tag token per rarity of sponsor-and-cosmetics; `ItemCard` with a Try on control and the action button for every state, the limited and power-up perk notes; `OfferCard` with price, held and free-today notes; `ShopFilters` with Kind_Filter chips and Rarity_Filter toggles
  - Check: in Storybook at 375 px and 1440 px, Light and Dark: Tab through a buyable card and reach Try on then Buy; read every state story's button or text; toggle Limited and Epic in the filters story; axe shows no violations
  - Proof: `make stories-build`
  - _Requirements: 2.1 to 2.8, 8.1, 8.4, 8.5, 8.6, 9.2_

- [ ] F3. (FE, Opus 5.5) Shop page on All with filters
  - Files: `components/shop-client.tsx`, `components/try-it-on.tsx`, `components/buy-dialog.tsx`, `shop-client.stories.tsx`; delete `components/sponsor-card.tsx` and the `BuyBar`; `e2e/shop-profile.spec.ts`
  - Produces: the All grid of cosmetics and Offers, filters in the URL, the empty-filter state, the compact Try it on on phones, the buy dialog for cosmetics and Offers with the toasts of the design, the link dialog for guests
  - Check: at 375 px and 1440 px, Light and Dark: open `/shop` and see All selected; filter to Frames, then to Limited, reload and see the same filters; buy Washi Tape from its card and see the balance drop; buy a Peek from its card and see "You have 1"; as a guest press Buy and see the link dialog; press Sponsor on Goldie and land on `/sponsor`; axe passes on each view
  - Proof: `bunx playwright test e2e/shop-profile.spec.ts`
  - _Requirements: 1.1 to 1.7, 2.6, 2.7, 3.1 to 3.6, 4.1 to 4.5, 7.1, 8.2, 8.3_

- [ ] F4. (FE, Opus 5.5) Profile inventory, power-ups and assisted mark
  - Files: `src/features/profile/view-model.ts`, `view-model.test.ts`, create `components/inventory-grid.tsx`, `inventory-grid.stories.tsx`, `components/power-up-stock.tsx`, `power-up-stock.stories.tsx`; `components/profile-client.tsx`; `e2e/shop-profile.spec.ts`
  - Produces: owned cosmetics grouped by kind with Equip, Equipped, Refunded and On hold; held power-ups and free uses; the Assisted tag on history rows
  - Check: at 375 px and 1440 px, Light and Dark: open `/profile`, equip Washi Tape from the inventory, reload and see it equipped on the profile card; see the Peek count; see an Assisted day in history; as a guest see the link card; axe passes
  - Proof: `bunx playwright test e2e/shop-profile.spec.ts`
  - _Requirements: 5.1 to 5.4, 6.1 to 6.9, 7.1, 9.3, 9.4_

## Notes

- The home page and its e2e test belong to app-shell-and-comfort; its home ticket moves the home test out of `e2e/shop-profile.spec.ts`.
- fe-be-contract swaps the fixture adapters for tRPC adapters.
- Q rows are not settled in code. P1 to P3 are defaults pending the owner and Weishen.
