# Design: sponsor-and-cosmetics

Requirements: [requirements.md](requirements.md). Seed items: [catalogue.md](catalogue.md). Decisions: S17, S27, S28, S29, S32, S67, S68, A4, A17, A21, A33, A34.

## Layout of code

```text
src/features/cosmetics/
  index.ts                  pure exports
  rules.ts                  catalogueRowSchema, saleState, validateCatalogueWrite
  sponsor-tiers.ts          SPONSOR_TIERS
  server/
    catalogue-seed.ts       the 46 seed rows of catalogue.md
    service.ts              buyCosmetic, equipCosmetic, listFor, upsertCosmetic, retireCosmetic, grantEventItem
    entitlement.ts          the sponsor entitlement hook
    router.ts               cosmetics.*, sponsor.*
    *.db.test.ts
src/features/profile/server/router.ts   profile.me
src/features/sponsor/components/        sponsor page (tasks-frontend.md)
src/app/sponsor/page.tsx
```

The shop UI stays in `src/features/shop` (shop-and-profile). `src/features/points` keeps the ledger.

## Contract changes

fe-be-contract applies these to `packages/shared/contract/api/cosmetics.ts` and the error table.

```ts
export const COSMETIC_RARITIES = ["common", "rare", "epic", "limited", "unobtainable"] as const;
export const COSMETIC_OBTAIN = ["starter", "points", "sponsor", "request", "event"] as const;
export const INVENTORY_SOURCES = ["starter", "shop", "sponsor", "campaign", "event"] as const;

cosmeticSchema = z.strictObject({
  id,
  kind,
  name,
  description: z.string().max(80),
  image: z.string().min(1),
  rarity: z.enum(COSMETIC_RARITIES),
  obtain: z.enum(COSMETIC_OBTAIN),
  pricePoints: z.number().int().min(1).nullable(),
  sponsorTier: z.string().nullable(),
  stock: z.number().int().min(0).nullable(), // remaining; limited only
  endsAt: dateSchema.nullable(), // last UTC day of sale; limited only
  grantsPowerUp: powerUpIdSchema.nullable(),
});
inventoryItemSchema = z.strictObject({
  cosmeticId,
  source,
  equipped,
  revoked,
  suspended: z.boolean(),
});
```

`cosmeticSchema` gets a `superRefine` that applies the field rules of Requirement 1.3 to 1.6, so a fixture that breaks one fails its test.

New app code `not_for_sale` (`CONFLICT`): `cosmetics.buy` for an ended, retired or non-points item.

## Routes

| Route              | Kind     | Level     | Limit   | Input                                  | Output                                        |
| ------------------ | -------- | --------- | ------- | -------------------------------------- | --------------------------------------------- |
| `points.balance`   | query    | protected | `read`  | none                                   | `{ balance }`                                 |
| `cosmetics.list`   | query    | protected | `read`  | none                                   | `{ catalogue, inventory, balance }`           |
| `cosmetics.buy`    | mutation | linked    | `shop`  | `{ cosmeticId, idempotencyKey: uuid }` | `{ balance, item }`                           |
| `cosmetics.equip`  | mutation | protected | `write` | `{ cosmeticId }`                       | `{ equipped }`                                |
| `profile.me`       | query    | protected | `read`  | none                                   | `profileSchema`                               |
| `sponsor.tiers`    | query    | public    | `read`  | none                                   | `{ tiers: SponsorTierView[], open: boolean }` |
| `sponsor.checkout` | mutation | linked    | `shop`  | `{ tier, ageConfirmed: true }`         | `{ url }`                                     |

`SponsorTierView` is `{ tier, priceMinor, currency, cosmetic: Cosmetic, bonusPoints, owned }`; `owned` is false for a caller with no session. `sponsor.checkout` refuses `already_owned` when the caller holds a paid Order for the tier. Its input schema takes `ageConfirmed: z.literal(true)`, so a call without the tick fails `BAD_REQUEST` before any Order exists (S67). The admin routes that call `upsertCosmetic`, `retireCosmetic` and `grantEventItem` are named in admin-console.

## Tables

```text
cosmetics
  id              varchar(64) primary key
  kind            varchar(16) not null
  name            varchar(40) not null
  description     varchar(80) not null
  image           varchar(200) not null
  rarity          varchar(16) not null
  obtain          varchar(16) not null
  price_points    integer null check (price_points > 0)
  sponsor_tier    varchar(16) null
  stock           integer null check (stock >= 0)
  ends_at         date null
  grants_power_up varchar(16) null
  retired_at      timestamptz null
  check: price_points is not null exactly when obtain = 'points'
  check: stock and ends_at are not null exactly when rarity = 'limited'
  check: sponsor_tier is not null exactly when obtain = 'sponsor'
  check: rarity = 'unobtainable' exactly when obtain in ('sponsor', 'request', 'event')

inventory                       one row per owned cosmetic
  cosmetic_id     varchar(64) not null references cosmetics(id)
  source          varchar(16) not null
  order_id        uuid null
  revoked_at      timestamptz null
  suspended_at    timestamptz null
  unique (player_id, cosmetic_id)

player_equipped
  player_id       uuid not null
  kind            varchar(16) not null
  cosmetic_id     varchar(64) not null
  primary key (player_id, kind)
```

The table checks back the Zod rules, so a bad staff write fails twice over. RLS is on with no public policy for all three. New ledger reasons for the platform `LEDGER_REASONS`: `sponsor_bonus` and `sponsor_bonus_revoke`.

## Sale state

`saleState(item, today)` is pure and shared by the server and the shop view model:

| State          | Rule                              |
| -------------- | --------------------------------- |
| `retired`      | `retired_at` is set               |
| `not_for_sale` | `obtain` is not `points`          |
| `ended`        | `ends_at` is before `today` (UTC) |
| `sold_out`     | `stock` is 0                      |
| `on_sale`      | otherwise                         |

## Redeem

`buyCosmetic(tx, { playerId, cosmeticId, idempotencyKey, today })`:

1. Lock the player row. Return the stored result when `points_ledger (player, 'shop_purchase', key)` exists.
2. Lock the `cosmetics` row `for update`. Map `saleState` to `not_for_sale` or `sold_out`.
3. Refuse `already_owned` when an Inventory_Row exists.
4. `spendPoints` with reason `shop_purchase` and ref key the idempotency key; it refuses `insufficient_points`.
5. Take one from a numeric stock and insert the Inventory_Row with source `shop`.

Locking the cosmetic row serialises redeems of one Limited_Item, so the stock never goes below zero.

## Earning and caps

`src/features/points/server/sources.ts` holds the registry. `earnPlayPoints` is exported from `~/features/points`, and every play credit calls it instead of `earnPoints`.

| Point_Source   | Cap_Group | Group cap                     | Amount comes from                                                      |
| -------------- | --------- | ----------------------------- | ---------------------------------------------------------------------- |
| `daily`        | `daily`   | none                          | metres of the round (daily-dig)                                        |
| `daily_streak` | `daily`   | none                          | 50 on every 7th streak day (daily-dig)                                 |
| `room_answer`  | `room`    | `ROOM_POINTS_DAILY_MAX` (300) | final in-match points / `ROOM_POINTS_RATE`, rounded down (ghost-rooms) |
| `room_win`     | `room`    | `ROOM_POINTS_DAILY_MAX` (300) | `ROOM_WIN_BONUS` (25) for the winner (ghost-rooms)                     |
| `ad_approved`  | `request` | none                          | the Request's entry points, at most 200 (ad-bounties)                  |
| `ad_place`     | `request` | none                          | the place's points, at most 500 (ad-bounties)                          |
| `ad_vote`      | `vote`    | `VOTE_POINTS_DAILY_MAX` (40)  | `VOTE_POINTS` (2) per counted vote (ad-bounties)                       |

```ts
earnPlayPoints(tx, { playerId, source, amount, refKey }): Promise<{ credited: number }>;
```

1. Lock the player row `for update`.
2. When a row exists for `(player, source, refKey)`, return its delta, so a retry credits nothing new.
3. Read the group's points today and all Play_Points today with `pointsEarnedOn`.
4. `credited = min(amount, groupCap - group, DAILY_POINTS_CAP - all)`, floored at 0.
5. Call `earnPoints` when `credited > 0`.

The caps and rates come from the contract economy module (fe-be-contract), so the app, tests and any screen read one copy. A player who meets a cap still keeps the round, match or vote; only the credit shrinks. Sponsor bonus rows, refunds, `admin_adjust` and `guest_merge` never call `earnPlayPoints` and count toward no cap.

## Sponsor tiers and entitlement

```ts
export const SPONSOR_TIERS = [
  { tier: "sgd-5", productKey: "sponsor_sgd_5", cosmeticId: "gold-sticker-pack", bonusPoints: 500 },
  { tier: "sgd-15", productKey: "sponsor_sgd_15", cosmeticId: "goldie", bonusPoints: 1500 },
  { tier: "sgd-50", productKey: "sponsor_sgd_50", cosmeticId: "golden-spoon", bonusPoints: 5000 },
] as const;
```

Prices live in the payments Product catalogue by `productKey` (payments-provider-port). The entitlement hook acts in the webhook's transaction:

| Event          | Inventory_Row                        | Points                                                                                                     |
| -------------- | ------------------------------------ | ---------------------------------------------------------------------------------------------------------- |
| paid           | insert, source `sponsor`, `order_id` | `+bonusPoints`, reason `sponsor_bonus`, ref key order id                                                   |
| full refund    | set `revoked_at`, re-equip starter   | `-min(bonusPoints, balance)`, reason `sponsor_bonus_revoke`, ref key order id; no row when the amount is 0 |
| dispute opened | set `suspended_at`, re-equip starter | none                                                                                                       |
| dispute won    | clear `suspended_at`                 | none                                                                                                       |
| dispute lost   | as full refund                       | as full refund                                                                                             |
| partial refund | none                                 | none                                                                                                       |

The ledger's unique `(player, reason, ref_key)` makes a repeated event a no-op.

## Staff edits

`validateCatalogueWrite(before, after, ownerCount)` is pure. It applies the Requirement 1 rules, refuses a kind or Obtain change when `ownerCount > 0`, and checks the id slug `^[a-z0-9-]{1,64}$`. `upsertCosmetic` and `retireCosmetic` run it, write the row and append the audit row in one transaction. Image upload and storage are admin-console's; the catalogue stores the resulting path.

## Seed

`scripts/seed.ts` calls `seedCatalogue(db)`, which inserts the rows of `catalogue-seed.ts` with `on conflict do nothing`. The seed module mirrors [catalogue.md](catalogue.md); a unit test checks 46 rows, unique ids and the Requirement 1 rules.

## Frontend

The shop and profile are in shop-and-profile. The sponsor page is in [tasks-frontend.md](tasks-frontend.md). Page copy comes from `DESIGN.md` section 4, with one added line: "Bonus points buy the same things as points you earn."

## From sponsor-items

### Data

- `packages/shared/contract/api/sponsor.ts`: `SPONSOR_TIER_IDS = ["usd-2","usd-4","usd-10"]`; `sponsorTierViewSchema` replaces `cosmetic` with `items: { cosmetic, owned }[]`; `sponsorCheckoutInputSchema` gains `cosmeticId`.
- `src/server/payments/products.ts`: three USD products, amountMinor 200/400/1000.
- `src/features/cosmetics/sponsor-tiers.ts`: `cosmeticIds: string[]` per tier, bonus 200/500/1500.
- `orders`: new nullable column `cosmetic_id varchar(64)` (the picked item); provider metadata also carries it. Entitlement (`src/features/cosmetics/server/entitlement.ts`) grants and revokes `order.cosmeticId`, falling back to the tier's first item for old orders.
- One new migration: add `orders.cosmetic_id`; update `cosmetics.sponsor_tier` and `orders.product_key` SGD -> USD; insert the 7 new cosmetics. The squashed 0000/0001 files are not edited.

### UI

- `src/features/sponsor/components/tier-card.tsx`: item tiles, picked state, Owned state, Start label with item name.
- `src/features/shop/item-copy.ts`: `usd-4` -> "USD 4".

### Clash

- `item-copy.ts` and shop sponsor cards are in the shop-rarity plan, so this runs on that worker after shop-rarity and profile-cosmetics.
