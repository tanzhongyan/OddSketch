# Requirements Document

## Introduction

This spec covers the parts of OddSketch that every page shares, plus the home page. It adds sign-in and an account menu to the header, and moves a guest's points and items to an existing player on sign-in (A37). It adds a feedback button on every page and a short rating ask after a session. It adds one shared `AdSlot` for billboard space. It rebuilds the home page with a scribble layer, a village that names every public room, the Doodle Request board and the home billboard slot. It replaces the Dark palette, takes the site URL from env only and rewrites the legal copy with the minimum age (S67).

The look is Crayon World (decision S47): `docs/design/DESIGN.md` and the prototype `docs/design/prototypes/dir-2.html`.

Related specs, by topic:

- [ghost-rooms](../ghost-rooms/requirements.md): Requirement 3, the public room list rules (`roomCardState`, `sortRoomCards`, `useRoomList`, `PUBLIC_ROOMS_MAX`).
- [adblock-monetisation](../adblock-monetisation/requirements.md): impressions, the house card and its dismissal (decision S30).
- [ad-bounties](../ad-bounties/requirements.md): Requests, reference pictures, prizes and the pinned drawings.
- [daily-dig](../daily-dig/requirements.md): the Daily slots and the run summary that shows the rating ask.
- [shop-and-profile](../shop-and-profile/requirements.md): the points balance, `profile.me` and the in-flow link prompt on Redeem.
- [sponsor-and-cosmetics](../sponsor-and-cosmetics/requirements.md): the sponsor page at `/sponsor`, its age checkbox, what a refund revokes and the points caps.
- [platform](../platform/requirements.md): token verification, the `players` table and the `guest_merge` ledger reason.
- [feature-flags](../feature-flags/requirements.md): the `sponsor_page` flag.
- [fe-be-contract](../fe-be-contract/requirements.md): the feedback route shapes.

## Glossary

- **Guest**: A player on a Supabase anonymous session (decision A3).
- **Linked_Player**: A player whose session has a linked Google or Discord identity.
- **Account_Button**: The control at the top right of the header that opens the Account_Panel.
- **Account_Panel**: The popover the Account_Button opens. It holds sign-in choices for a Guest, and the profile, points and sign-out for a Linked_Player.
- **Identity_Conflict**: A link attempt whose Google or Discord identity already belongs to another player.
- **Guest_Merge**: Moving a Guest's points balance and owned items to the existing player the Guest signs in to after an Identity_Conflict.
- **Kept_Guest_Token**: The Guest's access token, kept in sessionStorage just before "Switch to that player" and removed after the merge call.
- **Feedback_Dock**: The floating feedback button at the bottom right of every page.
- **Rating_Ask**: The small inline card that asks "How was that?" at the end of a Session_End screen.
- **Session_End**: The end of a ranked Daily run, the end of a room match, or the end of a Vote_Session.
- **Vote_Session**: The votes a player casts on one visit to a Request's vote screen.
- **AdSlot**: The shared component that reserves one fixed-size billboard space. It fills that space with a pinned drawing, a House_Card or a Board_Card.
- **Slot_Name**: The registry name of one AdSlot placement, for example `home-billboard`.
- **Impression**, **Missing_Impression**, **House_Card**: As adblock-monetisation defines them.
- **Board_Card**: The card that points to open Doodle Requests. It fills a slot when the page already shows a House_Card, or the House_Card is dismissed.
- **Room_Card**, **Room_Name**: As ghost-rooms Requirement 3 defines them.
- **Scribble_Layer**: The page-wide pixel crayon layer on the home page.
- **Paper_Area**: Home page space with no control or text under the pointer: bare paper, sky, hills and grass.
- **Village**: The Ghost Rooms place on the home hill, one house per public room.
- **Plot**: One house in the Village together with its label.
- **Notice_Board**: The cork board on the home hill that shows the Featured_Request.
- **Featured_Request**: The open Request the Notice_Board shows.
- **Site_URL**: The absolute origin of the app, for example `https://example.com`, with no trailing slash.

## Requirements

### Requirement 1: Sign in from the header

**User Story:** As a Guest, I want to sign in from the top right of any page, so that I can keep my points.

#### Acceptance Criteria

1. WHILE the player is a Guest, THE header SHALL show an Account_Button labelled "Sign in" at its right end on every page.
2. WHEN a Guest activates "Sign in", THE Account_Panel SHALL open. It SHALL show the heading "Save your bones", one line on what linking keeps, and a Google and a Discord button.
3. WHEN a Guest picks a provider, THE client SHALL call `linkProvider` from `~/features/auth` and return to the current page. The player keeps the same user id (decision A3).
4. WHILE the provider redirect is starting, THE chosen button SHALL read "Opening Google..." or "Opening Discord...", and both buttons SHALL be disabled.
5. WHEN the player returns from a successful link, THE client SHALL refetch the profile and balance. It SHALL show the toast "Signed in as <handle>. Your guest progress came with you."
6. WHEN the player returns with an Identity_Conflict, THE Account_Panel SHALL open with "That Google account already has a player." (or Discord) and "Your guest points and items move to that player. Your guest dig history stays behind." It SHALL offer "Switch to that player" and "Stay a guest".
7. WHEN the player activates "Switch to that player", THE client SHALL store the Kept_Guest_Token, then sign in to that player through `signInWithProvider` from `~/features/auth` (Requirement 16).
8. WHEN the player returns from a cancelled or failed sign-in, THE client SHALL show the toast "Sign-in did not finish. Try again." It SHALL remove the error parameters from the address.
9. WHILE the session is still loading, THE header SHALL reserve the Account_Button's width, so the header does not shift when it appears.

### Requirement 2: Account menu for linked players

**User Story:** As a Linked_Player, I want my avatar, handle and points at the top right, so that I can reach my profile.

#### Acceptance Criteria

1. WHILE the player is a Linked_Player, THE Account_Button SHALL show the player's avatar, and from 1440 px wide also the handle.
2. THE avatar SHALL show the equipped character's art. Without character art it SHALL show the handle's first letter in a crayon circle.
3. WHEN a Linked_Player opens the Account_Panel, THE panel SHALL show the avatar, the handle, the provider line and the points balance. The provider line reads "Signed in with Google" or "Signed in with Discord".
4. THE linked Account_Panel SHALL offer a "Profile" link to `/profile` and a "Sign out" button.
5. WHEN a Linked_Player activates "Sign out", THE client SHALL sign out, start a new Guest session and refetch every query. It SHALL show the toast "Signed out. You are playing as a new guest."
6. THE Account_Button SHALL have the accessible name "Account, <handle>" for a Linked_Player and "Sign in" for a Guest.
7. WHEN the Account_Panel opens, focus SHALL move into it. WHEN it closes by Escape or an outside click, focus SHALL return to the Account_Button.
8. THE header SHALL read the handle, provider and character from `profile.me`, and the balance from `points.balance`, through the public hooks of `~/features/shop`.

### Requirement 3: Header at every width

**User Story:** As a player on any screen, I want the header on one line, so that nothing wraps, hides or scrolls sideways.

#### Acceptance Criteria

1. WHILE the viewport is narrower than 700 px, THE header SHALL show the wordmark at the left and the Account_Button at the right. Both SHALL be at least 44 by 44 px.
2. WHILE the viewport is 700 to 1179 px wide, THE header SHALL show the wordmark, the compact tabs and the Account_Button. A compact tab is an icon over a short label.
3. WHILE the viewport is 1180 to 1439 px wide, THE header SHALL show the wordmark, the brush-lettered tabs, the theme switch and the Account_Button.
4. WHILE the viewport is 1440 px or wider, THE header SHALL also show the points pill before the theme switch.
5. WHILE the theme switch is not in the header, THE Account_Panel SHALL hold it, for Guests and Linked_Players alike.
6. WHILE the points pill is not in the header, THE Account_Panel SHALL show the points balance.
7. THE header SHALL cause no horizontal scroll at any width from 360 to 1920 px, in either Account_Button state.

### Requirement 4: One sign-in surface

**User Story:** As a player, I want every sign-in prompt to look and act the same, so that I trust it.

#### Acceptance Criteria

1. THE Account_Panel, the shop's Redeem prompt and the Request draw and vote prompts SHALL use one sign-in body. It has the same provider buttons, pending text, error text and Identity_Conflict step everywhere.
2. THE shop's Redeem prompt and the Request prompts SHALL stay, because they explain why that action needs a linked account (decision A4).
3. THE Profile page SHALL NOT show its own "Save your bones" card.
4. WHILE the player is a Guest, THE Profile page SHALL show "You are playing as a guest. Sign in at the top right to keep your points, cosmetics and streak."
5. EVERY sign-in prompt SHALL offer both Google and Discord, and none SHALL hard-code one provider.

### Requirement 5: Feedback on every page

**User Story:** As a player, I want a feedback button wherever I am, so that I can report a bug the moment I see it.

#### Acceptance Criteria

1. THE Feedback_Dock SHALL show on every page at the bottom right, 16 px from the edges.
2. WHILE the viewport is narrower than 700 px, THE Feedback_Dock SHALL sit above the phone tab bar.
3. THE Feedback_Dock SHALL be a 44 by 44 px button named "Send feedback". From 1180 px wide it SHALL also show the label "Feedback".
4. WHEN a player activates the Feedback_Dock, THE feedback dialog SHALL open with the kinds Bug, Idea and Praise and a message field. It SHALL submit with the page path through `feedback.submit`.
5. WHEN `feedback.submit` succeeds, THE dialog SHALL close and show the toast "Thanks for your feedback". Focus SHALL return to the Feedback_Dock.
6. WHILE a Daily round timer runs or a room match is in play, THE Feedback_Dock SHALL be hidden.
7. WHILE a screen shows a fixed bottom bar, such as the shop's phone buy bar, THE Feedback_Dock SHALL sit above that bar.
8. THE legal pages SHALL NOT carry their own feedback button.
9. THE feedback dialog SHALL accept a Guest. Its copy SHALL NOT say that feedback needs a signed-in account.

### Requirement 6: Rating ask after a session

**User Story:** As the team, I want a one-tap rating after a session, so that we learn how each mode feels without nagging players.

#### Acceptance Criteria

1. THE Session_End screens SHALL be the ranked Daily run summary, the room match-end screen and the vote screen's end state.
2. WHEN a Session_End screen renders, THE screen SHALL end with the Rating_Ask, unless the Rating_Ask was already shown to this player today.
3. THE client SHALL show the Rating_Ask at most once per player per UTC day on a device. A dismissal counts as a showing.
4. THE Rating_Ask SHALL show the heading "How was that?" and three choices: "Meh", "Fine" and "Loved it".
5. THE Rating_Ask SHALL also show an optional "Tell us more" field, a "Send" button and a "Not now" button.
6. WHEN the player picks a choice and activates "Send", THE client SHALL call `feedback.submit` with kind `rating` and a score of 1, 2 or 3. The body is the note or empty.
7. THE Rating_Ask SHALL render inline and never overlay content. It sits after the Daily share button, after the room standings, and in the vote end state.
8. WHEN the Rating_Ask first renders, THE client SHALL announce "A short rating card is at the end of this page" politely to screen readers.
9. A Vote_Session SHALL end after `VOTE_SESSION_SIZE` (10) votes on one visit. It SHALL also end when no duel is left after at least one vote.

### Requirement 7: Shared billboard slot

**User Story:** As the owner, I want one billboard component with fixed sizes, so that pages never jump.

#### Acceptance Criteria

1. THE shared AdSlot SHALL live in `src/shared/components/`. It SHALL take a Slot_Name from a typed registry with at least `home-billboard`, `daily-side`, `daily-bottom`, `daily-summary` and `board-wall`; daily-dig Requirement 19 places the Daily slots.
2. THE AdSlot SHALL reserve the registry size of its Slot_Name before any content loads. Filling, failing or falling back SHALL cause no layout shift.
3. WHEN a pinned drawing is given and produces an Impression, THE AdSlot SHALL keep showing it (adblock-monetisation Requirement 2).
4. WHEN no pinned drawing is given, or the slot becomes a Missing_Impression, THE AdSlot SHALL show the House_Card in the same box.
5. WHILE another AdSlot on the page shows the House_Card, THE AdSlot SHALL show the Board_Card in the same box.
6. WHILE the House_Card is dismissed on this device, THE AdSlot SHALL show the Board_Card in the same box.
7. THE House_Card SHALL link to `/sponsor` while `sponsor_page` is on. While the flag is off, it SHALL show its line as plain text.
8. THE Board_Card SHALL say "Open Requests: draw what someone asked for." and link to `/board`.
9. THE AdSlot SHALL take the pinned drawing as a rendered node and the impression report as a callback. `src/shared/` imports no feature for it.
10. IN a production build, THE AdSlot markup and served URLs SHALL contain no class, id, data attribute or path with the words ad, ads, banner or sponsor.
11. Only the AdSlot SHALL render a House_Card. The Daily round side column and the empty pinned wall on `/board` SHALL render their billboard space through it.

### Requirement 8: Home page layout

**User Story:** As a first-time visitor, I want the three modes as places on one hill, so that I know where to go (decision S56).

#### Acceptance Criteria

1. THE home page SHALL show three places in the reading order Daily Dig, Ghost Rooms, Doodle Requests. Each place has its sign, one line, its facts and one primary action.
2. WHILE the viewport is 1180 px or wider, THE home page SHALL show the three places side by side.
3. AT 1440 by 900, THE home page SHALL fit the height with no vertical scroll for 0 to 15 rooms. AT 1920 by 1080, it SHALL fit for 0 to 20 rooms.
4. WITH 16 to 20 rooms at 1440 by 900, THE page SHALL scroll by at most 80 px. The extra height SHALL come from the Village rows only.
5. WHILE the viewport is narrower than 1180 px, THE places SHALL stack, and the page SHALL scroll as one world.
6. THE home page SHALL show the `home-billboard` AdSlot in the Doodle Requests place, below its actions.
7. THE home intro SHALL read "Three ways to play. Drag on the paper or the grass to scribble."
8. THE home copy SHALL NOT use the words ad, ads, advert, sponsor, brand or bounty (decision S58). A unit test SHALL check every home string.
9. THE home page SHALL read live data only: today's dig from daily-dig, rooms from `useRoomList`, and the Featured_Request and pinned drawing from ad-bounties.
10. THE demo data SHALL appear only in stories and fixture ports.

### Requirement 9: Scribble layer

**User Story:** As a visitor, I want to doodle on the home paper and watch it fade, so that the page feels like a crayon world (decisions S47, S56).

#### Acceptance Criteria

1. WHEN a player drags with the primary mouse button or a pen on a Paper_Area, THE Scribble_Layer SHALL draw a pixel crayon stroke under the pointer.
2. THE Scribble_Layer SHALL draw crayon pixels of 3 by 3 CSS pixels, in a line 3 crayon pixels wide.
3. THE Scribble_Layer SHALL skip about 14% of crayon pixels, chosen by a fixed position hash, for grain.
4. THE Scribble_Layer SHALL give each new stroke the next colour of a 5-colour token palette for the current theme.
5. WHEN a stroke's last point is 12 seconds old, THE Scribble_Layer SHALL fade it out over 2 seconds, then remove it.
6. WHILE `prefers-reduced-motion: reduce` is set, THE Scribble_Layer SHALL skip the fade. It SHALL remove each stroke at once 14 seconds after its last point.
7. WHEN a press starts on a link, button, form field, label, tag, sign or text, THE Scribble_Layer SHALL NOT start a stroke. That control SHALL work as usual.
8. WHILE the page can scroll and the input is touch, an up or down drag SHALL scroll the page. Only a sideways drag SHALL draw.
9. WHILE the page cannot scroll and the input is touch, THE Scribble_Layer SHALL draw on a drag in any direction.
10. THE strokes SHALL stay attached to the page, so that scrolling moves them with the paper.
11. WHEN the route changes away from home, THE Scribble_Layer SHALL clear every stroke and stop its animation loop.
12. THE Scribble_Layer SHALL be hidden from assistive technology and take no focus. Its animation loop SHALL run only while a stroke exists.
13. THE Scribble_Layer SHALL keep at most 60 strokes, dropping the oldest first.

### Requirement 10: Village of public rooms

**User Story:** As a player, I want to see every public room on the hill by name, so that I can pick one (decisions S56, A30).

#### Acceptance Criteria

1. THE Village SHALL show one Plot for every Room_Card from `useRoomList`, up to `PUBLIC_ROOMS_MAX` (20). It SHALL drop no room for layout reasons.
2. THE Village SHALL order the Plots with `sortRoomCards` from ghost-rooms.
3. EVERY Plot SHALL show the Room_Name and a state line from `roomCardState`. The line reads "N of M · Join", "Playing · Watch" or "Full".
4. WHILE a room is `open`, ITS Plot SHALL be a link to `/rooms/<code>` named "<Room_Name>, N of M players, open. Join".
5. WHILE a room is `mid_match`, ITS Plot SHALL be a link to `/rooms/<code>` named "<Room_Name>, N of M players, playing. Watch".
6. WHILE a room is `full`, ITS Plot SHALL be neither a link nor a button. Screen readers SHALL read "<Room_Name>, N of M players, full".
7. WHILE the viewport is 1180 px or wider, THE Village SHALL place the Plots with the pure function `layoutVillage`. The same input SHALL always give the same positions.
8. FOR every room count from 0 to 20 and every column count from 4 to 7, THE `layoutVillage` labels SHALL not overlap. No house of a nearer row SHALL cover a label.
9. WHILE the viewport is narrower than 1180 px, THE Village SHALL list every room as a tag in a grid, with no "See all" cap.
10. WHEN no public room exists, THE Village SHALL show the empty fenced plot and the "For sale: Build a room" sign. The sign links to Create room.
11. A Room_Name too long for its label SHALL wrap to two lines and end with an ellipsis. The accessible name SHALL keep the full name.

### Requirement 11: Doodle Request board on the hill

**User Story:** As a player, I want the hill to show what someone is asking for now, so that I can draw it or vote.

#### Acceptance Criteria

1. THE Featured_Request SHALL be the drawing-phase Request that closes first. With none in drawing, it SHALL be the voting-phase Request that closes first.
2. THE Notice_Board SHALL show "Requested by <requesterName>" in small text, the description and the time left in the current phase.
3. THE Notice_Board SHALL show the prize line and the count of other open Requests.
4. WHEN the Featured_Request has a reference picture, THE Notice_Board SHALL show it as a pinned photo with the picture's own alt text.
5. THE prize line SHALL say what every approved entry earns, and that the top 3 win cosmetics (decision A32).
6. WHILE the Featured_Request is open for drawing, THE primary action SHALL be "Draw it". It SHALL lead to that Request's draw screen.
7. WHILE the Featured_Request is in voting, THE primary action SHALL be "Vote on drawings". It SHALL lead to that Request's vote screen.
8. THE Doodle Requests place SHALL also show a "See all Requests" link to `/board`.
9. WHEN no Request is open, THE Notice_Board SHALL show "New Requests get pinned here. Check the board for the ones open now." with a link to `/board`.

### Requirement 12: Dark palette

**User Story:** As a player at night, I want a calm dark theme, so that long sessions are easy on my eyes (decision A31).

#### Acceptance Criteria

1. THE Dark values in `packages/shared/tokens.ts` and `docs/design/DESIGN.md` section 2 SHALL match the design's Dark palette table. The tokens test SHALL fail when the two disagree.
2. THE Dark page background SHALL be warm charcoal `#1E1B22`, and the Dark body text cream `#F3EDE4`.
3. THE tokens test SHALL fail when a Dark surface token has an OKLCH chroma above 0.03.
4. THE Dark surface tokens SHALL be `background`, `card`, `popover`, `secondary`, `muted`, `accent`, `sidebar`, `sidebar-accent`, `paper-line`, `sky-scene`, `shadow` and `hole`.
5. IN Dark, purple SHALL appear only as an accent: the focus ring, links, the selected segment, the Ghost Rooms accent and the Moonstone tier.
6. `make contrast` SHALL pass in both themes. Dark body text on the page background SHALL stay between 12:1 and 16:1.
7. A reviewer SHALL use the home page, a Daily round, the shop and a room in Dark at 1440 px for five minutes.
8. THE reviewer SHALL find no purple surface larger than a button and no glare, and SHALL record the result in the pull request.

### Requirement 13: Site URL from env

**User Story:** As the owner, I want the site URL from env, so that previews, production and local runs link to themselves (decision S65).

#### Acceptance Criteria

1. THE Site_URL SHALL be `NEXT_PUBLIC_SITE_URL` when set. Otherwise it SHALL be `https://` plus `NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL` when set. Otherwise it SHALL be `http://localhost:3000`.
2. IF neither variable is set when the production server starts, THEN THE server SHALL fail with "Set NEXT_PUBLIC_SITE_URL or deploy on Vercel".
3. THE metadata base, Open Graph URL, sitemap, robots file, share text and share card SHALL use the Site_URL.
4. THE share text's third line and the share card footer SHALL show the Site_URL host, for example `example.com`.
5. A unit test SHALL fail when any file under `src/` or `packages/` contains the product domain as a literal.
6. THE `SHARE_URL` constant SHALL be removed.

### Requirement 14: Legal copy

**User Story:** As a player, I want short, plain terms, so that I know what the game does with my data and money.

#### Acceptance Criteria

1. THE Terms, Privacy and Refund copy SHALL live in `src/shared/config/site.ts` and SHALL match the drafts in the design.
2. THE Refund copy SHALL say that sponsor purchases are one-off payments. It SHALL say that a refund removes the supporter item and the unspent bonus points.
3. THE Terms SHALL say that points and cosmetics have no cash value, are never sold on their own and never turn into money (decisions S17, S27).
4. THE legal copy SHALL NOT mention subscriptions, billing portals, repository files or screens that do not exist.
5. THE Privacy copy SHALL say what is collected, why, who processes it and how long it is kept.
6. THE Privacy copy SHALL say how to ask for a copy of your data or its deletion.
7. A unit test SHALL fail when the legal copy holds a file name with an extension, "subscription" or "billing portal".
8. THE Terms SHALL say that players must be 13 or older, and that a player under 18 needs a parent's or guardian's agreement before a sponsor purchase (S67).
9. THE app SHALL show no age gate screen, because a Guest gives no personal data (S67).

### Requirement 15: Checks for every shared surface

**User Story:** As a builder, I want the same checks on every surface in this spec, so that nothing ships half-tested.

#### Acceptance Criteria

1. EVERY screen and state in this spec SHALL pass the axe check at 375 by 812 and 1440 by 900, in Light and Dark.
2. EVERY control in this spec SHALL be reachable by keyboard, show the 3 px dashed `ring` focus outline and have an accessible name.
3. EVERY animation in this spec SHALL have a reduced-motion version.
4. EVERY colour in product code SHALL come from a token name. No raw hex SHALL appear in components.

### Requirement 16: Guest merge on sign-in

**User Story:** As a Guest who signs in to an account that already has a player, I want my guest points, items and daily streak to come with me, so that playing first never costs me anything (A37).

#### Acceptance Criteria

1. WHEN the player returns signed in with a Kept_Guest_Token, THE client SHALL call `account.mergeGuest` once with that token, then remove the Kept_Guest_Token whatever the answer.
2. THE `account.mergeGuest` route SHALL be a `linked` procedure in the `write` limit class that takes `{ guestToken }`.
3. THE server SHALL verify the guest token as an unexpired Supabase token with `is_anonymous` true for a user id other than the caller's. IF it fails, THEN THE server SHALL refuse with `guest_token_invalid` and change nothing.
4. THE server SHALL, in one transaction, lock both `players` rows in id order and move the Guest's whole balance with one `guest_merge` row pair: a debit on the Guest and an equal credit on the player, both with ref key `merge:<guestId>`.
5. IN the same transaction, THE server SHALL move every owned cosmetic the player does not own yet, and SHALL leave starter items and duplicates with the Guest.
6. IN the same transaction, THE server SHALL set `merged_into` on the Guest's `players` row to the player's id.
7. IN the same transaction, THE server SHALL move the Guest's daily rounds to the player for every date on which the player has no round. On a date both played, THE server SHALL keep the player's rounds and leave the Guest's with the Guest. THE server SHALL write no ledger row for moved days, SHALL leave room results with the Guest, and SHALL change the player's equipped items in no way.
8. WHEN the transaction commits, THE server SHALL delete the Guest's anonymous Supabase user. IF that delete fails, THEN THE server SHALL log it and keep the merge.
9. WHEN the Guest is already merged or has no `players` row, THE server SHALL move nothing and return `merged: false`, so two racing calls move points once. A retry after a finished merge gets `guest_token_invalid`, because the guest sign-in is gone, and the client treats that as done.
10. THE route SHALL return `{ merged, points, items }`, the points and the number of items moved.
11. WHEN `merged` is true, THE client SHALL refetch every query and show "Signed in as <handle>. Your guest points and items came with you."
12. WHEN `merged` is false or the call fails, THE client SHALL show "Signed in as <handle>. Your guest points stayed behind."
13. THE `guest_merge` rows SHALL count toward no points cap (sponsor-and-cosmetics Requirement 5).
14. THE db tests SHALL prove one balance move and one item move per Guest under two racing calls, duplicates skipped, daily rounds moved except on a date both played, and `guest_token_invalid` for a linked, expired or own token.

## Open questions

Each default is chosen and used in the design. The owner confirms or changes it.

1. The Rating_Ask limit lives in local storage. Default: once per UTC day per player per device. Should the server keep it, so it is once a day across devices?
2. The Scribble_Layer runs on the home page only. The prototype also lets players scribble on the bare paper of other screens. Default: home only. Extend it?
3. The contact addresses derive from the Site_URL host, so a `vercel.app` host gives addresses with no inbox. Default: set `NEXT_PUBLIC_SITE_URL` to a domain with mailboxes before launch. Or should the contact address get its own env variable?
4. Refund window. Default: ask by email within 14 days of a purchase, and the payment provider returns the money. Confirm the window.
5. A Linked_Player who signs out becomes a new Guest with an empty balance. Default: no confirmation step. Add one?
6. With 16 to 20 public rooms, the home page scrolls by up to 80 px at 1440 by 900, because every house has a two-line name. Default: accept the scroll. The other choice is one-line back-row names that end in an ellipsis.
