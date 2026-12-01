# Requirements: Shop and Profile (frontend)

## Introduction

This spec covers two player screens: the shop at `/shop` and the profile at `/profile`. The shop sells cosmetics and power-ups for points; the profile shows progress and owned items. The home page belongs to [app-shell-and-comfort](../app-shell-and-comfort/requirements.md).

Data comes from `cosmetics.list`, `cosmetics.buy`, `cosmetics.equip`, `profile.me` and `points.balance` ([sponsor-and-cosmetics](../sponsor-and-cosmetics/requirements.md)), and from `powerups.list` and `powerups.buy` ([power-ups](../power-ups/requirements.md)). Visuals follow `docs/design/DESIGN.md`. Item data is in [the catalogue seed](../sponsor-and-cosmetics/catalogue.md).

Owner: Zhong Yan (`@tanzhongyan`); UI built by Claude Opus 5.5. Backend owner: Weishen (`@weishenl`).

## Glossary

- **Catalogue**: the cosmetics returned by `cosmetics.list`. Kinds are `tool`, `character`, `pen` and `frame`.
- **Limited_Item**: a cosmetic of rarity `limited`, with a stock count and an end date.
- **Offer**: a power-up returned by `powerups.list`, with its price, held count and free uses today.
- **Card**: one item or Offer in the shop grid, with its own action button.
- **Try_It_On**: the preview panel that shows the player's look with a picked cosmetic.
- **Kind_Filter**: All, Tools, Characters, Pens, Frames or Power-ups.
- **Rarity_Filter**: any mix of Common, Rare, Epic, Limited and Unobtainable; none picked means all.
- **Guest**: an anonymous Supabase user. **Linked**: a user with a Google or Discord identity on the same id.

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
7. THE page SHALL show the points balance and update it after a purchase without a reload.

### Requirement 2: Card actions

**User story:** As a player, I want each card to show what I can do with it, so that I never hunt for a side panel.

#### Acceptance criteria

1. EVERY Card SHALL show the image, name, a rarity tag, the one-line description and exactly one action button or status text.
2. THE action SHALL follow the state table in `design.md`, from Buy for N pts to Event only.
3. WHEN a Card is a Limited_Item, IT SHALL show "N left" and "Ends <day month>".
4. WHEN a cosmetic grants a power-up, ITS Card SHALL show "Free <power-up name> every day".
5. WHEN a Card is an Offer, IT SHALL show the price, "You have N" when N is above 0, and "N free today" when above 0.
6. WHEN the player presses Need N more points, THE page SHALL announce the shortfall and call no server route.
7. WHEN the player presses Sponsor, THE page SHALL go to `/sponsor`.
8. THE action button SHALL sit inside the Card, reachable by Tab after the Card's Try on control.

### Requirement 3: Buying

**User story:** As a Linked player, I want to confirm before I spend, so that I never buy by mistake.

#### Acceptance criteria

1. WHEN a Linked player presses Buy, THE page SHALL open a confirm dialog naming the item, its price and the balance after.
2. WHEN the player confirms a cosmetic, THE page SHALL call `cosmetics.buy` with a fresh idempotency key, reused on a retry of the same dialog.
3. WHEN the player confirms an Offer, THE page SHALL call `powerups.buy` the same way and update the held count.
4. WHEN the server answers `insufficient_points`, `sold_out`, `not_for_sale` or `already_owned`, THE page SHALL refetch, close the dialog and show a plain toast for that code.
5. WHEN a Guest presses Buy, THE page SHALL open the link dialog instead, and after linking SHALL return to the same item with the confirm dialog open.
6. WHEN `cosmetics_shop` is off, THE page SHALL show "Shop is closed for now" with a link home and SHALL call no buy route.

### Requirement 4: Try it on

**User story:** As a player, I want to see an item on my doodler before I buy, so that I pick well.

#### Acceptance criteria

1. EVERY cosmetic Card SHALL have a Try on control that shows the item in Try_It_On without buying it.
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
2. THE page SHALL show the balance and the current streak.
3. THE page SHALL show daily history newest first, with date, total metres, layer and an Assisted tag when `assisted` is true.
4. WHEN the history is empty, THE page SHALL show "Nothing dug yet" and a link to `/daily`.
5. THE page SHALL show days played, best depth, room wins and room matches.
6. THE page SHALL list every owned cosmetic grouped by kind, each with Equip, Equipped, Refunded or On hold, and a link to the shop.
7. THE page SHALL list held power-ups with their counts and today's free uses.
8. WHILE the player is a Guest, THE page SHALL show the link card with Google and Discord buttons and a line that room wins are not stored for guests.
9. THE page SHALL show no other player's data.

### Requirement 7: States and data

1. EVERY data region SHALL have loading, empty, error and ready states, and errors SHALL give a plain message and a Retry button.
2. THE UI SHALL read data through `ShopPort` and `ProfilePort` and SHALL NOT import `~/server/**`.
3. THE card copy SHALL come from the Catalogue `description`, never from a client copy table.

### Requirement 8: Accessibility

1. EVERY control SHALL be keyboard reachable with the focus ring from `src/shared/components/crayon/focus.ts`.
2. THE confirm and link dialogs SHALL trap focus, close on Escape and return focus to the control that opened them.
3. Bought, equipped and error changes SHALL be announced through the status region.
4. State SHALL never rely on colour alone; every state is text.
5. Item images SHALL have `alt` equal to the item name.
6. Touch targets SHALL be at least 44 px.

### Requirement 9: Testing

1. THE view-model functions `itemState`, `itemAction`, `filterItems` and `sortItems` SHALL have unit tests.
2. EACH presentational component SHALL have Storybook stories for its states.
3. E2E SHALL cover All as the default, the frames and limited filters, a card buy, the guest link dialog and a power-up buy.
4. E2E SHALL also cover an equip from the profile that survives a reload, the shop flag off, and axe on `/shop` and `/profile`.

## Out of scope

- The sponsor page (sponsor-and-cosmetics) and the home page (app-shell-and-comfort).
- Using power-ups in a round or turn (power-ups, daily-dig, ghost-rooms).
- Selling points. Players never buy points (S17).
- Unlinking an account, deleting a profile, uploaded avatars.

## Open questions

| #   | Question                                                            | Default used here                                                     |
| --- | ------------------------------------------------------------------- | --------------------------------------------------------------------- |
| P1  | Is the streak read from `daily.summary` or a field on `profile.me`? | `daily.summary` of the latest played date; the port hides the change. |
| P2  | Does a guest keep points when linking?                              | Yes, the same user id (spike S3). The page refetches after linking.   |
| P3  | Do ended limited items stay visible in the shop?                    | Yes, as "Ended", until staff retire them.                             |
