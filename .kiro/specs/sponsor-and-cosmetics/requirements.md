# Requirements: sponsor-and-cosmetics

## Introduction

Points buy cosmetics and power-ups (S17). Nothing in the app pays out money, gift cards or physical goods. This spec defines the cosmetics catalogue, rarity levels, redeeming points for cosmetics, and limited stock and end dates. It also defines how play earns points and the daily caps (S29, A21, A33, A34), and the sponsor page (S32, S67). Redeeming points and sponsoring with money are separate flows (S68). The shop and the sponsor page sit behind feature flags (S28).

Related specs:

- [shop-and-profile](../shop-and-profile/requirements.md): the shop and profile screens.
- [power-ups](../power-ups/requirements.md): power-up prices, use, and the daily free power-up a cosmetic grants.
- [payments-provider-port](../payments-provider-port/requirements.md): checkout, refunds, disputes and the entitlement hooks.
- [feature-flags](../feature-flags/requirements.md): the `cosmetics_shop` and `sponsor_page` switches.
- [admin-console](../admin-console/requirements.md): the screens where staff edit the catalogue.
- [admin-access](../admin-access/requirements.md): the audit log every admin write goes to.
- [adblock-monetisation](../adblock-monetisation/requirements.md): the house card that links to the sponsor page.
- [ad-bounties](../ad-bounties/requirements.md): Request prizes (A32).
- [platform](../platform/requirements.md): the points ledger and its `LEDGER_REASONS`.

The seed items are listed in [catalogue.md](catalogue.md). Animation briefs and sprite sizes are in `docs/design/cosmetics.md`.

Owners (A20): Weishen builds the tables, routes and entitlement hook. Zhong Yan builds the sponsor page.

## Glossary

- **Cosmetic**: a purely visual item of kind `tool`, `character`, `pen` or `frame`.
- **Rarity**: one of `common`, `rare`, `epic`, `limited` or `unobtainable`.
- **Obtain**: how a player gets a Cosmetic: `starter`, `points`, `sponsor`, `request` or `event`.
- **Limited_Item**: a Cosmetic of rarity `limited`, sold for points with a stock count and an end date.
- **Starter_Set**: Wobble Spade, Blobby, Plain Crayon and Doodle Box, owned and equipped by every player.
- **Catalogue**: the `cosmetics` table.
- **Inventory_Row**: a row that links a player to an owned Cosmetic, with its source, order id, revoked time and suspended time.
- **Sponsor_Tier**: a one-off real-money payment level that grants one exclusive Cosmetic and Bonus_Points.
- **Bonus_Points**: points credited with a Sponsor_Tier purchase, with ledger reason `sponsor_bonus`.
- **Point_Source**: a first-party play source of points, named by its ledger reason, with a cap group.
- **Cap_Group**: one or more Point_Sources that share a daily cap.
- **Play_Points**: points credited from any Point_Source.
- **Linked_Player**: a player with a linked Google or Discord account. **Guest**: a Supabase anonymous user.
- **Ledger**: the append-only points ledger of the platform spec.

## Requirements

### Requirement 1: Catalogue

**User story:** As a player, I want a varied set of cosmetics, so that points have a purpose.

#### Acceptance criteria

1. EACH Cosmetic SHALL have an id, kind, name, one-line description, image path, Rarity and Obtain.
2. EACH Cosmetic SHALL have a nullable price, Sponsor_Tier, stock, end date, `grantsPowerUp` and retired time.
3. THE price SHALL be a positive integer exactly when Obtain is `points`, and null otherwise.
4. THE stock and end date SHALL be set exactly when Rarity is `limited`.
5. THE Sponsor_Tier SHALL be set exactly when Obtain is `sponsor`.
6. THE Rarity SHALL be `unobtainable` exactly when Obtain is `sponsor`, `request` or `event`.
7. THE seed script SHALL insert the 46 items of [catalogue.md](catalogue.md), add only missing ids and never overwrite a row.
8. A Cosmetic SHALL change only how a tool, character, pen or frame looks and sounds, and SHALL change no tier, depth, score or recognition result.
9. A Cosmetic with `grantsPowerUp` set SHALL give its owner one free use of that power-up each UTC day (power-ups, Requirement 3).
10. THE Catalogue SHALL use only original art and fictional names, and SHALL avoid the names and look-alikes of A13.
11. THE server SHALL give every player an Inventory_Row with source `starter` for each Starter_Set item, equipped.
12. THE `cosmetics.list` route SHALL return every item that is not retired, plus retired items the caller owns.

### Requirement 2: Limited items

**User story:** As a player, I want rare drops that run out, so that owning one means something.

#### Acceptance criteria

1. THE shop SHALL show a Limited_Item's remaining stock and its end date.
2. WHEN a purchase takes the last unit, THE stock SHALL read 0 and THE item SHALL be sold out.
3. WHILE the current UTC date is after a Limited_Item's end date, THE item SHALL be ended and no one SHALL buy it.
4. A sold-out or ended item SHALL stay in the Catalogue and in every owner's inventory (S27).
5. FOR ALL concurrent purchases of one Limited_Item, THE number sold SHALL never exceed its starting stock.

### Requirement 3: Redeeming points for a cosmetic

**User story:** As a Linked_Player, I want to redeem points for a cosmetic, so that my play shows.

#### Acceptance criteria

1. WHEN a Linked_Player redeems points for a Cosmetic through `cosmetics.buy`, THE server SHALL, in one transaction, debit the price with reason `shop_purchase`, take one from a numeric stock and add an Inventory_Row.
2. IF the balance is below the price, THEN THE server SHALL refuse with `insufficient_points` and change nothing.
3. IF the stock is 0, THEN THE server SHALL refuse with `sold_out` and change nothing.
4. IF the item is ended, retired or not of Obtain `points`, THEN THE server SHALL refuse with `not_for_sale` and change nothing.
5. IF the player already owns the item, THEN THE server SHALL refuse with `already_owned` and change nothing.
6. IF the caller is a Guest, THEN THE server SHALL refuse with `link_required` (A4).
7. THE server SHALL limit shop redeems to 20 an hour per user, shared with power-up redeems.
8. WHEN a request repeats an idempotency key of the same player, THE server SHALL return the first result and charge once.
9. THE Ledger balance SHALL never be negative.
10. THE app SHALL offer no way to turn points into money, gift cards or physical goods (S17).

### Requirement 4: Equipping and showing

**User story:** As a player, I want to wear what I own, so that other players see it.

#### Acceptance criteria

1. THE server SHALL let a player equip one Cosmetic per kind, and only one with an Inventory_Row that is neither revoked nor suspended.
2. THE room screens SHALL show the equipped character and pen, the daily dig the equipped tool, and the profile the equipped frame.
3. WHEN an Inventory_Row is revoked or suspended, THE server SHALL equip the Starter_Set item of that kind in the same transaction.
4. WHILE `cosmetics_shop` is off, THE player SHALL still equip owned Cosmetics.

### Requirement 5: Earning points

**User story:** As a player, I want points from playing, so that I never need to pay to use the shop.

#### Acceptance criteria

1. THE app SHALL hold the Point_Source registry in code, and every play credit SHALL go through `earnPlayPoints` with a registered Point_Source.
2. IF a credit names no registered Point_Source, THEN THE server SHALL refuse it.
3. THE registry SHALL hold `daily`, `daily_streak`, `room_answer`, `room_win`, `ad_approved`, `ad_place` and `ad_vote`, each in the Cap_Group of the design.
4. THE server SHALL cap the `room` Cap_Group (`room_answer`, `room_win`) at `ROOM_POINTS_DAILY_MAX` (300) and the `vote` Cap_Group (`ad_vote`) at `VOTE_POINTS_DAILY_MAX` (40) per player per UTC day (A33, A34).
5. THE server SHALL cap one player's Play_Points per UTC day at `DAILY_POINTS_CAP`, default 1000 (A21).
6. WHEN a credit would pass a cap, THE server SHALL credit only the part up to the lowest remaining cap, and credit nothing when no room is left.
7. Bonus_Points, refunds and `guest_merge` rows SHALL not count toward any cap.
8. THE app SHALL integrate no survey, offerwall or mini-game provider (S29).
9. FOR ALL sequences of credits, redeems and refunds, THE balance SHALL equal the sum of the player's Ledger rows and stay at or above zero.
10. FOR ALL sequences of play credits on one UTC day, THE Play_Points credited SHALL never pass `DAILY_POINTS_CAP`, and each Cap_Group SHALL never pass its own cap.

### Requirement 6: Sponsor page and tiers

**User story:** As a supporter, I want to back the project and get something shiny, so that my support shows.

#### Acceptance criteria

1. WHILE `sponsor_page` is on, THE page at `/sponsor` SHALL show each Sponsor_Tier with its price, its exclusive Cosmetic's name, kind and image, its Bonus_Points and a start button.
2. THE system SHALL offer three one-off Sponsor_Tiers, priced in integer minor units in the payments Product catalogue: `sgd-5` (500), `sgd-15` (1500) and `sgd-50` (5000).
3. THE tiers SHALL grant: `sgd-5` Gold Sticker Pack and 500 Bonus_Points; `sgd-15` Goldie and 1500; `sgd-50` The Golden Spoon and 5000.
4. WHEN a Linked_Player presses start with the age checkbox ticked, THE server SHALL create a checkout through the payment port and send the player to the hosted page.
5. IF the caller is a Guest, THEN THE page SHALL ask the player to link an account first, and THE server SHALL create no Order.
6. WHEN an Order is paid, THE entitlement hook SHALL, in one transaction, add a `sponsor` Inventory_Row and credit the Bonus_Points with reason `sponsor_bonus`.
7. THE server SHALL allow one paid Order per Sponsor_Tier per account, and THE page SHALL show "Owned" on a tier the player already has.
8. THE page SHALL state that sponsor items are for looks only and that Bonus_Points buy the same things as earned points.
9. WHILE `sponsor_page` is off, THE page SHALL show "Sponsoring is closed for now" with a link home, and THE server SHALL create no checkout.
10. THE page SHALL pass the axe check at 375 px and 1440 px in Light and Dark.
11. THE page SHALL show one checkbox above the tiers, "I am 18 or older, or a parent or guardian agrees to this purchase", unticked on every visit (S67).
12. WHILE the checkbox is unticked, EVERY start button SHALL be disabled, and the page SHALL say why next to the checkbox.
13. THE `sponsor.checkout` input SHALL carry `ageConfirmed: true`. IF it is missing or false, THEN THE server SHALL refuse with `BAD_REQUEST` and create no Order.
14. THE sponsor page SHALL use the payment provider's hosted checkout and SHALL NOT open the `RedeemDialog`, because sponsoring is a real-money payment (S68).

### Requirement 7: Refunds and disputes

**User story:** As the owner, I want refunds to take back what the payment gave, so that the shop stays honest.

#### Acceptance criteria

1. WHEN an Order is fully refunded, THE entitlement hook SHALL revoke the tier's Inventory_Row and take back the unspent Bonus_Points in one transaction.
2. THE unspent Bonus_Points SHALL be the smaller of the tier's Bonus_Points and the balance, debited with reason `sponsor_bonus_revoke`.
3. Items and power-ups bought with Bonus_Points before the refund SHALL stay with the player.
4. WHEN a dispute opens, THE entitlement hook SHALL mark the Inventory_Row suspended, hide the Cosmetic from public views and leave the points unchanged.
5. WHEN a dispute closes as won, THE entitlement hook SHALL clear the suspension; WHEN it closes as lost, THE hook SHALL act as for a full refund.
6. WHEN a partial refund arrives, THE entitlement hook SHALL keep the item and the points.
7. WHEN a refund event repeats, THE hook SHALL revoke and debit once.

### Requirement 8: Catalogue editing by staff

**User story:** As staff, I want to add and tune items in the console, so that drops do not need a deploy.

#### Acceptance criteria

1. THE admin console SHALL let staff create an item, edit its name, description, image, price, Rarity, stock, end date and `grantsPowerUp`, and retire it.
2. THE server SHALL validate every staff write against the rules of Requirement 1 and refuse an invalid one with `BAD_REQUEST`.
3. WHEN a price changes, THE change SHALL apply to later purchases only.
4. WHILE any Inventory_Row exists for an item, THE server SHALL refuse a change of its kind or Obtain, and SHALL refuse to delete it.
5. WHEN staff retire an item, THE shop SHALL stop listing it for players who do not own it, and owners SHALL keep it.
6. WHEN staff grant an `event` item to a player, THE server SHALL create an Inventory_Row with source `event`.
7. THE server SHALL write every catalogue change and event grant to the admin audit log in the same transaction (admin-access).
8. An item id SHALL be a lower-case slug of at most 64 characters and SHALL never be reused.

### Requirement 9: Request prizes

1. THE prize of a Doodle Request SHALL name a Cosmetic of Obtain `request`.
2. WHEN a Request closes, THE server SHALL create an Inventory_Row with source `campaign` for each top-3 winner, with no Ledger charge (A32).
3. THE app SHALL hold no claim form, shipping address field or fulfilment queue.

### Requirement 10: Ownership and privacy

1. THE server SHALL filter every inventory and equip query by `ctx.ownerId`.
2. THE tests SHALL prove that one player cannot read, equip or spend against another player's Inventory_Row.
3. THE `inventory` and `cosmetics` tables SHALL have row-level security on with no public policy.

### Requirement 11: Testing

1. THE db tests SHALL cover `insufficient_points`, `sold_out`, `not_for_sale` for an ended item, `already_owned`, `link_required` and a repeated idempotency key.
2. THE db tests SHALL prove that concurrent buys never oversell a Limited_Item and never drive the balance below zero.
3. THE db tests SHALL prove that a refund revokes the item, takes back at most the balance, and runs once for a repeated event.
4. THE db tests SHALL prove that a staff write breaking a rule of Requirement 1 is refused and leaves no audit row.

## Out of scope

- Selling points on their own. Points come only with a sponsor item (S17).
- Subscriptions and recurring payments.
- Player uploads of cosmetic art.

## Open questions

| #   | Question                                          | Default used here                                                                                                                                                        |
| --- | ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| SC1 | What does a refund do to unspent Bonus_Points?    | Take back the smaller of the bonus and the balance; never go negative.                                                                                                   |
| SC3 | Are the tier prices right?                        | SGD 5, 15 and 50, one-off (A17).                                                                                                                                         |
| SC4 | Are the limited stock counts and end dates right? | As in [catalogue.md](catalogue.md); the Halloween three (Candy Corn Pick, Jack O'Lil, Moonbeam Chalk) end on 2027-10-31, the next Halloween; the rest end on 2027-01-31. |
| SC5 | Does a dispute freeze the Bonus_Points?           | No. Only the item is suspended; a lost dispute then acts as a refund.                                                                                                    |
