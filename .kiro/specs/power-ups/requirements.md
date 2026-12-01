# Requirements: power-ups

## Introduction

Power-ups are one-use aids that players redeem with points (S17, S63, S68). This spec owns the power-up list, prices, held stock, the daily use limit and the daily free grant from cosmetics (A35). It also owns the live redeem rules, the signed room proof and the data behind the "Dug with help" mark (S64).

Related specs, each owning one side:

- [daily-dig](../daily-dig/requirements.md): the round reducer events for pause and restart, the power-up button on the round screen and where the "Dug with help" mark shows.
- [ghost-rooms](../ghost-rooms/requirements.md) and [room-settings-and-rules](../room-settings-and-rules/requirements.md): the Holder's power-up button and the room rules text.
- [room-realtime-do](../room-realtime-do/requirements.md): proof verification and the fuse reset inside the Room Durable Object.
- [sponsor-and-cosmetics](../sponsor-and-cosmetics/requirements.md): cosmetics that grant a free power-up each day.
- [shop-and-profile](../shop-and-profile/requirements.md): power-up cards in the shop, held counts on the profile and the shared `RedeemDialog`.
- [fe-be-contract](../fe-be-contract/requirements.md): adds the `powerups.*` routes of this spec to `routeContract`.
- [admin-console](../admin-console/requirements.md): the screen where staff edit power-up prices and switch power-ups off.
- [platform](../platform/requirements.md): the points ledger and its `LEDGER_REASONS` list, which gains `powerup_purchase` and `powerup_refund`.

Owners (A20): Weishen builds the routes, tables and the void route. Zhong Yan builds the power-up button, the effect views and the Durable Object check.

## Glossary

- **Power_Up**: a one-use aid with an id, a name, a price in points and a set of allowed modes.
- **Reference_Peek**: the power-up with id `peek`. It shows real Quick, Draw! doodles of the rarest class in the current theme.
- **Depth_Hint**: the power-up with id `hint`. It shows the depth tier of every class in the current theme.
- **Extra_Time**: the power-up with id `extra_time`. It adds 10 s to a practice round.
- **Mode**: where a power-up is used: `ranked` (the day's ranked Daily run), `practice` (an unranked Daily round) or `room` (a room turn).
- **Held_Stock**: the number of units of one power-up a player owns, bought ahead in the shop.
- **Free_Grant**: one free use per day of a power-up, given by an owned cosmetic that names it.
- **Power_Up_Ledger**: an append-only table of held-stock changes, one row per buy, use or refund.
- **Use_Record**: the row that records one power-up use with its mode, context and how it was paid.
- **Purchase_Proof**: a short-lived token that the app signs and the Room Durable Object verifies before it resets the fuse.
- **Proof_Secret**: the server-only secret `POWERUP_PROOF_SECRET`, shared with the Worker as a binding.
- **Linked_Player**: a player with a linked Google or Discord account (A4).
- **Redeem**: to spend points, a held unit or a Free_Grant on a Power_Up. Player copy says "Redeem", never "Buy" (S68).
- **RedeemDialog**: the shared modal of shop-and-profile that confirms every points spend.
- **Daily_Uses**: the player's Use_Records on the current UTC day that are not voided, in every Mode and however paid.

## Requirements

### Requirement 1: Power-up list and prices

**User story:** As a player, I want a short list of clear power-ups with fixed prices, so that I know what my points buy.

#### Acceptance criteria

1. THE system SHALL offer exactly three Power_Ups: Reference_Peek (`peek`), Depth_Hint (`hint`) and Extra_Time (`extra_time`).
2. THE seed prices SHALL be 150 points for `peek`, 100 for `hint` and 50 for `extra_time`, stored as integers (A35).
3. THE `peek` and `hint` Power_Ups SHALL be allowed in `ranked`, `practice` and `room`; `extra_time` SHALL be allowed in `practice` only.
4. THE id, name, allowed modes and effect of each Power_Up SHALL live in code; THE price and an `enabled` switch SHALL live in the `power_ups` table.
5. WHEN staff change a price or the `enabled` switch, THE next `powerups.list` SHALL return the new value, and past Use_Records SHALL keep their price.
6. WHILE a Power_Up is disabled, THE system SHALL leave it out of `powerups.list` offers, and `powerups.buy` and `powerups.use` SHALL refuse it with `power_up_not_allowed`.
7. THE `powerups.list` route SHALL return the caller's balance, the uses left today (`POWERUP_DAILY_USES_MAX` minus Daily_Uses) and, per Power_Up, its id, name, price, modes, Held_Stock and unused Free_Grants for today.
8. IF staff set the price of a Power_Up allowed in `ranked` or `room` at or below `POWER_UP_PRICE_FLOOR`, the Moonstone depth of 70, THEN THE server SHALL refuse the update with `BAD_REQUEST` and change nothing (A35).

### Requirement 2: Redeeming ahead and Held_Stock

**User story:** As a Linked_Player, I want to redeem power-ups in the shop before I play, so that I am ready mid-round.

#### Acceptance criteria

1. WHEN a Linked_Player calls `powerups.buy`, THE server SHALL, in one transaction, debit the price with reason `powerup_purchase` and append a `+1` Power_Up_Ledger row with reason `buy`.
2. IF the balance is below the price, THEN THE server SHALL refuse with `insufficient_points` and write nothing.
3. IF the caller is a guest, THEN THE server SHALL refuse with `link_required` and write nothing (A4).
4. WHEN `powerups.buy` repeats an idempotency key of the same player, THE server SHALL return the first result and charge once.
5. THE Held_Stock of a player SHALL equal the sum of that player's Power_Up_Ledger deltas for that Power_Up.
6. THE database SHALL reject any update or delete on the Power_Up_Ledger, including from the server role.
7. FOR ALL sequences of buys, uses and refunds, THE points balance and every Held_Stock SHALL stay at or above zero.
8. THE `powerups.buy` and `powerups.use` routes SHALL share the `shop` rate-limit class of 20 calls an hour per user.
9. IF the player's Held_Stock of the Power_Up is already `POWERUP_HELD_MAX` (10), THEN `powerups.buy` SHALL refuse with `held_limit` and write nothing (A35).
10. A refund of a held unit SHALL restore it even when Held_Stock is at `POWERUP_HELD_MAX`.

### Requirement 3: Daily Free_Grant from cosmetics

**User story:** As a player who owns a cosmetic with a power-up perk, I want my free power-up each day, so that the cosmetic does something for me.

#### Acceptance criteria

1. THE cosmetic catalogue SHALL carry a nullable `grantsPowerUp` field holding a Power_Up id (sponsor-and-cosmetics, catalogue).
2. WHILE a player owns a cosmetic with `grantsPowerUp` set, not revoked or suspended, THE server SHALL give one Free_Grant of that Power_Up per UTC day.
3. THE Free_Grant SHALL need no equip; ownership is enough.
4. AN unused Free_Grant SHALL lapse at 00:00 UTC and SHALL NOT add to Held_Stock.
5. THE server SHALL derive unused Free_Grants from owned cosmetics and today's Use_Records, with no scheduled job and no ledger row for the grant itself.
6. WHEN a player owns two cosmetics that grant the same Power_Up, THE server SHALL give two Free_Grants of it that day.

### Requirement 4: Using a power-up

**User story:** As a player, I want one tap to redeem a power-up, paid the cheapest way I have, so that I do not manage stock by hand.

#### Acceptance criteria

1. WHEN a Linked_Player calls `powerups.use`, THE server SHALL pay with a Free_Grant first, then one unit of Held_Stock, then points at the current price.
2. THE server SHALL write the Use_Record and its payment in one transaction: a `-1` Power_Up_Ledger row, a `powerup_purchase` debit, or nothing for a Free_Grant.
3. IF no Free_Grant, no Held_Stock and too few points remain, THEN THE server SHALL refuse with `insufficient_points` and write nothing.
4. IF the Power_Up is not allowed in the Mode, THEN THE server SHALL refuse with `power_up_not_allowed` and write nothing.
5. IF the caller is a guest, THEN THE server SHALL refuse with `link_required` and write nothing.
6. IF the player already has a Use_Record for the same ranked date and round, THEN THE server SHALL refuse with `power_up_limit` (A29).
7. IF the player already has a Use_Record for the same room code and turn id, THEN THE server SHALL refuse with `power_up_limit` (A29).
8. IF a ranked context names a past or future date, or an already submitted round, THEN THE server SHALL refuse with `round_closed`.
9. WHEN `powerups.use` repeats an idempotency key of the same player, THE server SHALL return the first result, including the same proof, and pay once.
10. THE `powerups.use` output SHALL hold the balance, the Held_Stock, the payment kind (`free`, `held` or `points`) and, for `room` only, a Purchase_Proof.
11. FOR `practice`, THE server SHALL keep no per-round limit, and THE client SHALL allow one use per practice round.
12. IF the player already has `POWERUP_DAILY_USES_MAX` (3) Daily_Uses, THEN THE server SHALL refuse with `power_up_daily_limit` and write nothing (A35).
13. A use paid with a Free_Grant SHALL count toward Daily_Uses, and a voided Use_Record SHALL not.

### Requirement 5: Live redeem in the Daily

**User story:** As a Daily player, I want to grab a power-up mid-round without losing time, so that redeeming never costs me the round.

#### Acceptance criteria

1. WHEN the player picks a power-up in a Daily round, THE client SHALL open the `RedeemDialog` with the name, the effect line and the cost the server will take: the price in points, today's Free_Grant or one held unit.
2. WHILE the dialog is open, THE round timer SHALL be paused (daily-dig, round reducer).
3. WHEN `powerups.use` succeeds, THE dialog SHALL close with the confirmation "Redeemed <name>", THE round timer SHALL restart at the full `ROUND_MS` of 30 s, or `ROUND_MS + EXTRA_TIME_MS` for Extra_Time, and THE effect SHALL show at once.
4. WHEN the player cancels the dialog, THE round timer SHALL resume from where it paused and nothing SHALL be charged.
5. IF `powerups.use` fails, THEN THE dialog SHALL stay open with a plain message, and the timer SHALL stay paused until a retry or cancel.
6. WHILE a Daily round already has a power-up, THE power-up button SHALL read "Used" and be disabled (A29).
7. WHILE the player is a guest, THE power-up button SHALL be disabled and read "Link your account to use power-ups", because linking leaves the page.
8. THE dialog SHALL be keyboard operable, trap focus, close on Escape as a cancel, and return focus to the power-up button.
9. WHILE the player has no uses left today, THE power-up button SHALL be disabled and read "No power-ups left today".

### Requirement 6: Live redeem in rooms

**User story:** As the Holder in a room, I want to redeem a power-up during my turn, so that I get a fresh fuse and help with my drawing.

#### Acceptance criteria

1. WHEN the Holder picks a power-up during their turn, THE client SHALL open the `RedeemDialog` of Requirement 5.1 while the fuse keeps running.
2. WHEN the Holder presses Redeem, THE client SHALL call `powerups.use` with the room code and turn id, then send the Purchase_Proof in a `power_up` message.
3. WHEN the Room Durable Object accepts the proof, IT SHALL reset the fuse to that turn's full fuse length and tell every player who used which Power_Up (room-realtime-do).
4. WHEN the Room Durable Object accepts the proof, THE Holder's client SHALL show the effect. Every client SHALL show the notice "<handle> used <name>", such as "Mo used Peek".
5. IF the Room Durable Object rejects a proof for any reason except `malformed`, `bad_signature` or `replayed`, THEN IT SHALL call the app's void route, and THE app SHALL refund the payment once. Those three reasons SHALL refund nothing.
6. THE refund SHALL match the payment: a `powerup_refund` points credit, a `+1` Power_Up_Ledger row with reason `refund`, or a freed Free_Grant.
7. WHEN the fuse pops while the dialog is open, THE client SHALL close the dialog and call nothing.
8. THE watchers SHALL see no power-up button.
9. WHILE the Holder is a guest, THE power-up button SHALL be disabled and read "Link your account to use power-ups".
10. WHILE the Holder has no uses left today, THE power-up button SHALL be disabled and read "No power-ups left today".

### Requirement 7: Purchase_Proof

**User story:** As the owner, I want the Room Durable Object to trust a purchase without reading Postgres, so that rooms stay fast and cheat-proof.

#### Acceptance criteria

1. THE Purchase_Proof SHALL bind the user id, room code, turn id, Power_Up id, issue time, expiry time and a random 128-bit nonce.
2. THE app SHALL sign the proof with HMAC-SHA256 under the Proof_Secret, and THE Proof_Secret SHALL be distinct from `WORKER_SECRET`.
3. THE expiry SHALL be `POWERUP_PROOF_TTL_MS` (30 000 ms) after the issue time.
4. THE Room Durable Object SHALL accept a proof only when all hold: the signature verifies in constant time, it has not expired, and its user id is the sender.
5. THE Room Durable Object SHALL also require that the room code is its own, the turn id is current, the sender is the Holder and the turn has no power-up yet.
6. THE Room Durable Object SHALL keep every accepted nonce until its expiry and SHALL reject a proof whose nonce it has seen.
7. THE Room Durable Object SHALL reject a proof longer than `POWERUP_PROOF_MAX_CHARS` (512) before any other check.
8. THE sign, encode, decode and verify functions SHALL live once in the contract package and take the HMAC key as an argument.
9. THE system SHALL never log a Purchase_Proof or the Proof_Secret.

### Requirement 8: Reference_Peek content

**User story:** As a player stuck on a theme, I want to see how real people drew the rarest answer, so that I can draw it well enough for the CNN.

#### Acceptance criteria

1. THE Reference_Peek SHALL show the doodles of the class with the highest tier in the current theme, with ties broken by the theme's class order.
2. IN a room, THE Reference_Peek SHALL pick the highest-tier class that is not a tombstone in the match (S13).
3. THE Reference_Peek SHALL name the class and show `PEEK_DOODLES_PER_CLASS` (6) doodles of it.
4. THE doodles SHALL come from the Quick, Draw! simplified dataset, use only drawings with `recognized: true`, and be stored as simplified strokes in one JSON file per class under `public/peek/`.
5. THE peek panel SHALL show the credit "Doodles from Quick, Draw! by Google, CC BY 4.0" with links to the dataset and the licence.
6. THE doodle files SHALL come from an offline selection script that the app never imports.
7. THE team SHALL review every selected doodle on a contact sheet before commit and SHALL drop any that holds text, a symbol or anything rude.
8. THE client SHALL fetch a peek file only when a Reference_Peek is used. IF the fetch fails, THEN the panel SHALL show a plain error with Retry.
9. THE peek panel SHALL stay open until the player closes it or the round or turn ends, and SHALL never cover the canvas on phones.

### Requirement 9: Depth_Hint and Extra_Time effects

**User story:** As a player, I want each power-up to do one clear thing, so that I can choose the right one.

#### Acceptance criteria

1. WHEN a Depth_Hint is used, THE client SHALL show the depth tier name and metres next to every class of the current theme, deepest first.
2. IN a room, THE Depth_Hint SHALL mark tombstoned classes as used.
3. WHEN an Extra_Time is used in a practice round, THE round SHALL restart at `ROUND_MS + EXTRA_TIME_MS` (40 s) instead of `ROUND_MS`.
4. THE effects SHALL change no tier, no depth, no points rule and no recognition result.

### Requirement 10: "Dug with help" mark data

**User story:** As a Daily player, I want to see which runs used help, so that the comparison stays fair.

#### Acceptance criteria

1. THE `daily.summary` output SHALL carry `assisted: boolean` and, for each round, `powerUp`, the Power_Up id used in that round or null.
2. THE `daily.history` output SHALL carry `assisted: boolean` per date.
3. A ranked run SHALL be `assisted` when the player has at least one Use_Record of Mode `ranked` for that date that is not voided.
4. THE `assisted` value SHALL come from Use_Records only, and practice uses SHALL never mark a run.
5. THE daily-dig spec SHALL decide where the mark shows; this spec defines only the data.

### Requirement 11: Ownership and privacy

1. THE server SHALL filter every Held_Stock read, Use_Record read and use by `ctx.ownerId`.
2. THE tests SHALL prove that one player cannot read, use or refund another player's power-ups.
3. THE `power_ups`, `power_up_ledger` and `power_up_uses` tables SHALL have row-level security on with no public policy.

### Requirement 12: Testing

1. THE db tests SHALL prove the balance never goes below zero under concurrent `powerups.buy` and `powerups.use` calls.
2. THE db tests SHALL prove a repeated idempotency key charges once for `powerups.buy` and for `powerups.use`.
3. THE db tests SHALL cover the payment order: Free_Grant, then Held_Stock, then points.
4. THE unit tests SHALL prove that the verifier rejects an expired proof, a proof with a changed field, a replayed nonce and a proof over the length cap.
5. THE db tests SHALL prove the void route refunds once for a repeated nonce and refunds nothing for an unknown nonce.
6. THE property test SHALL prove that encode then decode returns the same claims for any valid claims.
7. THE property test SHALL prove, for every class of every theme in the prompt data, that its `TIER_METRES` value is below the seed price of every Power_Up allowed in `ranked`. It SHALL also prove that `floor((100 + TIER_ROOM_BONUS) / ROOM_POINTS_RATE)` of its tier plus `ROOM_WIN_BONUS` (at most 30 + 25 = 55) is below the seed price of every Power_Up allowed in `room`. So a power-up never pays for itself, even when it decides the match (A35).
8. THE db tests SHALL prove `held_limit` at 10 held units and `power_up_daily_limit` on the fourth use of a day, with a Free_Grant use counted and a voided use not counted.

## Out of scope

- Selling points for money. Points are never sold on their own (S17).
- Power-ups that change tiers, depth or the CNN result.
- Stacking more than one power-up in a round or turn (A29).
- Gifting or trading power-ups between players.

## Open questions

| #   | Question                                                                                                         | Default used here                                           |
| --- | ---------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| PU2 | When a Daily player cancels the dialog, does the timer resume or restart?                                        | It resumes from where it paused.                            |
| PU3 | Does a Free_Grant need the cosmetic equipped, or only owned?                                                     | Owned is enough.                                            |
| PU4 | Do unused Free_Grants carry over to the next day?                                                                | No. They lapse at 00:00 UTC.                                |
| PU6 | Are the peek doodles shown to watchers in a room?                                                                | No. Watchers see a line naming the player and the Power_Up. |
| PU7 | Is a room payment refunded when the proof never reaches the Room Durable Object, for example after a closed tab? | No. Only a proof the Durable Object rejects is refunded.    |
