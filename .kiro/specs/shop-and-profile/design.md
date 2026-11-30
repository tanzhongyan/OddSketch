# Design: Shop, Profile and Crayon Hill (frontend)

Requirements: `.kiro/specs/shop-and-profile/requirements.md`. Style: Crayon World, `docs/design/DESIGN.md`.

## Layout of code

```text
src/features/shop/
  index.ts                  pure and port exports; UI exports below "// UI exports"
  ports.ts                  ShopPort, ProfilePort types
  view-model.ts             groupByKind, itemState, canAfford, afterBalance
  fixtures.ts               fixture adapters, scenario switch
  trpc-adapter.ts           tRPC adapters (task F8)
  components/               item-card, shop-section, buy-dialog, balance-pill, shop-closed
src/features/profile/
  index.ts
  view-model.ts             streakOf, statsOf
  components/               profile-card, history-list, stats-grid, inventory-grid, link-cta
src/features/home-hill/
  components/               hill-scene, hill-landmarks, home-modes
src/app/shop/page.tsx       server component, reads the flag
src/app/profile/page.tsx
src/app/page.tsx            renders HomeModes
```

Scaffold with `make new-feature name=shop`, `profile` and `home-hill`. Features import each other only through `~/features/<name>`. Profile imports the shop item card through the shop barrel for the inventory grid.

## Ports

```ts
interface ShopPort {
  list(): Promise<CosmeticsListOutput>; // cosmetics.list
  buy(input: {
    cosmeticId: string;
    idempotencyKey: string;
  }): Promise<{ balance: number; item: InventoryItem }>;
  equip(cosmeticId: string): Promise<{ equipped: Equipped }>;
}
interface ProfilePort {
  me(): Promise<Profile>; // profile.me
  history(limit: number): Promise<DailyHistory>; // daily.history
  streak(): Promise<number>; // daily.summary of the latest date, 0 when none
}
```

Types come from `packages/shared/contract`. Failures reject with an `AppError` carrying the `appCode` from the contract error table. Components receive plain props; a connected wrapper per page uses TanStack Query with `ShopPort`.

Adapter choice: `ShopProvider` takes the port. Fixtures first (`routeContract["cosmetics.list"]` fixtures), then the tRPC adapter via `useTRPC`. A scenario value (`ok`, `insufficient_points`, `sold_out`, `already_owned`, `link_required`, `slow`, `empty`, `error`) makes the fixture adapter reject buy as that code. Stories and Playwright set it with a `?scenario=` query only when `NODE_ENV !== "production"`.

## Item state

`itemState(item, inventory, equipped, balance, isLinked)` returns one of:

| State     | Rule                                           | Card shows                          |
| --------- | ---------------------------------------------- | ----------------------------------- |
| equipped  | owned, not revoked, id equals `equipped[kind]` | "Equipped" text, no button          |
| owned     | owned, not revoked                             | "Owned", Equip button               |
| revoked   | owned and `revoked`                            | "Refunded", no button               |
| sold-out  | not owned, `stock === 0`                       | "Sold out", no button               |
| exclusive | not owned, `pricePoints === null`              | gold look, "Sponsor exclusive" link |
| too-poor  | not owned, price over balance                  | price, "Need N more points"         |
| buyable   | not owned, price within balance                | price, Buy button                   |
| guest-buy | buyable or too-poor and viewer is a guest      | Buy opens the link modal            |

Priority top to bottom. Pure, covered by unit tests.

## Buy flow

1. Buy opens `BuyDialog` (Base UI dialog, `ui/` primitive). It shows name, price, "Balance after: N" and Cancel and Confirm.
2. On open it creates `crypto.randomUUID()` once; Confirm sends it. A network retry reuses it; a closed and reopened dialog makes a new one.
3. On success, query data for `cosmetics.list` is patched: balance, inventory item added, stock minus one when numeric. Announce "Bought <name>".
4. On error, refetch and toast by code: `insufficient_points` "Not enough points", `sold_out` "Someone got the last one", `already_owned` "You already have this", `link_required` opens the link modal.

## Equip flow

Optimistic update of `equipped[kind]`, then `cosmetics.equip`. Failure restores the previous value and toasts "Could not equip, try again".

## Shop page

Server component reads the `cosmetics_shop` flag and renders `ShopClient` or `ShopClosed`. Layout: header (`ModeHeader` style tape "Shop", balance pill), four sections each a `LabelTag` heading and a responsive grid (`grid-cols-2 md:grid-cols-3 xl:grid-cols-4`). Item card is a `StickerCard`; image 96 px pixelated; rarity `Chip`; sponsor exclusives get the gold crayon border and a small CSS sparkle that stops under reduced motion.

## Profile page

Two columns from `lg`, one column on phones, in this order: profile card, link CTA (guests), stats, history, inventory. History rows are a list, not a table, with metres right aligned. The frame cosmetic wraps the character image; frame and character images come from `public/cosmetics/`.

## Crayon hill

`HillScene` is an inline SVG in a 960x360 viewBox, `preserveAspectRatio="xMidYMax slice"`, colours from tokens only. Layers: sky, moon (Dark), far hill, near hill, landmarks, wisps. Landmarks are positioned by CSS grid on top of the scene; each is an anchor with an accessible name ("Daily Dig", "Ghost Rooms", "Doodle Requests"). `HomeModes` renders the scene and the three `ModeCard`s. Motion is CSS keyframes inside a `@media (prefers-reduced-motion: no-preference)` block with `animation-play-state` paused when `[data-hidden]`; no JavaScript.

Copy (S58 safe): Daily "Seven rounds, one dig. Go deeper than yesterday." Rooms "Pass the doodle before the fuse pops." Requests "Draw what a Request asks for, then vote."

## States

| Region       | Loading                         | Empty                                                          | Error                      | Ready    |
| ------------ | ------------------------------- | -------------------------------------------------------------- | -------------------------- | -------- |
| Shop grid    | skeleton cards, dig loader      | "Nothing for sale yet" (never in practice, starters are owned) | message and Retry          | sections |
| Balance pill | "..."                           | 0                                                              | hidden, grid still shows   | number   |
| Buy dialog   | Confirm shows spinner, disabled | n/a                                                            | inline message, stays open | closes   |
| Profile card | skeleton                        | n/a                                                            | message and Retry          | card     |
| History      | 3 skeleton rows                 | "Nothing dug yet" and link                                     | message and Retry          | rows     |
| Inventory    | skeleton                        | starter items always present                                   | message and Retry          | grid     |
| Shop closed  | n/a                             | "Shop is closed for now"                                       | n/a                        | n/a      |
| Hill         | static, no loading              | n/a                                                            | n/a                        | scene    |

Route-level `loading.tsx` and `error.tsx` exist for `/shop` and `/profile`.

## Accessibility

Dialog focus trap and return, `announcer` messages, focus ring from `focus.ts`, text states, alt text from names, decorative SVG hidden, link order as in Requirement 5.3, touch targets 44 px, contrast through `make contrast`.

## Stories

| Component     | Stories                                                                     |
| ------------- | --------------------------------------------------------------------------- |
| ItemCard      | buyable, too-poor, owned, equipped, revoked, sold-out, exclusive, low-stock |
| ShopSection   | tools, mixed states                                                         |
| BuyDialog     | open, pending, error                                                        |
| BalancePill   | normal, zero, loading                                                       |
| ShopClosed    | default                                                                     |
| ProfileCard   | guest, linked google, linked discord                                        |
| LinkCta       | default, pending, error                                                     |
| HistoryList   | rows, empty, loading, error                                                 |
| StatsGrid     | normal, zeros                                                               |
| InventoryGrid | starter only, full                                                          |
| HillScene     | Light, Dark, reduced motion, 360 px                                         |
| HomeModes     | with streak, without streak                                                 |

Light, Dark and a narrow viewport run through the existing Storybook theme toolbar.

## Tests

| Layer     | What                                                                                     |
| --------- | ---------------------------------------------------------------------------------------- |
| Unit      | `itemState` priority table, `groupByKind` order, `canAfford`, `afterBalance`, `streakOf` |
| Component | ItemCard buttons per state; BuyDialog keeps one key on retry and a new key on reopen     |
| E2E       | R9.3 flows against fixture adapters, axe on `/`, `/shop`, `/profile`                     |

## Backend dependencies

None block the first pass. Weishen's `cosmetics.*` and `profile.me` routes replace the fixture adapters at task F8. Questions P1 to P3 in the requirements carry defaults.
