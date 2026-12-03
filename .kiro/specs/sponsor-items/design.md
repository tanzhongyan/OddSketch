# Sponsor items: design

## Data

- `packages/shared/contract/api/sponsor.ts`: `SPONSOR_TIER_IDS = ["usd-2","usd-4","usd-10"]`; `sponsorTierViewSchema` replaces `cosmetic` with `items: { cosmetic, owned }[]`; `sponsorCheckoutInputSchema` gains `cosmeticId`.
- `src/server/payments/products.ts`: three USD products, amountMinor 200/400/1000.
- `src/features/cosmetics/sponsor-tiers.ts`: `cosmeticIds: string[]` per tier, bonus 200/500/1500.
- `orders`: new nullable column `cosmetic_id varchar(64)` (the picked item); provider metadata also carries it. Entitlement (`src/features/cosmetics/server/entitlement.ts`) grants and revokes `order.cosmeticId`, falling back to the tier's first item for old orders.
- One new migration: add `orders.cosmetic_id`; update `cosmetics.sponsor_tier` and `orders.product_key` SGD -> USD; insert the 7 new cosmetics. The squashed 0000/0001 files are not edited.

## UI

- `src/features/sponsor/components/tier-card.tsx`: item tiles, picked state, Owned state, Start label with item name.
- `src/features/shop/item-copy.ts`: `usd-4` -> "USD 4".

## Clash

- `item-copy.ts` and shop sponsor cards are in the shop-rarity plan, so this runs on that worker after shop-rarity and profile-cosmetics.
