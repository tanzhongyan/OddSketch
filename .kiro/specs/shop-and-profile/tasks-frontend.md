# Implementation Plan: Shop, Profile and Crayon Hill (frontend)

**Goal:** Build `/shop`, `/profile` and the home crayon hill on fixture ports first, then switch to the tRPC routes.

**Architecture:** Presentational components take plain props. Connected wrappers use TanStack Query over `ShopPort` and `ProfilePort`. Pages in `src/app/` are server components that read the flag and render the connected parts.

**Tech Stack:** React 19, Next.js 16 App Router, tRPC 11 client (`useTRPC` from `~/trpc/react`), Tailwind 4 tokens, `src/shared/components/ui/` and `src/shared/components/crayon/`, Storybook 10, Vitest, Playwright.

**Spec:** `.kiro/specs/shop-and-profile/requirements.md` and `design.md`. Backend: `.kiro/specs/sponsor-and-cosmetics/` (Weishen, `@weishenl`). This file is Zhong Yan's (`@tanzhongyan`).

## Screens in this spec

| Screen  | Route      | Tasks      |
| ------- | ---------- | ---------- |
| Shop    | `/shop`    | F2, F3, F4 |
| Profile | `/profile` | F5, F6     |
| Home    | `/`        | F7         |

## Contract from backend

| Name              | Where                             | Type                                                                                                                                 |
| ----------------- | --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `cosmetics.list`  | tRPC query, protected, `read`     | `void -> { catalogue, inventory, balance }`                                                                                          |
| `cosmetics.buy`   | tRPC mutation, linked, `shop`     | `{ cosmeticId, idempotencyKey } -> { balance, item }`; app codes `insufficient_points`, `sold_out`, `already_owned`, `link_required` |
| `cosmetics.equip` | tRPC mutation, protected, `write` | `{ cosmeticId } -> { equipped }`                                                                                                     |
| `profile.me`      | tRPC query, protected, `read`     | `void -> Profile`                                                                                                                    |
| `daily.history`   | tRPC query, protected, `read`     | `{ limit } -> DailyHistory`                                                                                                          |
| `daily.summary`   | tRPC query, protected, `read`     | `{ date } -> DailySummary` (streak)                                                                                                  |
| Flag              | `cosmetics_shop`, server read     | `.kiro/specs/feature-flags/requirements.md`                                                                                          |
| `linkProvider`    | `~/features/auth`                 | `(provider) => Promise<{ ok } \| { ok: false; message }>`                                                                            |

Source of types: `packages/shared/contract` (`CosmeticsListOutput`, `Cosmetic`, `InventoryItem`, `Equipped`, `Profile`, `DailyHistory`).

## Tasks

- [ ] F1. Feature scaffolds, ports and fixtures
  - Run `make new-feature name=shop`, `name=profile`, `name=home-hill`. Write `ports.ts`, fixture adapters with the scenario switch, and `ShopProvider`.
  - Requirements: 7.1, 7.2, 7.3
  - Done when: a Vitest test calls each fixture scenario and gets the matching `appCode`.

- [ ] F2. Shop view model and item card
  - `itemState`, `groupByKind`, `canAfford`, `afterBalance`; `ItemCard`, `ShopSection`, `BalancePill` with stories for every state.
  - Requirements: 1.1, 1.2, 1.5, 1.7, 1.8, 1.9, 8.4, 8.5, 9.1, 9.2
  - Done when: unit tests cover the priority table; stories build.

- [ ] F3. Buy dialog and flow
  - `BuyDialog`, idempotency key handling, query patching, error toasts, guest link modal hook-in, announcements.
  - Requirements: 1.3, 1.4, 1.6, 2.1, 2.2, 8.2, 8.3
  - Done when: component test shows one key per open dialog and a new key after reopen.

- [ ] F4. Equip, `/shop` page and flag off state
  - Optimistic equip, `ShopClosed`, server flag read, `loading.tsx`, `error.tsx`, metadata.
  - Requirements: 1.10, 2.3, 3.1, 3.2, 3.3, 6.1, 6.2
  - Done when: `/shop` renders with fixtures in both flag states.

- [ ] F5. Profile components
  - `ProfileCard`, `LinkCta`, `HistoryList`, `StatsGrid`, `InventoryGrid`, `streakOf`, `statsOf`, stories and states.
  - Requirements: 4.1 to 4.8, 3.4, 6.2, 9.1, 9.2
  - Done when: stories cover guest, linked, empty and error.

- [ ] F6. `/profile` page
  - Connected wrapper, route `loading.tsx` and `error.tsx`, link flow that refetches after linking (P2).
  - Requirements: 4.1 to 4.8, 8.1
  - Done when: `/profile` renders with fixtures for guest and linked.

- [ ] F7. Crayon hill on the home page
  - `HillScene`, `HomeModes` with `ModeCard`, CSS-only motion with reduced-motion off switch, S58-safe copy, 360 px layout, stories in Light, Dark and narrow.
  - Requirements: 5.1 to 5.8, 8.1, 8.5
  - Done when: `/` shows the hill, axe passes, a copy test finds none of the banned words.

- [ ] F8. Switch to tRPC adapters
  - Needs Weishen's `cosmetics.*` and `profile.me`. Write `trpc-adapter.ts`, select it by env, keep fixtures for stories and e2e.
  - Requirements: 7.2
  - Done when: the same e2e specs pass against the real routes.

- [ ] F9. E2E and final gates
  - Playwright specs from Requirement 9.3; `make stories-build`; `make check`.
  - Requirements: 9.3, 8.4
  - Done when: `make check` exits 0 and the specs pass.

## Notes

- Barrels export UI below `// UI exports` after the backend barrels exist.
- Do not use the words ad, ads, sponsor, brand or bounty on `/` (S58). `/shop` may say "Sponsor exclusive" only on the exclusive tag.
- Q rows are not settled in code; P1 to P3 are defaults pending the owner and Weishen.
