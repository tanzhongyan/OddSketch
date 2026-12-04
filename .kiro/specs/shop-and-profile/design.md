# Design: Shop and Profile (frontend)

Requirements: `.kiro/specs/shop-and-profile/requirements.md`. Style: Crayon World, `DESIGN.md`.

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
    link-dialog.tsx, shop-closed.tsx, status-region.tsx, item-art.tsx, rarity-tag.tsx
src/features/profile/
  view-model.ts             streakOf, statsOf, ownedByKind
  components/
    profile-client.tsx      card, link card, stats, history, inventory, power-ups
    inventory-grid.tsx      owned cosmetics with Equip
    power-up-stock.tsx      held counts and free uses
src/app/shop/page.tsx       server component, reads the flag
src/app/profile/page.tsx
src/shared/components/crayon/
  redeem-dialog.tsx         RedeemDialog, shared by the shop, power-ups, daily-dig and ghost-rooms
  redeem-dialog.stories.tsx
  redeem-dialog.test.tsx    title per Cost, too poor, pending, error
```

Sponsor items are Cards, points go through the RedeemDialog, every Card has its action and copy comes from `description`, so the shop has no `sponsor-card.tsx`, no `buy-dialog.tsx`, no `BuyBar` and no `COPY` table; F5 deletes them. `sponsorTierLabel` stays.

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

Types come from `packages/shared/contract`. fe-be-contract swaps the fixture adapters for tRPC adapters with no change to components. The fixture scenario switch (`ok`, `guest`, `insufficient_points`, `sold_out`, `not_for_sale`, `already_owned`, `held_limit`, `link_required`, `slow`, `empty`, `error`) is read from `?scenario=` only outside production.

## Filters

`parseFilters(search)` returns `{ kind: "all" | CosmeticKind | "power-up", rarities: Rarity[] }`; unknown values fall back to All and none. `filtersToSearch` writes them back with `router.replace`, so the back button does not step through filter clicks. `filterItems` keeps:

- kind All: every cosmetic and, when `rarities` is empty, every Offer;
- kind Power-ups: Offers only, rarities ignored;
- a cosmetic kind: that kind, narrowed by `rarities` when any is picked.

`sortItems` orders by kind (tools, characters, pens, frames, then Offers), then rarity (common, rare, epic, limited, unobtainable), then price, then name.

## Card states

`itemState(item, context)` returns the first matching row, top to bottom. `itemAction` maps it to the button.

| State          | Rule                                  | Button or text                           | Calls              |
| -------------- | ------------------------------------- | ---------------------------------------- | ------------------ |
| `revoked`      | owned and revoked                     | text "Refunded"                          | none               |
| `suspended`    | owned and suspended                   | text "On hold"                           | none               |
| `equipped`     | owned, id equals equipped of its kind | text "Equipped"                          | none               |
| `owned`        | owned                                 | Equip                                    | `cosmetics.equip`  |
| `sponsor`      | obtain `sponsor`                      | Sponsor (gold)                           | link to `/sponsor` |
| `request`      | obtain `request`                      | text "Request prize"                     | none               |
| `event`        | obtain `event`                        | text "Event only"                        | none               |
| `ended`        | `saleState` is `ended`                | text "Ended"                             | none               |
| `sold-out`     | `saleState` is `sold_out`             | text "Sold out"                          | none               |
| `guest-redeem` | for sale and viewer is a guest        | Redeem for N pts                         | link dialog        |
| `held-max`     | Offer with held at `POWERUP_HELD_MAX` | text "You hold the most"                 | none               |
| `too-poor`     | for sale, price over balance          | Need N more points (focusable, explains) | none               |
| `redeemable`   | for sale, price within balance        | Redeem for N pts                         | RedeemDialog       |

`saleState` is imported from `~/features/cosmetics` (sponsor-and-cosmetics) so the card and the server agree. An Offer uses only `guest-redeem`, `held-max`, `too-poor` and `redeemable`; it is never owned, so it can be redeemed again until the player holds `POWERUP_HELD_MAX`.

## Card layout

A Card is a `StickerCard`: art (pixelated, 4:3 well), name, rarity tag, description, optional notes ("N left", "Ends 31 Jan", "Free Peek every day"), then the action row. The art and name form one Try on button with the accessible name "Try on <name>". The action button sits below it. Sponsor Cards get the gold border and a sparkle that stops under reduced motion. Grid: two columns on phones, `repeat(auto-fill, minmax(168px, 1fr))` from 700 px.

## Redeem flow

1. Redeem on a Card opens the `RedeemDialog` with `cost: { kind: "points", price }`, the item name as `reward` and its description as `detail`.
2. The shop makes one `crypto.randomUUID()` on open; Redeem sends it, a retry reuses it, a reopen makes a new one.
3. On success the query data is patched: balance, inventory or held count, and stock minus one when numeric. The dialog closes and the status region announces "Redeemed <name>".
4. On an app code the page refetches, closes the dialog and toasts: `insufficient_points` "Not enough points", `sold_out` "Someone got the last one", `not_for_sale` "This one is no longer for sale", `already_owned` "You already have this", `held_limit` "You already hold 10 of these"; `link_required` opens the link dialog. A network error keeps the dialog open with an inline message.

## RedeemDialog

```ts
type RedeemCost =
  | { kind: "points"; price: number }
  | { kind: "free" }
  | { kind: "held"; held: number };

interface RedeemDialogProps {
  open: boolean;
  reward: string; // "Peek", "Washi Tape"
  detail: string; // effect line or catalogue description
  cost: RedeemCost;
  balance: number;
  status: "idle" | "pending" | "error";
  error?: string;
  placement?: "center" | "sheet"; // sheet: bottom sheet under 700 px
  onRedeem(): void;
  onCancel(): void;
}
export function redeemTitle(reward: string, cost: RedeemCost): string;
```

| Cost     | Title                         | Body                                          |
| -------- | ----------------------------- | --------------------------------------------- |
| `points` | Redeem 150 points for Peek?   | detail, "Balance after: N"                    |
| `free`   | Redeem today's free Peek?     | detail                                        |
| `held`   | Redeem 1 of your 3 held Peek? | detail                                        |
| too poor | as `points`                   | detail, "Need N more points"; Redeem disabled |

- Built on the `Dialog` primitive in `src/shared/components/ui/dialog.tsx`, with crayon styling from `src/shared/components/crayon/`.
- Buttons: Redeem (`draw` tone) and Cancel (`secondary`). Pending reads "Redeeming..." with both disabled.
- The dialog holds no idempotency key and calls no route. Each caller owns its key, its route and its error policy: the shop closes and toasts on an app code; power-ups keeps the dialog open with the message.
- `redeemTitle` is pure and unit tested. A copy test reads the shop and power-up copy and fails on "Buy".
- `placement="sheet"` is for the room Holder, so the Fuse_Balloon stays in view on phones.

## Profile

Two columns from `lg`, one on phones, in this order: profile card, link card (guests), stats, power-ups, history, inventory. `ownedByKind` groups owned cosmetics by kind in the shop's sort order. The inventory reuses the shop's `ItemCard` with the action row only (no price). History rows show an "Assisted" tag when `assisted` is true (power-ups, Requirement 10).

## States

| Region       | Loading                  | Empty                               | Error                      | Ready  |
| ------------ | ------------------------ | ----------------------------------- | -------------------------- | ------ |
| Shop grid    | six skeleton cards       | "Nothing here. Try another filter." | message and Retry          | cards  |
| Offers       | skeleton cards           | hidden                              | message and Retry          | cards  |
| Balance      | "..."                    | 0                                   | hidden, grid still shows   | number |
| RedeemDialog | "Redeeming...", disabled | n/a                                 | inline message, stays open | closes |
| Profile card | skeleton                 | n/a                                 | message and Retry          | card   |
| History      | three skeleton rows      | "Nothing dug yet" and a link        | message and Retry          | rows   |
| Inventory    | skeleton                 | starter items are always present    | message and Retry          | grid   |
| Power-ups    | skeleton                 | "No power-ups yet" and a shop link  | message and Retry          | list   |
| Shop closed  | n/a                      | "Shop is closed for now"            | n/a                        | n/a    |

## Stories

| Component     | Stories                                                                                                                                         |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| ItemCard      | redeemable, too-poor, guest, owned, equipped, revoked, on hold, sponsor, request, event, sold out, ended, limited with stock, grants a power-up |
| OfferCard     | redeemable, too-poor, guest, held, held at the cap, free today                                                                                  |
| ShopFilters   | All, Frames, Limited and Epic, Power-ups                                                                                                        |
| TryItOn       | cosmetic, Offer, phone collapsed                                                                                                                |
| RedeemDialog  | points, free today, held, too poor, pending, error, sheet on a phone                                                                            |
| ShopClient    | All, filtered, empty filter, loading, error                                                                                                     |
| InventoryGrid | starter only, full, with refunded                                                                                                               |
| PowerUpStock  | none, held, free today                                                                                                                          |
| ProfileClient | guest, linked                                                                                                                                   |

## Tests

| Layer | What                                                                                                                                                                       |
| ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unit  | `itemState` priority, `itemAction` labels, `filterItems` per kind and rarity, `sortItems`, `parseFilters` fallbacks, `ownedByKind`, `redeemTitle`, the no-"Buy" copy check |
| E2E   | `e2e/shop-profile.spec.ts`: the flows of Requirements 9.3 and 9.4                                                                                                          |

## From profile-cosmetics

### Files

| File                                                        | Change                                                                         |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------ |
| src/features/profile/view-model.ts                          | new pure `slotsOf()` and `pickerOf()`                                          |
| src/features/profile/view-model.test.ts                     | tests for both                                                                 |
| src/features/profile/components/inventory-grid.tsx          | becomes the 4-slot row; keeps its name and export                              |
| src/features/profile/components/inventory-grid.stories.tsx  | update stories                                                                 |
| src/features/profile/components/cosmetic-picker.tsx         | NEW: the picker dialog                                                         |
| src/features/profile/components/cosmetic-picker.test.tsx    | NEW                                                                            |
| src/features/profile/components/cosmetic-picker.stories.tsx | NEW                                                                            |
| src/features/profile/components/profile-client.tsx          | pass catalogue, equipped, picker state                                         |
| src/features/shop/index.ts                                  | export `RarityTag` and `ShopCardShell` if not exported yet (export lines only) |

Read only, not edited: shop item-card.tsx, rarity-tag.tsx, ui/dialog.tsx.
Runs after the shop-rarity task commits, so the rarity edge classes exist.

### View model

```ts
export interface Slot {
  kind: CosmeticKind;
  label: string;
  item: Cosmetic;
  starter: boolean;
}
export function slotsOf(catalogue, inventory, equipped): Slot[]; // always 4, COSMETIC_KINDS order; item = lookOf result
export interface PickerTile {
  item: Cosmetic;
  owned: boolean;
  equipped: boolean;
  priceLabel: string | null;
}
export function pickerOf(
  kind,
  catalogue,
  inventory,
  equipped,
  today,
): { owned: PickerTile[]; locked: PickerTile[] };
```

- owned: catalogue items in inventory of that kind, not revoked/suspended, shop sort order.
- locked: not owned, that kind, `saleState(item, today) === "on-sale"` (or `obtain === "sponsor"`), shop sort order. priceLabel "1,100 pts" or "Sponsor".
- Use the existing `lookOf`, `sortItems`, `saleState`; write no copy of them.

### Slot card (inventory-grid.tsx)

- Built from shop's `ShopCardShell` (with `rarity`), `TryOnTitle` (with onTryOn opening the picker, so the whole art and name are a button), `RarityTag`, description.
- Button: `CrayonButton tone="secondary"` "Change <kind>", `aria-haspopup="dialog"`, full width at the bottom.
- Grid: `grid grid-cols-2 gap-3 min-[700px]:grid-cols-4`.

### Picker (cosmetic-picker.tsx)

- Props: `kind`, `tiles` ({owned, locked}), `pendingId`, `open`, `onOpenChange`, `onEquip(item)`.
- `Dialog` + `DialogContent className="sm:max-w-[560px] max-h-[85svh] overflow-y-auto"`, `DialogTitle`, `DialogDescription`.
- Tile grid: `grid grid-cols-3 gap-2 min-[700px]:grid-cols-4`.
- Owned tile: `<button>`; equipped: `outline-3 outline-brand-purple` + "Equipped"; aria-pressed on the equipped one.
- Locked tile: `<a href="/shop?kind=<kind>">` with `opacity-50`, lock glyph aria-hidden, price label.
- Art: shop `ItemThumb`.

### Tests

- view-model: 4 slots always, starter fallback; owned vs locked split; ended/sold-out/retired hidden; sponsor label; sort order.
- picker: opens with the right title; tap owned calls onEquip once; tap equipped does nothing; locked tile href; close button closes; empty locked section hidden.
- inventory-grid: 4 slots with right button labels; tapping a slot opens its picker.
