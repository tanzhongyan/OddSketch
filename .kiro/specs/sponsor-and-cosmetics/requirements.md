# Requirements Document

## Introduction

Points buy cosmetics and nothing else. Nothing in the app pays out money, gift cards or physical goods. This spec defines the cosmetics catalogue (tools, characters, pens and frames), the points shop, the first-party ways to earn points, and a sponsor page where people support the project and receive an exclusive cosmetic. Both the shop and the sponsor page sit behind feature flags.

Related specs: [payments-provider-port](../payments-provider-port/requirements.md) (checkout, refunds, entitlement hooks), [feature-flags](../feature-flags/requirements.md) (switches), [adblock-monetisation](../adblock-monetisation/requirements.md) (house card that links here), [admin-console](../admin-console/requirements.md) (read-only analytics).

The ledger reasons and `inventory` columns this spec uses are in [platform](../platform/requirements.md). Request rewards are described in [ad-bounties](../ad-bounties/requirements.md), the spec of the Doodle Requests pillar. Item names, looks, prices and sprite sizes are in `docs/design/cosmetics.md`; this spec links that document and does not copy it. The dig animation that uses the equipped tool is in `docs/design/motion-and-strata.md` section 3.

## Glossary

- **Cosmetic**: A purely visual item with a kind of `tool`, `character`, `pen` or `frame`. A tool is a digging implement such as a spade, pickaxe, jackhammer, drill or spoon.
- **Starter_Set**: The four free Cosmetics that every player owns and has equipped from the first visit: Wobble Spade (tool), Blobby (character), Plain Crayon (pen) and Doodle Box (frame).
- **Catalogue**: The `cosmetics` table with id, kind, name, image path, point price, optional sponsor tier and optional stock.
- **Inventory_Row**: A row that links a player to an owned Cosmetic with its source and a revoked time.
- **Point_Source**: An entry in the earn registry with a name, an amount, a daily cap and an on or off state.
- **Sponsor_Tier**: A one-off payment level that grants one exclusive Cosmetic.
- **Linked_Player**: A player with a linked Google or Discord account.
- **Guest**: A Supabase anonymous user.
- **Ledger**: The append-only points ledger of the platform spec.

## Requirements

### Requirement 1: Catalogue

**User Story:** As a player, I want a clear set of cosmetics, so that points have a purpose.

#### Acceptance Criteria

1. THE Catalogue SHALL hold, for each Cosmetic, an id, a kind, a name, an image path under `public/cosmetics/`, a price in integer points or a Sponsor_Tier, and a stock that is a count or null for unlimited.
2. THE Cosmetic SHALL change only how a player's tool, character, pen or frame looks and sounds, and SHALL give no gameplay or scoring advantage and SHALL change no depth, tier or score.
3. THE Catalogue rows SHALL be written by a seed script and migrations, run from the command line, and no player or admin route SHALL write them.
4. THE Catalogue SHALL use only original artwork and fictional names, and SHALL avoid the names and look-alikes listed in decisions A13.
5. THE `public/cosmetics/` images SHALL be committed assets and no player SHALL upload an image.
6. THE Catalogue seed SHALL hold the items of `docs/design/cosmetics.md` by their names there: the Starter_Set, the points shop items (6 tools, 6 characters, 4 pens and 4 frames) at the prices and rarities listed there, the three sponsor exclusives, the three Request rewards (Espresso Auger, Spoke Pick, Suds Scoop) and the three seasonal Halloween items.
7. THE Catalogue SHALL contain only items named in `docs/design/cosmetics.md`.
8. THE server SHALL give every player an Inventory_Row with source `starter` for each Starter_Set item and SHALL equip it, so that a new player has one tool, one character, one pen and one frame equipped.
9. WHILE the date is from October through early November, THE shop SHALL list the seasonal Halloween items, and THE server SHALL keep an owned seasonal item in the inventory after the season ends.

### Requirement 2: Buying with points

**User Story:** As a Linked_Player, I want to spend points on a cosmetic, so that my play shows on my profile.

#### Acceptance Criteria

1. WHEN a Linked_Player buys a Cosmetic with points, THE server SHALL in one database transaction check the balance, check the stock, append a negative Ledger row with reason `shop_purchase`, decrement the stock and create an Inventory_Row.
2. IF the balance is below the price, THEN THE server SHALL refuse with the error code `insufficient_points` and change nothing.
3. IF the stock is zero, THEN THE server SHALL refuse with `sold_out` and change nothing.
4. IF the player already owns the Cosmetic, THEN THE server SHALL refuse with `already_owned` and change nothing.
5. IF the caller is a Guest, THEN THE server SHALL refuse with a link-account error, and the client SHALL show a prompt to link an account.
6. THE server SHALL rate-limit shop purchases to 20 per hour per user.
7. THE server SHALL treat a repeated request with the same idempotency key as the first and charge once.
8. THE Ledger balance SHALL never be negative.
9. THE app SHALL offer no way to convert points to money, gift cards or physical goods.

### Requirement 3: Equipping and showing

**User Story:** As a player, I want to wear what I own, so that other players see it.

#### Acceptance Criteria

1. THE server SHALL let a player equip one Cosmetic per kind and slot, and only a Cosmetic with an Inventory_Row that is not revoked.
2. THE room screens SHALL show the equipped character and pen, THE daily dig SHALL use the equipped tool for every block it breaks and for its break-apart beat at the core, and THE profile SHALL show the equipped frame.
3. WHEN an Inventory_Row is revoked, THE server SHALL unequip that Cosmetic in the same transaction.
4. WHILE `cosmetics_shop` is off, THE player SHALL keep equipping owned Cosmetics (see [feature-flags](../feature-flags/requirements.md)).

### Requirement 4: Earning points from first-party play

**User Story:** As a player, I want points from playing, so that I do not need to pay to unlock the shop.

#### Acceptance Criteria

1. THE app SHALL hold the Point_Source registry in code, and every Ledger credit SHALL name a registered Point_Source.
2. IF a credit names no registered Point_Source, THEN THE server SHALL refuse the credit.
3. THE registry SHALL contain `daily_dig`, `room_answer`, `room_win`, `room_survival`, `ad_vote`, `ad_entry_approved` and `daily_streak`, each with an amount and a daily cap from the daily-dig, room-settings-and-rules and ad-bounties specs.
4. THE server SHALL cap the total points one Linked_Player earns per UTC day across all sources at `DAILY_POINTS_CAP`, default 5000, and SHALL credit only the part up to the cap.
5. THE app SHALL integrate no survey, offerwall or mini-game provider in v1.
6. THE server SHALL write every credit with its source and the source's record id.
7. FOR ALL sequences of credits and purchases, THE Ledger balance SHALL equal the sum of its rows and stay at or above zero.

### Requirement 5: Sponsor page and tiers

**User Story:** As a supporter, I want to back the project and get something unique, so that my support is visible and rewarded.

#### Acceptance Criteria

1. WHILE `sponsor_page` is on, THE sponsor page at `/sponsor` SHALL show each Sponsor_Tier with its price, the name and kind of its exclusive Cosmetic, its image and a one-line description of what it does, and a start button.
2. THE Sponsor_Tier list SHALL hold three one-off tiers, each priced in integer minor units in the Product catalogue of payments-provider-port, with defaults of SGD 5, SGD 15 and SGD 50 (500, 1500 and 5000 minor units).
3. THE three tiers SHALL grant these exclusive Cosmetics: SGD 5 gives Gold Sticker Pack (frame), SGD 15 gives Goldie (character) and SGD 50 gives The Golden Spoon (tool).
4. WHEN a Linked_Player presses start, THE server SHALL create a checkout through the Payment_Port and send the player to the hosted page.
5. IF the caller is a Guest, THEN THE server SHALL ask the player to link an account first and create no Order.
6. WHEN the Order is paid, THE Entitlement_Hook SHALL create an Inventory_Row with source `sponsor` for the tier's exclusive Cosmetic.
7. WHEN the Order is refunded or a dispute is lost, THE Entitlement_Hook SHALL revoke that Inventory_Row.
8. WHEN a dispute opens, THE Entitlement_Hook SHALL mark the Inventory_Row suspended and hide the Cosmetic from public views until the dispute closes.
9. THE exclusive Cosmetic of a Sponsor_Tier SHALL be unavailable for points.
10. THE server SHALL allow one Inventory_Row per tier per account.
11. THE sponsor page SHALL state that sponsoring grants a cosmetic only and carries no gameplay advantage.
12. THE page SHALL pass the axe check at 375 px and 1280 px and use the brand tokens and shared primitives.

### Requirement 6: Request rewards

**User Story:** As the owner, I want Doodle Requests to reward with cosmetics, so that nothing ships and nothing is paid out.

#### Acceptance Criteria

1. THE reward line of a Doodle Request SHALL name a Cosmetic from the Catalogue. The seeded fictional requesters reward Grave Grounds Coffee's Request with Espresso Auger (tool), Bonebreak Bikes' Request with Spoke Pick (tool) and Mothball Laundromat's Request with Suds Scoop (tool).
2. WHEN a Request closes, THE server SHALL create an Inventory_Row with source `campaign` for each winner, with no ledger charge.
3. THE app SHALL hold no claim form, shipping address field or fulfilment queue.

### Requirement 7: Ownership and privacy

**User Story:** As a player, I want my inventory to be mine alone, so that nobody can read or change it.

#### Acceptance Criteria

1. THE server SHALL filter every inventory and equip query by the caller's user id.
2. THE tests SHALL prove that one player cannot read, equip or spend against another player's Inventory_Row.
3. THE `inventory` and `cosmetics` tables SHALL have row-level security on with no public policy, and `inventory` SHALL carry the columns `source`, `order_id`, `revoked_at` and `suspended_at`.

## Open questions

1. Are the points prices of `docs/design/cosmetics.md` right? Recommended default: seed them as written (300 to 3000 points by rarity), with the 3 sponsor exclusives and the 3 Request rewards, and tune after playtests.
2. Are the sponsor tiers right? Recommended default: SGD 5, 15 and 50 as one-off tiers, as in `docs/design/cosmetics.md` section 4.
3. Is `DAILY_POINTS_CAP` of 5000 right? Recommended default: 5000, which is above the 3000 room cap plus the daily dig.
4. May staff edit the Catalogue in the console? Recommended default: no, seed script only, so the console stays read-only.
