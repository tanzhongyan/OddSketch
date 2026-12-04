# Requirements: Shop and Profile (frontend)

## Introduction

This spec covers two player screens: the shop at `/shop` and the profile at `/profile`. In the shop, players redeem points for cosmetics and power-ups; the profile shows progress and owned items. This spec also builds the shared `RedeemDialog` that every points spend uses (S68). The home page belongs to [app-shell-and-comfort](../app-shell-and-comfort/requirements.md).

Data comes from `cosmetics.list`, `cosmetics.buy`, `cosmetics.equip`, `profile.me` and `points.balance` ([sponsor-and-cosmetics](../sponsor/requirements.md)), and from `powerups.list` and `powerups.buy` ([power-ups](../power-ups/requirements.md)). Visuals follow `DESIGN.md`. Item data is in [the catalogue seed](../sponsor/catalogue.md).

Owner: Zhong Yan (`@tanzhongyan`); UI built by Claude Opus 5.5. Backend owner: Weishen (`@weishenl`).

## Glossary

- **Catalogue**: the cosmetics returned by `cosmetics.list`. Kinds are `tool`, `character`, `pen` and `frame`.
- **Limited_Item**: a cosmetic of rarity `limited`, with a stock count and an end date.
- **Offer**: a power-up returned by `powerups.list`, with its price, held count and free uses today.
- **Card**: one item or Offer in the shop grid, with its own action button.
- **Try_It_On**: the preview panel that shows the player's look with a picked cosmetic.
- **Kind_Filter**: All, Tools, Characters, Pens, Frames or Power-ups.
- **Rarity_Filter**: any mix of Common, Rare, Epic, Limited and Unobtainable; none picked means all.
- **Guest**: an anonymous Supabase user. **Linked**: a user with a Google identity on the same id.
- **Redeem**: to spend points on a reward. Player copy says "Redeem" for every points spend, never "Buy" (S68).
- **RedeemDialog**: the shared modal that confirms a points spend, in `src/shared/components/crayon/redeem-dialog.tsx`.
- **Cost**: what a redeem takes: a price in points, today's free grant or one held unit.

## Requirements

### Requirement 1: Shop grid and filters

**User story:** As a player, I want to see everything for sale at once and narrow it down, so that I find what I want fast.

#### Acceptance criteria

1. THE `/shop` page SHALL open on the All Kind_Filter, showing every cosmetic and every Offer in one grid.
2. THE Kind_Filter SHALL offer All, Tools, Characters, Pens, Frames and Power-ups, one at a time.
3. THE Rarity_Filter SHALL offer Common, Rare, Epic, Limited and Unobtainable as toggles, and SHALL hide Offers while any rarity is picked.
4. WHEN the player changes a filter, THE page SHALL write it to the URL as `?kind=` and `?rarity=`, and a reload SHALL restore it.
5. WHEN no item matches the filters, THE grid SHALL show "Nothing here. Try another filter." with a Clear filters button.
6. THE grid SHALL order cards by kind, then by rarity from common to unobtainable, then by price.
7. THE page SHALL show the points balance and update it after a redeem without a reload.

### Requirement 2: Card actions

**User story:** As a player, I want each card to show what I can do with it, so that I never hunt for a side panel.

#### Acceptance criteria

1. EVERY Card SHALL show the image, name, a rarity tag, the one-line description and exactly one action button or status text.
2. THE action SHALL follow the state table in `design.md`, from Redeem for N pts to Event only.
3. WHEN a Card is a Limited_Item, IT SHALL show "N left" and "Ends <day month>".
4. WHEN a cosmetic grants a power-up, ITS Card SHALL show "Free <power-up name> every day".
5. WHEN a Card is an Offer, IT SHALL show the price, "You have N" when N is above 0, and "N free today" when above 0.
6. WHEN the player presses Need N more points, THE page SHALL announce the shortfall and call no server route.
7. WHEN the player presses Sponsor, THE page SHALL go to `/sponsor`.
8. THE action button SHALL sit inside the Card, reachable by Tab after the Card's Try on control.

### Requirement 3: Redeeming

**User story:** As a Linked player, I want to confirm before I spend, so that I never spend points by mistake.

#### Acceptance criteria

1. WHEN a Linked player presses Redeem on a Card, THE page SHALL open the RedeemDialog with the item's name, its price and the balance after.
2. WHEN the player presses Redeem in the dialog for a cosmetic, THE page SHALL call `cosmetics.buy` with a fresh idempotency key, reused on a retry of the same dialog.
3. WHEN the player presses Redeem in the dialog for an Offer, THE page SHALL call `powerups.buy` the same way and update the held count.
4. WHEN the server answers `insufficient_points`, `sold_out`, `not_for_sale`, `already_owned` or `held_limit`, THE page SHALL refetch, close the dialog and show a plain toast for that code.
5. WHEN a Guest presses Redeem, THE page SHALL open the link dialog instead, and after linking SHALL return to the same item with the RedeemDialog open.
6. WHEN `cosmetics_shop` is off, THE page SHALL show "Shop is closed for now" with a link home and SHALL call no redeem route.
7. WHEN a redeem succeeds, THE dialog SHALL close and THE status region SHALL announce "Redeemed <name>".
8. WHILE an Offer's held count is `POWERUP_HELD_MAX` (10), ITS Card SHALL show the text "You hold the most" instead of a Redeem button (A35).

### Requirement 4: Try it on

**User story:** As a player, I want to see an item on my doodler before I redeem it, so that I pick well.

#### Acceptance criteria

1. EVERY cosmetic Card SHALL have a Try on control that shows the item in Try_It_On without redeeming it.
2. Try_It_On SHALL show the equipped look of the other three kinds with the tried item.
3. Try_It_On SHALL show the same action button as the tried item's Card.
4. ON phones, Try_It_On SHALL be a compact panel above the grid that the player can collapse.
5. WHEN an Offer is tried, Try_It_On SHALL show the power-up's effect line instead of a look.

### Requirement 5: Equipping

1. WHEN the player presses Equip, THE page SHALL call `cosmetics.equip`, move the Equipped mark at once and roll it back with a toast on error.
2. A revoked item SHALL read "Refunded" and a suspended item "On hold", both with no Equip button.
3. THE equipped items SHALL show on the profile card, the Daily dig and the room screens with no extra request.
4. A Guest SHALL equip owned items, since `cosmetics.equip` needs only a session.

### Requirement 6: Profile

**User story:** As a player, I want one page with my progress and my things, so that I can see and change what I wear.

#### Acceptance criteria

1. THE `/profile` page SHALL show a profile card with the handle, the equipped frame around the equipped character, and a Guest or Linked tag with the provider name.
2. THE page SHALL show the balance and the current streak: the streak of the latest played date when that date is today or yesterday (UTC), otherwise 0.
3. THE page SHALL show daily history newest first, with date, total metres, layer and an Assisted tag when `assisted` is true.
4. WHEN the history is empty, THE page SHALL show "Nothing dug yet" and a link to `/daily`.
5. THE page SHALL show days played, best depth, room wins and room matches.
6. THE page SHALL list every owned cosmetic grouped by kind, each with Equip, Equipped, Refunded or On hold, and a link to the shop.
7. THE page SHALL list held power-ups with their counts and today's free uses.
8. WHILE the player is a Guest, THE page SHALL show the link card with a Google button and a line that room wins are not stored for guests.
9. THE page SHALL show no other player's data.

### Requirement 7: States and data

1. EVERY data region SHALL have loading, empty, error and ready states, and errors SHALL give a plain message and a Retry button.
2. THE UI SHALL read data through `ShopPort` and `ProfilePort` and SHALL NOT import `~/server/**`.
3. THE card copy SHALL come from the Catalogue `description`, never from a client copy table.

### Requirement 8: Accessibility

1. EVERY control SHALL be keyboard reachable with the focus ring from `src/shared/components/crayon/focus.ts`.
2. THE RedeemDialog and the link dialog SHALL trap focus, close on Escape and return focus to the control that opened them.
3. Redeemed, equipped and error changes SHALL be announced through the status region.
4. State SHALL never rely on colour alone; every state is text.
5. Item images SHALL have `alt` equal to the item name.
6. Touch targets SHALL be at least 44 px.

### Requirement 9: Testing

1. THE view-model functions `itemState`, `itemAction`, `filterItems` and `sortItems` SHALL have unit tests.
2. EACH presentational component SHALL have Storybook stories for its states.
3. E2E SHALL cover All as the default, the frames and limited filters, a card redeem, the guest link dialog and a power-up redeem.
4. E2E SHALL also cover an equip from the profile that survives a reload, the shop flag off, and axe on `/shop` and `/profile`.

### Requirement 10: Shared RedeemDialog

**User story:** As a player, I want every points spend to ask me the same clear question, so that I always know what I give and what I get.

#### Acceptance criteria

1. THE RedeemDialog SHALL live in `src/shared/components/crayon/redeem-dialog.tsx`, import no feature and take plain props.
2. THE shop, the power-ups button in the Daily and the Holder's power-ups button in rooms SHALL use the RedeemDialog for every points spend, and no other confirmation dialog SHALL spend points.
3. FOR a points Cost, THE title SHALL read "Redeem <price> points for <reward>?" and THE body SHALL show "Balance after: <n>".
4. FOR a free-grant Cost, THE title SHALL read "Redeem today's free <reward>?"; FOR a held Cost, it SHALL read "Redeem 1 of your <n> held <reward>?".
5. THE dialog SHALL show the reward's detail line and exactly two buttons, Redeem and Cancel.
6. WHILE the balance is below a points price, THE Redeem button SHALL be disabled and THE dialog SHALL show "Need <n> more points".
7. WHILE a redeem is pending, THE Redeem button SHALL show "Redeeming..." and both buttons SHALL be disabled.
8. WHEN the caller passes an error, THE dialog SHALL stay open, show the message with `role="alert"` and enable Redeem for a retry.
9. WHEN the player presses Cancel or Escape, THE dialog SHALL call `onCancel`, close and return focus to the control that opened it.
10. WITH the `sheet` placement at widths under 700 px, THE dialog SHALL open as a bottom sheet that leaves the top half of the screen in view.
11. Player copy SHALL say "Redeem" for every points spend, and a unit test SHALL fail when shop or power-up copy holds the word "Buy".
12. THE sponsor page SHALL NOT use the RedeemDialog, because sponsoring is a real-money payment (sponsor-and-cosmetics Requirement 6).
13. THE RedeemDialog SHALL pass the axe check at 375 px and 1440 px in Light and Dark, for every Cost and state.

## Out of scope

- The sponsor page (sponsor-and-cosmetics) and the home page (app-shell-and-comfort).
- Using power-ups in a round or turn (power-ups, daily-dig, ghost-rooms).
- Selling points. Players never buy points (S17).
- Unlinking an account, deleting a profile, uploaded avatars.

## Open questions

| #   | Question                                                            | Default used here                                                                                                 |
| --- | ------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| P1  | Is the streak read from `daily.summary` or a field on `profile.me`? | `daily.summary` of the latest played date when it is today or yesterday (UTC), else 0; the port hides the change. |
| P2  | Does a guest keep points when linking?                              | Yes, the same user id (spike S3). The page refetches after linking.                                               |
| P3  | Do ended limited items stay visible in the shop?                    | Yes, as "Ended", until staff retire them.                                                                         |

## From profile-cosmetics

Owner: WeiShen. Status: draft for approval.
Owner's sketch: /Users/sklo/.kiro/crew/uploads/dcb8c438df5c4e138c544593f63ed484_pasted-image-20261203-170546976.png

### Glossary

- Slot: one card in "Your cosmetics" showing the equipped item of one kind.
- Picker: the one popup used to change the item of any kind.
- Locked item: a catalogue item of that kind the player does not own and can still get.

### R1 One row of slots

1. "Your cosmetics" SHALL show exactly 4 slots in this order: Tools, Characters, Pens, Frames, each with its kind label above it.
2. Each slot SHALL show the equipped item's card as today: art, name, rarity or Starter pill, description.
3. Each slot's button SHALL read "Change tool", "Change character", "Change pen" or "Change frame".
4. At 700px and wider the 4 slots SHALL sit in one row. Below 700px they SHALL sit as 2 x 2.
5. A kind with nothing equipped SHALL show its starter item (as `lookOf` does today).
6. The "Open shop" link stays at the top right. No other header button.
7. The old full list of owned items under each kind SHALL be removed (it moves into the picker).

### R2 Opening and closing the picker

1. Tapping the slot's button or anywhere on the slot card SHALL open the picker for that kind.
2. The picker SHALL reuse the shared dialog in src/shared/components/ui/dialog.tsx, with its built-in close button (top right).
3. The picker SHALL close on the close button, the Escape key, or a tap outside it.
4. Focus SHALL move into the picker on open and return to the slot that opened it on close.

### R3 Picker content

1. Title: "Change tool" (or character, pen, frame). Line under it: "Tap one to equip it".
2. Section "Yours": every owned item of that kind, in the shop's sort order.
3. Section "In the shop": locked items of that kind that are on sale today, greyed (50% opacity) with a lock mark and their price ("1,100 pts") or "Sponsor".
4. Ended, sold-out, retired and request/event-only items SHALL not show in "In the shop".
5. WHEN no locked item exists for that kind, THE "In the shop" section SHALL not render.
6. Each tile: small art, name, a 3px rarity edge in the shop's rarity colours; the equipped tile gets a purple ring and the word "Equipped".

### R4 Picking

1. Tapping an owned tile SHALL equip it (same `equip` mutation as today) and keep the picker open; the ring moves to it.
2. While the equip is in flight, that tile SHALL show "Equipping..." and other tiles stay tappable only after it settles.
3. Tapping the already equipped tile SHALL do nothing.
4. Tapping a locked tile SHALL go to /shop?kind=<kind>.
5. Equip errors use today's status region announce.

### R5 Phones and access

1. At 320px: no sideways scroll; the picker is the full width minus 16px each side, 3 tiles per row, scrolls inside if tall.
2. At 700px and wider: picker max width 560px, 4 tiles per row.
3. Tiles are buttons (owned) or links (locked), each at least 44px tall, with an accessible name like "Equip Pointy Pete" or "Get Twirly Drill in the shop".

### Out of scope

- No server, database or shop-page change. No change to the shop's own cards.
