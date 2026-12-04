# Requirements Document

## Introduction

Admin rights come from two places only. Super-admins are the Supabase user ids in env `SUPER_ADMIN_USER_IDS`. Staff are users that a super-admin grants in the console, stored in an allowlist table. Every admin signs in with the normal Supabase login on a linked Google account, then passes a TOTP second factor at AAL2. Admin sessions last 8 hours. Everyone else sees a plain 404 page and gets `NOT_FOUND` from every admin procedure (decision S33). There is no Cloudflare Access layer.

This spec covers access only. The screens are in [admin-console](../admin/requirements.md). Design: [design.md](design.md).

Related specs: [platform](../platform/requirements.md) (auth states, env matrix), [fe-be-contract](../fe-be-contract/requirements.md) (route contract, ownership).

## Glossary

- **Super_Admin**: A linked user whose Supabase user id is listed in `SUPER_ADMIN_USER_IDS`.
- **Staff_Allowlist**: The table `admin_allowlist`: user id, role `staff`, granted by, granted at.
- **Staff**: A linked user with a row in the Staff_Allowlist.
- **Admin**: A Staff or a Super_Admin.
- **Listed_User**: A user who would be an Admin if their session were at AAL2 and inside the Admin_Window.
- **AAL2**: Supabase authenticator assurance level 2, reached by verifying a TOTP factor.
- **Admin_Window**: `ADMIN_SESSION_MS`, 8 hours, counted from the TOTP verification time in the token's `amr` claim.
- **Admin_Cookie**: The signed, HTTP-only cookie `__Host-os_admin` that lets the server render console pages.
- **Step_Up**: The TOTP enrolment or challenge screen that a Listed_User sees on the `/admin` 404 page.
- **Admin_Audit**: The append-only table `admin_audit`: time, actor, actor role, action, target, detail, result and request id.
- **Plain_404**: The app's own not-found page with HTTP status 404, the same as for any unknown URL.

## Requirements

### Requirement 1: Who is an Admin

**User Story:** As the owner, I want admin rights to come only from the env list and the allowlist table, so that no sign-up, token claim or UI trick can create an admin.

#### Acceptance Criteria

1. THE server SHALL resolve the role of a caller as `super_admin` WHEN their user id is in `SUPER_ADMIN_USER_IDS`, else as `staff` WHEN they have a Staff_Allowlist row, else as no role.
2. THE server SHALL resolve the role on every admin request from the env value and a fresh Staff_Allowlist read, with no cache.
3. THE server SHALL ignore any role in token claims, `user_metadata` and `app_metadata`.
4. IF the caller is an anonymous Supabase user, THEN THE server SHALL give no role, even when the id is listed.
5. THE `admin_allowlist` and `admin_audit` tables SHALL have row-level security on with no policy (TRACKER T6).
6. THE `src/server/auth/index.ts` module SHALL contain no `ADMIN_USER_IDS` read and no `parseAdminIds` function.
7. THE session object built from token claims SHALL carry no role field.

### Requirement 2: Super-admin list in env

**User Story:** As the owner, I want the super-admin list checked at boot, so that a typo fails fast instead of locking me out quietly.

#### Acceptance Criteria

1. THE `src/shared/config/env.js` module SHALL declare `SUPER_ADMIN_USER_IDS` as a server-only, optional, comma-separated list of UUIDs.
2. WHEN the app boots with an entry in `SUPER_ADMIN_USER_IDS` that is not a UUID, THE env validation SHALL fail with a message naming the variable.
3. THE env parser SHALL trim spaces, drop empty entries and drop duplicates.
4. WHEN `SUPER_ADMIN_USER_IDS` is unset or empty, THE server SHALL boot and resolve no Super_Admin.
5. THE `src/shared/config/env.js` module SHALL contain no `ADMIN_USER_IDS` entry.
6. THE env value SHALL be read only through `{ env }` from `~/shared/config/env`.

### Requirement 3: Staff grants and revokes

**User Story:** As a super-admin, I want to grant and revoke staff from the console, so that I never edit the database by hand.

#### Acceptance Criteria

1. THE server SHALL provide `admin.staff.grant`, `admin.staff.revoke` and `admin.staff.resetFactor` as `superAdminProcedure` routes.
2. WHEN a Super_Admin grants staff to a user id, THE server SHALL insert a Staff_Allowlist row and an Admin_Audit row in one transaction.
3. IF the target of a grant is unknown, anonymous or already a Super_Admin, THEN THE server SHALL reject it with `BAD_REQUEST` and write nothing.
4. WHEN a grant names a user who already has a row, THE server SHALL change nothing and return the existing row.
5. WHEN a Super_Admin revokes staff, THE server SHALL delete the Staff_Allowlist row and insert an Admin_Audit row in one transaction.
6. WHEN staff is revoked, THE revoked user's next admin request SHALL get `NOT_FOUND`.
7. WHEN a Super_Admin resets a Staff's second factor, THE server SHALL delete that user's TOTP factors through the Supabase admin API and write an Admin_Audit row with the result.
8. THE Staff_Allowlist SHALL hold no `super_admin` row; the env list is the only source of that role.

### Requirement 4: Second factor and the Admin_Window

**User Story:** As an admin, I want a second factor on top of my Google login, so that a stolen social account is not enough.

#### Acceptance Criteria

1. THE admin sign-in SHALL be the same Supabase login that players use, with no separate admin login form.
2. WHEN a Listed_User with no verified TOTP factor opens `/admin`, THE Step_Up SHALL show TOTP enrolment with a QR code, the secret as text and a 6-digit code field.
3. WHEN a Listed_User with a TOTP factor opens `/admin` below AAL2 or outside the Admin_Window, THE Step_Up SHALL show the TOTP challenge.
4. WHEN the Step_Up verifies a code, THE client SHALL refresh the Supabase session and open the console without a second sign-in.
5. IF a code is wrong, THEN THE Step_Up SHALL show "That code did not work. Try the newest one." and keep the field focused.
6. THE server SHALL accept an admin call only WHEN the verified token has `aal` equal to `aal2` and a `totp` entry in `amr` younger than the Admin_Window.
7. WHEN the Admin_Window ends, THE next admin call SHALL get `NOT_FOUND` and the next console page load SHALL show the Step_Up challenge.
8. THE Step_Up SHALL pass the axe check, be usable by keyboard only, and announce errors through a live region.

### Requirement 5: Console entry and the Admin_Cookie

**User Story:** As the owner, I want console pages rendered only for a verified admin on the server, so that the page status and HTML give nothing away.

#### Acceptance Criteria

1. WHEN an Admin at AAL2 calls `POST /api/admin/session` with a bearer token, THE server SHALL set the Admin_Cookie and answer 204.
2. THE Admin_Cookie SHALL be `HttpOnly`, `Secure`, `SameSite=Strict`, `Path=/`, signed with `ADMIN_SESSION_SECRET`, and expire when the Admin_Window ends.
3. THE Admin_Cookie SHALL carry only the user id and the expiry time.
4. WHEN a console page renders, THE server SHALL verify the Admin_Cookie signature and expiry, then resolve the role fresh by Requirement 1.
5. IF the Admin_Cookie is missing, invalid, expired or its user has no role, THEN THE console page SHALL render the Plain_404.
6. WHEN a Staff opens a Super_Admin page, THE server SHALL render the Plain_404.
7. WHEN an Admin presses "Leave console", THE client SHALL call `DELETE /api/admin/session`, which clears the Admin_Cookie, then open the home page.
8. IF a caller without an admin role calls `/api/admin/session`, THEN THE route SHALL answer 404 with the same body as an unknown API route.
9. THE `ADMIN_SESSION_SECRET` SHALL be server-only, at least 32 characters, and validated in `src/shared/config/env.js`.

### Requirement 6: Plain 404 for everyone else

**User Story:** As the owner, I want the admin area to look absent to everyone else, so that probing teaches an attacker nothing.

#### Acceptance Criteria

1. IF a visitor without a valid Admin_Cookie opens any `/admin` URL, THEN THE server SHALL answer with the Plain_404.
2. THE server response to an `/admin` URL without a valid Admin_Cookie SHALL be the same in status and HTML for a guest, a linked non-admin and a Listed_User.
3. THE Step_Up SHALL appear only after the client gate probe `admin.whoami` answers, and only for a Listed_User.
4. IF a caller who is not an Admin calls an admin procedure, THEN THE server SHALL return `NOT_FOUND` with the message of an unknown procedure, never `UNAUTHORIZED` or `FORBIDDEN`.
5. THE `admin.whoami` route SHALL answer a Listed_User below AAL2 or outside the Admin_Window with only `{ step: "verify" }`, and answer an Admin with `{ step: "ready", role }`.
6. WHEN an admin call is refused, THE server SHALL log a JSON line with the path, the user id if known and the reason, and SHALL not send the reason to the caller.
7. WHEN an admin call by a signed-in user is refused, THE server SHALL write an Admin_Audit row with action `access.denied`.
8. THE server SHALL not lock an account after failed attempts; refusals are logged and rate-limited only.
9. THE client SHALL call `admin.whoami` only on `/admin` URLs and only for a linked session.
10. WHEN `admin.whoami` answers `verify`, THE Step_Up SHALL list the user's factors with the Supabase client and show enrolment when none is verified, else the challenge.
11. WHEN `admin.whoami` answers `ready` on the 404 page, THE Step_Up SHALL call `POST /api/admin/session` and reload without asking for a code.

### Requirement 7: Hidden from discovery

**User Story:** As the owner, I want admin URLs kept out of indexes, caches and links, so that crawlers and shared links never surface them.

#### Acceptance Criteria

1. THE app SHALL send `X-Robots-Tag: noindex, nofollow, noarchive` and `Cache-Control: no-store` on every `/admin` and `/api/admin` response.
2. THE `src/app/robots.ts` module SHALL disallow `/admin`.
3. THE `src/app/sitemap.ts` module SHALL list no admin URL.
4. THE app SHALL contain no link, button or navigation entry outside the console that points to `/admin`.
5. THE console pages SHALL carry a `robots` meta tag of `noindex, nofollow`.
6. THE e2e crawl test SHALL visit every public page and find no `/admin` link.

### Requirement 8: Admin procedures and rate limits

**User Story:** As the owner, I want every admin call checked on the server and rate-limited, so that a bug or a stolen session does limited harm.

#### Acceptance Criteria

1. THE `src/server/api/trpc.ts` module SHALL export `adminProcedure` (Staff or Super_Admin) and `superAdminProcedure` (Super_Admin only).
2. THE `adminProcedure` SHALL build on `publicProcedure` and SHALL answer a guest and a signed-out caller with `NOT_FOUND`, not with the link message.
3. EVERY route under `admin.*` SHALL use `adminProcedure` or `superAdminProcedure`, and no other router SHALL use either.
4. THE server SHALL rate-limit admin procedures through the `limits.admin` class in `src/server/api/rate-limit.ts` at 60 calls per minute per user.
5. WHEN the limit is hit, THE server SHALL answer `TOO_MANY_REQUESTS` with `retryAfterSeconds`.
6. THE admin procedures SHALL pass `ctx.adminRole` and `ctx.ownerId` to their handlers.
7. THE client SHALL perform no role check that the server does not repeat.

### Requirement 9: Audit log

**User Story:** As the owner, I want every admin change and every look at personal data recorded, so that misuse is traceable.

#### Acceptance Criteria

1. WHEN an admin procedure writes to the database, THE server SHALL insert an Admin_Audit row in the same transaction as the write.
2. WHEN an admin procedure calls an outside service (the Room Worker, the Supabase admin API, a payment provider), THE server SHALL insert one Admin_Audit row after the call with its result `ok` or `error`.
3. WHEN an admin procedure returns personal data about one user, THE server SHALL insert an Admin_Audit row with action `user.view`.
4. THE Admin_Audit row SHALL hold the time, actor id, actor role, action, target type, target id, a JSON detail and the request id.
5. THE action SHALL be one of the names in the `ADMIN_ACTIONS` list in `packages/shared/contract/api/admin.ts`.
6. THE database SHALL reject every update of an Admin_Audit row and every delete of a row younger than 365 days.
7. THE retention job in `src/server/retention.ts` SHALL delete Admin_Audit rows older than 365 days.

### Requirement 10: Proof

**User Story:** As the owner, I want the gate proven by tests, so that a refactor cannot open the console by accident.

#### Acceptance Criteria

1. THE tests SHALL prove, for every `admin.*` route in `routeContract` except `admin.whoami`, that a signed-out caller, a guest, a linked non-admin and a Listed_User below AAL2 each get `NOT_FOUND`.
2. THE tests SHALL prove that a Staff calling each `superAdminProcedure` route gets `NOT_FOUND`.
3. THE tests SHALL prove that a Staff whose TOTP is older than the Admin_Window gets `NOT_FOUND`.
4. THE tests SHALL prove that a revoked Staff gets `NOT_FOUND` on the next call.
5. THE tests SHALL prove that `admin.whoami` returns only `{ step: "verify" }` for a Listed_User below AAL2.
6. THE e2e test SHALL prove that `/admin` answers status 404 with the not-found page for a guest and a linked non-admin.
7. THE tests SHALL iterate `routeContract`, so that a new admin route without a gate fails the suite.

## Open questions

1. Should a Super_Admin also be able to grant `super_admin`? Recommended default: no; that role comes from env only.
2. Should failed access lock the account? Recommended default: no; log and rate-limit only, because a lock would reveal the route.
3. May a Staff reset their own lost factor? Recommended default: no; a Super_Admin resets it, and a Super_Admin resets their own in the Supabase dashboard.
4. How long is the audit log kept? Recommended default: 365 days.

## From admin-console

### Introduction

The admin console is where staff run the game day to day. Staff set the Daily schedule, create and moderate Doodle Requests, watch and close rooms, edit the shop catalogue and power-ups, look up players, read feedback and track the numbers from the brief. Super-admins also manage staff, read the audit log, check payments and see the flags.

Who may enter, the TOTP step, the 404 for everyone else and the audit log are in [admin-access](../admin/requirements.md). Every procedure here uses its `adminProcedure` or `superAdminProcedure`, and every write records an Admin_Audit row as it requires. Design: [design.md](design.md).

Related specs, one line each:

- [daily-dig](../daily-dig/requirements.md): the rotation, the date override rule and the fail-rate query.
- [ad-bounties](../ad-bounties/requirements.md): the Request lifecycle, reference pictures, moderation states and OpenSkill ranking.
- [room-realtime-do](../room-realtime-do/requirements.md): the Lobby list and the Worker's admin close and kick endpoints.
- [sponsor-and-cosmetics](../sponsor/requirements.md): catalogue fields, rarity levels, stock and end dates.
- [power-ups](../power-ups/requirements.md): the power-up list, prices and the points ledger reasons.
- [payments-provider-port](../payments/requirements.md): Orders and the reconcile job.
- [feature-flags](../feature-flags/requirements.md): the flag registry and reader.
- [adblock-monetisation](../adblock-monetisation/requirements.md) and [app-shell-and-comfort](../app-shell-and-comfort/requirements.md): ad slot impressions and house cards.
- [fe-be-contract](../fe-be-contract/requirements.md): the route contract and ownership (Weishen builds the routes, Zhong Yan the screens).

### Glossary

- **Console**: The pages under `src/app/admin/` and the feature `src/features/admin/`.
- **Staff**, **Super_Admin**, **Admin**, **Admin_Audit**: As in admin-access.
- **Request**: A Doodle Request (decision S58), stored in `campaigns`.
- **Entry**: A player's drawing for a Request, stored in `ad_entries`.
- **Item**: A cosmetic in the shop catalogue (S27).
- **Power_Up**: A power-up kind sold for points (S63).
- **Date_Range**: A start and end date, at most 90 days apart, defaulting to the last 30 days.
- **Page**: One result page of at most 50 rows, read with a cursor.
- **Product_Event**: A stored row in `product_events` for one of the events in Requirement 13.
- **Reason**: A required free-text note of 10 to 200 characters, stored in the Admin_Audit detail.

### Screens and permissions

| Screen                 | URL                                                              | Staff                                                   | Super_Admin only                    |
| ---------------------- | ---------------------------------------------------------------- | ------------------------------------------------------- | ----------------------------------- |
| Overview and analytics | `/admin`                                                         | view                                                    |                                     |
| Revenue                | `/admin/revenue`                                                 | view                                                    |                                     |
| Daily schedule         | `/admin/daily`                                                   | view, override a date, clear an override                |                                     |
| Themes                 | `/admin/daily/themes`                                            | view, fail rates                                        |                                     |
| Requests               | `/admin/requests`, `/admin/requests/new`, `/admin/requests/[id]` | list, create, edit a draft, advance a step              |                                     |
| Moderation queue       | `/admin/requests/queue`                                          | approve, reject, hide, restore                          |                                     |
| Rooms                  | `/admin/rooms`                                                   | live list, look up by code, close a room, kick a player |                                     |
| Shop items             | `/admin/shop`, `/admin/shop/new`, `/admin/shop/[id]`             | create, edit, stock, end date, retire, upload art       | set a sponsor tier on an Item       |
| Power-ups              | `/admin/shop/power-ups`                                          | edit price, switch on or off                            |                                     |
| Users                  | `/admin/users`, `/admin/users/[id]`                              | look up, history, adjust points, ban, unban             |                                     |
| Feedback               | `/admin/feedback`                                                | read, filter, mark handled                              |                                     |
| Staff                  | `/admin/staff`                                                   |                                                         | list, grant, revoke, reset a factor |
| Audit log              | `/admin/audit`                                                   |                                                         | read                                |
| Payments               | `/admin/payments`                                                |                                                         | read, check an Order again          |
| Flags                  | `/admin/flags`                                                   |                                                         | read                                |

### Requirements

#### Requirement 1: Shell and common rules

**User Story:** As staff, I want one consistent console, so that I find things fast on a laptop or a phone.

##### Acceptance Criteria

1. THE Console SHALL show a navigation with every screen in the table above that the viewer's role may open, and SHALL hide the others.
2. THE Console SHALL show the viewer's handle, role and a "Leave console" button in its header.
3. THE Console SHALL use the primitives in `src/shared/components/ui/` and the brand tokens, in Light and Dark.
4. WHEN the viewport is narrower than 768 px, THE Console SHALL collapse the navigation into a menu button and show each table row as a stacked card.
5. EVERY Console list SHALL load by cursor at 50 rows per Page, and every time-based query SHALL be bounded by a Date_Range.
6. WHEN a view has no rows, THE Console SHALL show an empty state that says what would appear there.
7. WHEN a query fails, THE Console SHALL show an error state with a retry button and the request id.
8. THE Console SHALL show money as integer minor units formatted with the currency code, and points as whole numbers.
9. WHEN an action deletes, hides, closes, kicks, bans, retires or revokes, THE Console SHALL ask for confirmation in a dialog that names the target.
10. WHEN a write succeeds, THE Console SHALL show a toast with the result and a link to its Admin_Audit row.
11. IF a write fails, THEN THE Console SHALL keep every entered value and show the server message beside the field it names.
12. THE Console SHALL read and write only through admin procedures and SHALL import no `~/server/**` module in client code.
13. EVERY Console screen SHALL pass the axe check at 375 px and 1440 px in Light and Dark.

#### Requirement 2: Daily schedule

**User Story:** As staff, I want to see and change the 7 themes of any coming date, so that I can plan a special day or fix a bad mix.

##### Acceptance Criteria

1. THE Daily schedule SHALL show, for each date from 30 days back to 90 days ahead, its 7 themes in round order and whether they come from the rotation or an override.
2. THE Daily schedule SHALL show the dates as a month grid at 1440 px and as a list grouped by week at 375 px.
3. WHEN a date carries an override, THE Daily schedule SHALL show who set it and when.
4. WHEN staff open a date with no stored round, today included, THE Console SHALL offer "Override this day" with 7 ordered theme pickers prefilled with the date's current themes.
5. THE theme pickers SHALL list only themes that daily-dig marks eligible for the Daily, searchable by name and mood.
6. WHEN staff save an override, THE server SHALL validate it with daily-dig's date override rule (Requirement 18: no stored round for the date, 7 distinct themes, at most 2 shared classes) and store it with an Admin_Audit row.
7. IF the override breaks the rule, THEN THE Console SHALL name the failing themes and the shared classes, and SHALL save nothing.
8. WHEN staff clear an override, THE server SHALL clear it with an Admin_Audit row, and the date SHALL show its rotation themes again.
9. WHILE a date has a stored round, THE Console SHALL show it read-only with the line "Played, so it cannot change".

#### Requirement 3: Themes and fail rates

**User Story:** As staff, I want to see every theme with its classes and how often it fails, so that I can ask the team to rework a theme that feels unfair.

##### Acceptance Criteria

1. THE Themes view SHALL list every theme of the prompt data module with its id, name, mood, use (Daily, rooms) and class count.
2. THE Themes view SHALL expand a theme into its classes, each with its fixed tier name and metres (S50).
3. THE Themes view SHALL show per theme, for a Date_Range, the rounds played, the fail rounds, the fail rate and the share of timeouts, from daily-dig's fail-rate query.
4. THE Themes view SHALL show per class the rounds that confirmed it in the Date_Range.
5. THE Themes view SHALL sort by fail rate or name, and filter by mood and use.
6. WHEN a theme has fewer than 30 rounds in the Date_Range, THE Themes view SHALL show "Not enough rounds" instead of a rate.
7. THE Themes view SHALL be read-only, because themes, classes and tiers change only by a pull request (S39, S50).

#### Requirement 4: Doodle Requests

**User Story:** As staff, I want to create Requests with a reference picture and move them through their steps, so that players always have something to draw.

##### Acceptance Criteria

1. THE Requests view SHALL list Requests filtered by status (`draft`, `live`, `voting`, `closed`, `pinned`) with the description, requester name, picture thumbnail, dates, entry count and report count.
2. THE request form SHALL hold: description (required, live count against `REQUEST_DESCRIPTION_MAX_CHARS`, default 140), requester name (optional), requester link (optional, enabled only with a requester name), reference picture with alt text, entry points (default `REQUEST_ENTRY_POINTS_DEFAULT`), 1 to `PRIZE_PLACES_MAX` places each with a cosmetic and optional points (3 places by default, A32), draw start, draw end, voting end and slots (1 to 12), as ad-bounties Requirement 8 defines.
3. WHEN staff choose a reference picture, THE request form SHALL accept PNG, JPEG or WebP within `REFERENCE_IMAGE_MAX_BYTES` and `REFERENCE_IMAGE_MAX_SIDE_PX`, and SHALL require alt text.
4. WHEN a picture is chosen, THE request form SHALL preview it the way it appears beside the player's canvas.
5. IF the server rejects a field, THEN THE request form SHALL show the message beside that field, including "That picture was flagged by moderation".
6. WHEN `admin.seedCampaign` succeeds, THE Console SHALL open the new Request in `draft`.
7. WHILE a Request is in `draft`, THE Console SHALL let staff edit every form field through `admin.requests.updateDraft`.
8. THE Request page SHALL show the next step as one button ("Publish", "Start voting", "Close voting", "Pin winners"), which calls `admin.advanceCampaign` with the current status as `expectedStatus`.
9. WHEN `admin.advanceCampaign` answers `CONFLICT`, THE Console SHALL reload the Request and say that someone else moved it.
10. THE Request page SHALL show the entries with their state, report count and, once voting has started, the conservative rank from ad-bounties.

#### Requirement 5: Moderation queue

**User Story:** As staff, I want one queue of drawings that need a decision, so that only safe drawings reach voting and the billboard.

##### Acceptance Criteria

1. THE Moderation queue SHALL list every Entry that is `pending`, or `hidden` by 3 or more reports, most reported first, then oldest first.
2. EACH queue item SHALL show the drawing at the billboard size, its Request, its report count, the time of the latest report and its moderation result.
3. THE queue SHALL offer approve and reject for a `pending` Entry, restore for a report-hidden Entry, and hide for any Entry.
4. WHEN staff act on an Entry, THE server SHALL apply the ad-bounties state change and an Admin_Audit row in one transaction.
5. WHEN an Entry leaves the queue, THE Console SHALL move focus to the next item.
6. THE queue SHALL be usable by keyboard with the shortcuts A (approve), R (reject), H (hide) and S (restore), each listed on screen.

#### Requirement 6: Rooms

**User Story:** As staff, I want to see live rooms and remove a bad actor, so that an open lobby stays friendly.

##### Acceptance Criteria

1. THE Rooms view SHALL list the public rooms from the Lobby with code, name, players of max, state (open, full, mid-match) and age, refreshed every 10 seconds and on demand.
2. THE Rooms view SHALL look up any room, public or private, by its 4-letter code.
3. WHEN staff open a room, THE Console SHALL show its host, settings and players with handle, hearts and guest or linked.
4. WHEN staff close a room with a Reason, THE server SHALL ask the Worker to end the room with no results recorded, and write an Admin_Audit row with the Worker's answer.
5. WHEN staff kick a player with a Reason, THE server SHALL ask the Worker to remove the player and bar them from that room, and write an Admin_Audit row with the answer.
6. IF the Worker does not answer within 5 seconds or the room is gone, THEN THE Console SHALL show the error and the room's latest state.
7. THE Rooms view SHALL never show room chat or strokes.

#### Requirement 7: Shop items

**User Story:** As staff, I want to add and change shop items without a deploy, so that limited drops and fixes go out the same day.

##### Acceptance Criteria

1. THE Shop view SHALL list every Item with art, name, kind, rarity, price in points or sponsor tier, stock left, units sold, end date and state (on sale, sold out, ended, retired).
2. THE Shop view SHALL filter by kind (tool, character, pen, frame), rarity and state, and search by name.
3. THE item form SHALL hold the catalogue fields of sponsor-and-cosmetics: id (set once), name, kind, rarity, price in points, stock, end date, daily free power-up, description and art.
4. WHEN staff save an Item, THE server SHALL validate it against the sponsor-and-cosmetics catalogue rules and store it with an Admin_Audit row holding the old and new values.
5. IF staff set stock below the units sold, THEN THE server SHALL reject the save with that number.
6. IF a limited Item has sold out or ended, THEN THE server SHALL reject a higher stock or a later end date, because such an Item stays unobtainable (S27).
7. WHEN staff change a price, THE new price SHALL apply only to later purchases.
8. WHEN staff retire an Item, THE server SHALL remove it from the shop for good, and players who own it SHALL keep it.
9. WHEN staff upload art, THE server SHALL accept PNG or WebP within `ITEM_ART_MAX_BYTES` (128 KiB) and `ITEM_ART_MAX_SIDE_PX` (512 px), checked from the bytes.
10. WHEN art is chosen, THE item form SHALL preview it on a shop card in Light and Dark.
11. THE item form SHALL let only a Super_Admin set or change an Item's sponsor tier, because it ties the Item to a real-money purchase (S32).

#### Requirement 8: Power-ups

**User Story:** As staff, I want to tune power-up prices and switch a power-up off, so that the economy can be balanced after a playtest.

##### Acceptance Criteria

1. THE Power-ups view SHALL list every Power_Up from the power-ups spec with its name, effect line, price in points, `enabled` switch, units bought and uses in the Date_Range.
2. THE Power-ups view SHALL let staff edit the price and the `enabled` switch, with an Admin_Audit row per save.
3. THE Console SHALL offer no way to create a Power_Up or edit its name, effect line or art, because these live in code (power-ups Requirement 1.4).
4. WHEN staff switch a Power_Up off, THE server SHALL refuse every buy and use of it with `power_up_not_allowed` and keep each player's Held_Stock for when it is switched on again (power-ups Requirement 1.6).
5. THE price SHALL be a whole number of points from 1 to 10,000. FOR `peek` and `hint`, THE server SHALL refuse a price at or below `POWER_UP_PRICE_FLOOR` (70) with `BAD_REQUEST`, so a power-up never pays for itself (power-ups Requirement 1.8, A35).

#### Requirement 9: Users

**User Story:** As staff, I want to find a player and fix their account, so that support requests and abuse get handled.

##### Acceptance Criteria

1. THE Users view SHALL find players by handle prefix (case-insensitive) or by exact user id, showing handle, id, guest or linked, provider, created date and a banned badge.
2. WHEN staff open a player, THE Console SHALL show their balance, points ledger, Daily runs, room matches, Request entries, vote count, inventory, Orders, feedback and ban history, each as its own paged section.
3. WHEN staff open a player, THE server SHALL write an Admin_Audit row with action `user.view`.
4. WHEN staff adjust points, THE form SHALL require a non-zero whole amount within plus or minus `ADMIN_POINTS_ADJUST_MAX` (5,000) and a Reason.
5. WHEN an adjustment is saved, THE server SHALL insert one points ledger row with reason `admin_adjust` and the Admin_Audit row in one transaction, then show the new balance.
6. IF an adjustment would make the balance negative, THEN THE server SHALL reject it and show the current balance.
7. THE adjust form SHALL send an idempotency key, so that a double click inserts one ledger row.
8. WHEN staff ban a player with a Reason, THE server SHALL record the ban, block the player's sign-in through the Supabase admin API, and write an Admin_Audit row.
9. WHILE a player is banned, THE server SHALL reject every player mutation from them with app code `banned`.
10. WHEN staff unban a player with a Reason, THE server SHALL end the ban, lift the Supabase block and write an Admin_Audit row.
11. IF an Admin targets their own account or another Admin with an adjustment or a ban, THEN THE server SHALL reject it with `BAD_REQUEST`.

#### Requirement 10: Feedback

**User Story:** As staff, I want to read and close out player feedback, so that nothing sent to us gets lost.

##### Acceptance Criteria

1. THE Feedback view SHALL list feedback with date, kind, score, page, message, sender handle when linked, and handled state.
2. THE Feedback view SHALL filter by Date_Range, kind, page and handled state, and search the message text.
3. THE Feedback view SHALL show counts per day and per page for the Date_Range.
4. WHEN staff mark an item handled or not handled, THE server SHALL store who and when, with an Admin_Audit row.
5. WHEN staff open the sender of an item, THE Console SHALL open that player in the Users view, which writes the `user.view` row.
6. THE server SHALL serve the staff feedback list only through `admin.feedback.list`, and the `feedback` router SHALL hold no staff route.

#### Requirement 11: Analytics and revenue

**User Story:** As the team, I want the brief's numbers in one place, so that we can judge the game against the kill criteria.

##### Acceptance Criteria

1. THE Overview SHALL show per day in the Date_Range: daily diggers, first-time players, activation rate, share rate, room matches finished and Request votes cast.
2. THE Overview SHALL compute daily diggers as distinct players with a stored ranked Daily round that date.
3. THE Overview SHALL compute the share rate as `share_copied` Product_Events divided by daily diggers, per day.
4. THE Overview SHALL compute the activation rate as first-time players with an `activated` Product_Event that day divided by players created that day.
5. THE Overview SHALL show the top 20 labels by count for a chosen date and round number.
6. THE Overview SHALL show per ad slot and day the impressions, the house cards shown and the house-card rate, from Product_Events.
7. THE Revenue view SHALL show per month the paid, refunded and disputed Orders with counts and amounts, grouped by sponsor tier, and net revenue as paid minus refunded.
8. THE Revenue view SHALL hold no refund action (S31).
9. WHEN a series has no rows, THE view SHALL show "No data" for it instead of a zero.
10. THE Overview SHALL show each number with its definition in a tooltip that the keyboard can reach.

#### Requirement 12: Super-admin screens

**User Story:** As the owner, I want to manage staff, read the audit log and check payments and flags, so that I keep control of the console.

##### Acceptance Criteria

1. THE Staff view SHALL list the Super_Admins from env, marked "Set in env" and read-only, and every Staff with handle, id, granted by and granted at.
2. THE Staff view SHALL grant staff to a linked player found by handle or id, and revoke staff or reset a Staff's factor after a confirmation, through the admin-access routes.
3. THE Audit view SHALL list Admin_Audit rows by Date_Range, actor, action, target and result, newest first, with the detail shown as formatted JSON.
4. THE Payments view SHALL list Orders whose provider status and stored status disagree, and Orders `pending` for more than 1 hour.
5. WHEN a Super_Admin presses "Check again" on an Order, THE server SHALL run the reconcile step for that Order through the payments port and write an Admin_Audit row with the outcome.
6. THE Flags view SHALL show each flag of the registry with its current value, its Safe_Default and where the value came from (Global Config, `FEATURE_FLAGS_OVERRIDE` or default), read-only.
7. THE server SHALL serve these four screens only through `superAdminProcedure`.

#### Requirement 13: Stored product events

**User Story:** As the team, I want the few events behind the brief's numbers stored first-party, so that the Overview works with PostHog unset.

##### Acceptance Criteria

1. THE analytics taxonomy in `packages/shared/analytics.ts` SHALL include the client events `activated`, `share_copied`, `impression` and `house_card_shown`.
2. WHEN `/api/analytics` accepts one of those events, THE server SHALL insert a Product_Event with the event name, the player id when a session exists, the ad slot name when given, and the time.
3. THE server SHALL store at most one `activated` Product_Event per player.
4. THE `product_events` table SHALL have row-level security on with no policy, and the retention job SHALL delete rows older than 400 days.
5. THE Product_Event insert SHALL not depend on PostHog being configured.

#### Requirement 14: Proof

**User Story:** As the owner, I want each screen proven end to end, so that the console works on demo day.

##### Acceptance Criteria

1. THE tests SHALL prove each admin write stores its change and its Admin_Audit row together, and stores neither when the write fails.
2. THE tests SHALL prove that a points adjustment with a repeated idempotency key inserts one ledger row.
3. THE tests SHALL prove that a banned player's mutations get app code `banned`, and work again after the unban.
4. THE tests SHALL prove the item rules of 7.5, 7.6 and 7.11, and the override rule of 2.6 and 2.9.
5. THE e2e tests SHALL sign in as a Staff with TOTP and walk each screen's main action at 375 px and 1440 px.

### Open questions

1. Is retiring an Item final? Recommended default: yes; a retired Item never returns to the shop, like a sold-out limited Item (S27).
2. How large may one points adjustment be? Recommended default: plus or minus 5,000, the largest sponsor bonus (A33).
3. Should the Overview count room matches started rather than finished? Recommended default: finished, from stored match results, until the Worker reports starts.
4. Should Super_Admins flip flags in the console? Recommended default: no; the Vercel dashboard stays the only writer (feature-flags).
5. Should staff export CSV? Recommended default: no.
6. Does staff-made item art need moderation? Recommended default: no; it is checked for type and size only, because only staff upload it.
7. May a draft Request be deleted? Recommended default: no; staff edit it instead, and an unpublished draft never reaches players.

## From admin-owner-gate

### Introduction

Owner-only console pages (`/admin/staff`, `/admin/audit`, `/admin/payments`, `/admin/flags`) must answer a Staff user with the Plain_404 and HTTP status 404, while every admin page shares one loading screen. A loading screen starts the response with status 200, so the owner check must run before rendering, in Proxy (Next.js 16 docs, loading.js, "Status codes"). Proxy must stay fast and must not query the database, so the Admin_Cookie carries the admin's role.

Goals: one admin loading screen; a real 404 for Staff on Owner_Routes. Non-goals: gating every `/admin` path in Proxy (the admin layout already 404s non-admins; owner decision 2026-12-02). Anti-goals: a database read in Proxy; any change to console URLs.

Related specs: [admin-access](../admin/requirements.md) (Admin_Cookie, roles, Plain_404), [admin-console](../admin/requirements.md) (screens).

### Glossary

- **Owner_Route**: A path equal to `/admin/staff`, `/admin/audit`, `/admin/payments` or `/admin/flags`, or starting with one of them followed by `/`.
- **Admin_Cookie**, **Plain_404**, **Super_Admin**, **Staff**: as in admin-access.
- **Proxy**: `src/proxy.ts`, which runs before any page, layout or loading screen.

### Requirements

#### Requirement 1: Role in the Admin_Cookie

**User Story:** As the owner, I want the admin cookie to say which role signed in, so that the owner check needs no database read.

##### Acceptance Criteria

1. WHEN the server issues an Admin_Cookie, THE SYSTEM SHALL sign the user id, TOTP time, expiry and role (`staff` or `super_admin`) with `ADMIN_SESSION_SECRET`.
2. IF a cookie's signature does not match, its role is not `staff` or `super_admin`, it has the wrong number of fields, or it has expired, THEN THE SYSTEM SHALL treat it as missing.
3. THE cookie sign and read functions SHALL not import the database client, so that Proxy can use them.

#### Requirement 2: Owner_Route gate in Proxy

**User Story:** As the owner, I want staff to get a real 404 on my pages, so that the console does not reveal which owner pages exist.

##### Acceptance Criteria

1. WHEN a request for an Owner_Route has no valid Admin_Cookie, or a valid one whose role is not `super_admin`, THE Proxy SHALL answer with the Plain_404 and HTTP status 404.
2. WHEN a request for an Owner_Route has a valid Admin_Cookie with role `super_admin`, THE Proxy SHALL let it through unchanged, apart from the existing request id.
3. THE Proxy SHALL not read the database.
4. THE Proxy SHALL keep setting `x-request-id` on every response, the 404 included.

#### Requirement 3: One loading screen

**User Story:** As an admin, I want every console page to show the same loading screen, so that pages feel instant.

##### Acceptance Criteria

1. THE SYSTEM SHALL have exactly one admin loading screen at `src/app/admin/loading.tsx`, covering every console page.
2. THE route groups `src/app/admin/(owner)` and `src/app/admin/(console)` SHALL not exist; every console page SHALL sit directly under `src/app/admin/`.
3. Console URLs SHALL not change.

#### Requirement 4: Database check stays

**User Story:** As the owner, I want a demoted admin blocked at once, so that a cookie issued before the change grants nothing.

##### Acceptance Criteria

1. THE admin layout SHALL keep `requireAdmin` and each Owner_Route page SHALL keep `requireSuperAdmin`, both reading the role fresh from the database.
2. WHEN the cookie's role and the database role differ, THE database role SHALL decide what the page renders. A Staff promoted to Super_Admin SHALL reach Owner_Routes after their next admin sign-in.
