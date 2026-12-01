# Design: Shop and Profile (frontend)

Requirements: `.kiro/specs/shop-and-profile/requirements.md`. Style: Crayon World, `docs/design/DESIGN.md`.

## Layout of code

```text
src/features/shop/
  index.ts                  pure and port exports; UI exports below "// UI exports"
  ports.ts                  ShopPort, ProfilePort
  view-model.ts             itemState, itemAction, filterItems, sortItems, equippedOf, withEquipped, withPurchase, lookOf
  filters.ts                parseFilters, filtersToSearch
  fixtures.ts               fixture adapters with the scenario switch
  components/
    shop-client.tsx         filters, grid, Try it on, dialogs
    shop-filters.tsx        Kind_Filter chips and Rarity_Filter toggles
    item-card.tsx           cosmetic Card with Try on and its action
    offer-card.tsx          power-up Card
    try-it-on.tsx           preview panel
    buy-dialog.tsx          confirm dialog for cosmetics and Offers
    link-dialog.tsx, shop-closed.tsx, status-region.tsx, item-art.tsx, rarity-tag.tsx
src/features/profile/
  view-model.ts             streakOf, statsOf, ownedByKind
  components/
    profile-client.tsx      card, link card, stats, history, inventory, power-ups
    inventory-grid.tsx      owned cosmetics with Equip
    power-up-stock.tsx      held counts and free uses
src/app/shop/page.tsx       server component, reads the flag
src/app/profile/page.tsx
```

Deleted: `components/sponsor-card.tsx` (sponsor items are Cards now), the `BuyBar` in `try-it-on.tsx` (every Card has its action), and the `COPY` table in `item-copy.ts` (copy comes from `description`). `sponsorTierLabel` stays.

## Ports

```ts
interface ShopPort {
  list(): Promise<CosmeticsListOutput>; // cosmetics.list
  buy(input: {
    cosmeticId: string;
    idempotencyKey: string;
  }): Promise<{ balance: number; item: InventoryItem }>;
  equip(cosmeticId: string): Promise<{ equipped: Equipped }>;
  powerUps(): Promise<PowerUpsListOutput>; // powerups.list
  buyPowerUp(input: {
    powerUpId: PowerUpId;
    idempotencyKey: string;
  }): Promise<{ balance: number; held: number }>;
}
interface ProfilePort {
  me(): Promise<Profile>;
  history(limit: number): Promise<DailyHistory>;
  streak(): Promise<number>;
}
```

Types come from `packages/shared/contract`. fe-be-contract swaps the fixture adapters for tRPC adapters with no change to components. The fixture scenario switch (`ok`, `guest`, `insufficient_points`, `sold_out`, `not_for_sale`, `already_owned`, `link_required`, `slow`, `empty`, `error`) is read from `?scenario=` only outside production.

## Filters

`parseFilters(search)` returns `{ kind: "all" | CosmeticKind | "power-up", rarities: Rarity[] }`; unknown values fall back to All and none. `filtersToSearch` writes them back with `router.replace`, so the back button does not step through filter clicks. `filterItems` keeps:

- kind All: every cosmetic and, when `rarities` is empty, every Offer;
- kind Power-ups: Offers only, rarities ignored;
- a cosmetic kind: that kind, narrowed by `rarities` when any is picked.

`sortItems` orders by kind (tools, characters, pens, frames, then Offers), then rarity (common, rare, epic, limited, unobtainable), then price, then name.

## Card states

`itemState(item, context)` returns the first matching row, top to bottom. `itemAction` maps it to the button.

| State       | Rule                                  | Button or text                           | Calls              |
| ----------- | ------------------------------------- | ---------------------------------------- | ------------------ |
| `revoked`   | owned and revoked                     | text "Refunded"                          | none               |
| `suspended` | owned and suspended                   | text "On hold"                           | none               |
| `equipped`  | owned, id equals equipped of its kind | text "Equipped"                          | none               |
| `owned`     | owned                                 | Equip                                    | `cosmetics.equip`  |
| `sponsor`   | obtain `sponsor`                      | Sponsor (gold)                           | link to `/sponsor` |
| `request`   | obtain `request`                      | text "Request prize"                     | none               |
| `event`     | obtain `event`                        | text "Event only"                        | none               |
| `ended`     | `saleState` is `ended`                | text "Ended"                             | none               |
| `sold-out`  | `saleState` is `sold_out`             | text "Sold out"                          | none               |
| `guest-buy` | for sale and viewer is a guest        | Buy for N pts                            | link dialog        |
| `too-poor`  | for sale, price over balance          | Need N more points (focusable, explains) | none               |
| `buyable`   | for sale, price within balance        | Buy for N pts                            | confirm dialog     |

`saleState` is imported from `~/features/cosmetics` (sponsor-and-cosmetics) so the card and the server agree. An Offer uses only `guest-buy`, `too-poor` and `buyable`; it is never owned, so it can always be bought again.

## Card layout

A Card is a `StickerCard`: art (pixelated, 4:3 well), name, rarity tag, description, optional notes ("N left", "Ends 31 Jan", "Free Peek every day"), then the action row. The art and name form one Try on button with the accessible name "Try on <name>". The action button sits below it. Sponsor Cards get the gold border and a sparkle that stops under reduced motion. Grid: two columns on phones, `repeat(auto-fill, minmax(168px, 1fr))` from 700 px.

## Buy flow

1. Buy opens `BuyDialog` with name, price, "Balance after: N", Cancel and Confirm.
2. The dialog makes one `crypto.randomUUID()` on open; Confirm sends it, a retry reuses it, a reopen makes a new one.
3. On success the query data is patched: balance, inventory or held count, and stock minus one when numeric. The status region announces "Bought <name>".
4. On an app code the page refetches, closes the dialog and toasts: `insufficient_points` "Not enough points", `sold_out` "Someone got the last one", `not_for_sale` "This one is no longer for sale", `already_owned` "You already have this"; `link_required` opens the link dialog. A network error keeps the dialog open with an inline message.

## Profile

Two columns from `lg`, one on phones, in this order: profile card, link card (guests), stats, power-ups, history, inventory. `ownedByKind` groups owned cosmetics by kind in the shop's sort order. The inventory reuses the shop's `ItemCard` with the action row only (no price). History rows show an "Assisted" tag when `assisted` is true (power-ups, Requirement 10).

## States

| Region       | Loading                   | Empty                               | Error                      | Ready  |
| ------------ | ------------------------- | ----------------------------------- | -------------------------- | ------ |
| Shop grid    | six skeleton cards        | "Nothing here. Try another filter." | message and Retry          | cards  |
| Offers       | skeleton cards            | hidden                              | message and Retry          | cards  |
| Balance      | "..."                     | 0                                   | hidden, grid still shows   | number |
| Buy dialog   | Confirm spinner, disabled | n/a                                 | inline message, stays open | closes |
| Profile card | skeleton                  | n/a                                 | message and Retry          | card   |
| History      | three skeleton rows       | "Nothing dug yet" and a link        | message and Retry          | rows   |
| Inventory    | skeleton                  | starter items are always present    | message and Retry          | grid   |
| Power-ups    | skeleton                  | "No power-ups yet" and a shop link  | message and Retry          | list   |
| Shop closed  | n/a                       | "Shop is closed for now"            | n/a                        | n/a    |

## Stories

| Component     | Stories                                                                                                                                      |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| ItemCard      | buyable, too-poor, guest, owned, equipped, revoked, on hold, sponsor, request, event, sold out, ended, limited with stock, grants a power-up |
| OfferCard     | buyable, too-poor, guest, held, free today                                                                                                   |
| ShopFilters   | All, Frames, Limited and Epic, Power-ups                                                                                                     |
| TryItOn       | cosmetic, Offer, phone collapsed                                                                                                             |
| BuyDialog     | cosmetic, Offer, pending, error                                                                                                              |
| ShopClient    | All, filtered, empty filter, loading, error                                                                                                  |
| InventoryGrid | starter only, full, with refunded                                                                                                            |
| PowerUpStock  | none, held, free today                                                                                                                       |
| ProfileClient | guest, linked                                                                                                                                |

## Tests

| Layer | What                                                                                                                               |
| ----- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Unit  | `itemState` priority, `itemAction` labels, `filterItems` per kind and rarity, `sortItems`, `parseFilters` fallbacks, `ownedByKind` |
| E2E   | `e2e/shop-profile.spec.ts`: the flows of Requirements 9.3 and 9.4                                                                  |
