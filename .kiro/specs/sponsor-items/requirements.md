# Sponsor items in USD, pick one per price: requirements

Owner: WeiShen. Status: draft, 2026-12-03. Every screen works from 320px wide; tap targets at least 44px.

## R1 Prices in USD

1. The three sponsor prices SHALL be USD 2, USD 4 and USD 10, with 200, 500 and 1,500 bonus points.
2. Tier ids SHALL be `usd-2`, `usd-4`, `usd-10`; product keys `sponsor_usd_2`, `sponsor_usd_4`, `sponsor_usd_10`; currency `USD` everywhere (checkout, receipts, admin revenue and users pages).
3. Labels SHALL read "USD 2", "USD 4", "USD 10". No SGD SHALL remain in app code, tests, stories, fixtures, e2e or product docs (old migration files and archived specs excepted).
4. Existing rows SHALL be moved by a new migration: `cosmetics.sponsor_tier` and `orders.product_key` from the SGD names to the USD names.

## R2 Pick one item per price

1. Each price SHALL offer several items. The buyer SHALL pick exactly one before checkout.

| Price  | Items                                                                                     |
| ------ | ----------------------------------------------------------------------------------------- |
| USD 2  | Gold Sticker Pack (frame), Gold Leaf Crayon (pen), Cobweb Corner (frame), Bat Trail (pen) |
| USD 4  | Goldie, Sir Coinsworth, Chesty, Count Boo (characters)                                    |
| USD 10 | The Golden Spoon, Reaper Scoop (tools)                                                    |

2. The checkout SHALL carry the picked item. The server SHALL refuse an item that is not in that price's list, or one the buyer already owns.
3. A paid order SHALL grant the picked item and the price's bonus points. A refund SHALL take back that same item, as today.
4. Items the buyer owns SHALL show "Owned" and cannot be picked. When all items of a price are owned, its Start button SHALL be hidden.
5. A guest still gets the link prompt before checkout, as today.

## R3 New items

1. Seven new sponsor cosmetics SHALL be added, rarity `unobtainable`, obtain `sponsor`, each with a crayon-style SVG in `public/cosmetics/` drawn like the existing ones (64x64 view, wobble filter, outline #2a1f3a):

| Id               | Kind      | Name             | Description                                |
| ---------------- | --------- | ---------------- | ------------------------------------------ |
| gold-leaf-crayon | pen       | Gold Leaf Crayon | Gold trail that sparkles                   |
| cobweb-corner    | frame     | Cobweb Corner    | Cobwebs in two corners and a little spider |
| bat-trail        | pen       | Bat Trail        | Tiny bats flutter off the stroke           |
| sir-coinsworth   | character | Sir Coinsworth   | Ghost in a top hat with a gold monocle     |
| chesty           | character | Chesty           | Treasure chest ghost with coins on top     |
| count-boo        | character | Count Boo        | Vampire ghost in a red-lined cape          |
| reaper-scoop     | tool      | Reaper Scoop     | Scythe with a pumpkin knob                 |

2. Each new item SHALL appear in the shop's tall sponsor cards (shop-rarity plan) and on the profile.
3. Pen effects for the two new pens belong to the cosmetics-in-play spec (R3.7).

## R4 Sponsor page

1. Each price card SHALL show its items as small pickable tiles with the rarity border; the picked tile gets a ring. The first unowned item starts picked.
2. The Start button SHALL name the item: "Start USD 4: Count Boo".
3. On phones, tiles wrap in rows of 2.

## Not doing

- More than 3 prices, bundles, or giving several items for one payment.
