# Profile cosmetics row and picker: design

## Files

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

## View model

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

## Slot card (inventory-grid.tsx)

- Built from shop's `ShopCardShell` (with `rarity`), `TryOnTitle` (with onTryOn opening the picker, so the whole art and name are a button), `RarityTag`, description.
- Button: `CrayonButton tone="secondary"` "Change <kind>", `aria-haspopup="dialog"`, full width at the bottom.
- Grid: `grid grid-cols-2 gap-3 min-[700px]:grid-cols-4`.

## Picker (cosmetic-picker.tsx)

- Props: `kind`, `tiles` ({owned, locked}), `pendingId`, `open`, `onOpenChange`, `onEquip(item)`.
- `Dialog` + `DialogContent className="sm:max-w-[560px] max-h-[85svh] overflow-y-auto"`, `DialogTitle`, `DialogDescription`.
- Tile grid: `grid grid-cols-3 gap-2 min-[700px]:grid-cols-4`.
- Owned tile: `<button>`; equipped: `outline-3 outline-brand-purple` + "Equipped"; aria-pressed on the equipped one.
- Locked tile: `<a href="/shop?kind=<kind>">` with `opacity-50`, lock glyph aria-hidden, price label.
- Art: shop `ItemThumb`.

## Tests

- view-model: 4 slots always, starter fallback; owned vs locked split; ended/sold-out/retired hidden; sponsor label; sort order.
- picker: opens with the right title; tap owned calls onEquip once; tap equipped does nothing; locked tile href; close button closes; empty locked section hidden.
- inventory-grid: 4 slots with right button labels; tapping a slot opens its picker.
