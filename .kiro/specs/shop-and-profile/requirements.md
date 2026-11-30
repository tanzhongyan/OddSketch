# Requirements: Shop, Profile and Crayon Hill (frontend)

## Introduction

This spec covers three player-facing surfaces that have no screens yet: the cosmetics shop at `/shop`, the profile at `/profile`, and the crayon hill on the home page at `/`. It builds on the contract routes `cosmetics.list`, `cosmetics.buy`, `cosmetics.equip` and `profile.me` (`packages/shared/contract/api/cosmetics.ts`, `packages/shared/contract/api/profile.ts`, defaults K1 to K3 in `.kiro/specs/fe-be-contract/design.md`). The backend half is `.kiro/specs/sponsor-and-cosmetics/requirements.md`. Visuals follow `docs/design/DESIGN.md` and the Crayon World prototype `docs/design/prototypes/dir-2.html`. Catalogue content is in `docs/design/cosmetics.md`. Flows and routes are in `docs/product/experience.md`.

Owner: Zhong Yan (`@tanzhongyan`). Backend owner: Weishen (`@weishenl`).

## Glossary

- **Catalogue**: the list of cosmetics returned by `cosmetics.list`. Kinds are `tool`, `character`, `pen`, `frame`.
- **Starter item**: a free cosmetic with inventory source `starter`, owned by everyone.
- **Sponsor exclusive**: a cosmetic with `pricePoints: null` and a `sponsorTier`. It is never bought with points.
- **Guest**: an anonymous Supabase user. **Linked**: a user with a Google or Discord identity on the same id.
- **Hill**: the home scene with one landmark per mode.

## Requirements

### Requirement 1: Shop page

**User story:** As a player, I want to browse cosmetics and spend my points, so that my doodler looks the way I like.

1. THE `/shop` page SHALL list the catalogue grouped by kind, in the order Tools, Characters, Pens, Frames, one section per kind with a label tag heading.
2. EACH item card SHALL show the image, name, rarity chip and one state: price in points, Owned, Equipped, or Sold out.
3. WHEN `pricePoints` is a number and the item is not owned, THE card SHALL show a Buy button that opens a confirm dialog naming the item, its price and the balance after purchase.
4. WHEN the player confirms, THE page SHALL call `cosmetics.buy` with a fresh `idempotencyKey` uuid, reuse the same key on a retry of the same confirm, and update balance and inventory from the response.
5. WHEN the balance is below the price, THE Buy button SHALL stay enabled only to explain, and show "Need N more points". It SHALL NOT call the server.
6. WHEN the server answers `insufficient_points`, `sold_out` or `already_owned`, THE page SHALL refetch `cosmetics.list` and show a plain toast for that code.
7. WHEN an item has `stock` that is a number, THE card SHALL show "N left"; at zero it SHALL read Sold out and have no Buy button.
8. WHEN an item has `pricePoints: null`, THE card SHALL show the gold look and a "Sponsor exclusive" tag with a link to `/sponsor` instead of a price. The sponsor surface is the only place that uses the words sponsor and brand (decision S58).
9. THE page SHALL show the points balance in the header and update it after a purchase without a reload.
10. WHEN the `cosmetics_shop` flag is off, THE page SHALL render a "Shop is closed for now" empty page with a link home and SHALL NOT call `cosmetics.buy`. See Requirement 6.

### Requirement 2: Shop for guests

1. A guest SHALL see the full catalogue and their balance.
2. WHEN a guest presses Buy, THE page SHALL open the "Save your bones" link modal (flow F5) instead of the confirm dialog, and after a successful link SHALL return to the same item with the confirm dialog open.
3. A guest SHALL be able to equip owned items (starter set) because `cosmetics.equip` is a protected route.

### Requirement 3: Equipping

1. EACH owned, not revoked item SHALL show an Equip button. The equipped item of each kind SHALL show Equipped and no button.
2. WHEN the player presses Equip, THE page SHALL call `cosmetics.equip` and move the Equipped mark optimistically, rolling back with a toast on an error.
3. A revoked item SHALL NOT show Equip and SHALL read "Refunded".
4. THE Equipped item SHALL show on the profile card and (where the feature exists) on the Daily scene and the canvas dock without another request.

### Requirement 4: Profile page

**User story:** As a player, I want one page with my progress, so that I can see what I earned and what I wear.

1. THE `/profile` page SHALL show a profile card: handle, equipped frame around the equipped character, and a Guest or Linked tag with the provider name when linked.
2. THE page SHALL show the points balance (`cosmetics.list.balance`) and the current streak (`daily.history` is not enough; use `daily.summary.streak` of the latest played date, or 0).
3. THE page SHALL show daily history from `daily.history` `{ limit: 30 }`: date, total metres, layer name and rounds played, newest first, with an empty state "Nothing dug yet" and a link to `/daily`.
4. THE page SHALL show stats: days played, best depth, room wins and room matches from `profile.me`.
5. THE page SHALL show an inventory section of owned items grouped by kind with Equip actions as in Requirement 3.
6. WHILE the player is a guest, THE page SHALL show a link CTA card "Save your bones" with Google and Discord buttons through `linkProvider` from `~/features/auth`, and a line that room wins are not stored for guests.
7. WHEN the player is linked, THE CTA SHALL be replaced by the provider name and no unlink control.
8. THE page SHALL NOT show another player's data.

### Requirement 5: Crayon hill on the home page

**User story:** As a visitor, I want the home page to show the three game modes as places on a hill, so that I know where to go.

1. THE home page SHALL show a hill scene with three landmarks: a shaft for Daily, a house for Ghost Rooms and a signboard for Doodle Requests. Each landmark SHALL be a link to `/daily`, `/rooms` and `/board`.
2. EACH landmark SHALL be paired with a `ModeCard` (`src/shared/components/crayon/mode-card.tsx`) carrying the mode name, one line and the action. Below the `md` breakpoint the cards stack and the hill becomes a decorative banner above them.
3. THE scene SHALL be decorative. Its SVG SHALL be `aria-hidden`. The links and cards SHALL be the only interactive elements and SHALL be reachable in reading order Daily, Rooms, Requests.
4. THE Daily card SHALL show the streak from `profile.me` data when available and "Today's run is ready" otherwise.
5. THE scene SHALL use light spooky touches only: a few ghost wisps and a moon in Dark theme, a pumpkin on the Rooms house. No gore, no dark overlays that lower contrast.
6. WHEN `prefers-reduced-motion: reduce` is set, THE scene SHALL not animate. Otherwise at most three slow loops (wisp bob, smoke, moon glow) run with CSS only and pause when the tab is hidden.
7. THE home copy SHALL NOT use the words ad, ads, advert, sponsor, brand or bounty (decision S58). The Requests card says "Doodle Requests".
8. THE hill SHALL be a server component with no client JavaScript. It SHALL cause no layout shift and SHALL be usable at 360 px wide.

### Requirement 6: Feature flag and states

1. THE flag `cosmetics_shop` SHALL be read on the server (feature-flags spec) and passed to the shop page as a boolean. The Shop tab SHALL stay visible and lead to the closed page.
2. EVERY data region SHALL have loading, empty, error and ready states (states table in `design.md`). Errors SHALL give a plain message and a Retry button. A 404 or 500 uses the existing not-found and error pages.

### Requirement 7: Ports and fixtures

1. THE UI SHALL depend on two ports, `ShopPort` and `ProfilePort`, and SHALL NOT import `~/server/**`.
2. FIRST implementation SHALL be fixture adapters built from `routeContract` fixtures in `packages/shared/contract/fixtures/routes.ts`, selected while no backend route exists. THE tRPC adapters SHALL replace them with no change to components.
3. THE fixture adapters SHALL support `insufficient_points`, `sold_out`, `already_owned` and `link_required` through a scenario switch used by stories and e2e.

### Requirement 8: Accessibility

1. EVERY control SHALL be keyboard reachable with a visible focus ring from `src/shared/components/crayon/focus.ts`.
2. THE confirm dialog SHALL trap focus, close on Escape and return focus to the Buy button.
3. STATE changes (bought, equipped, error) SHALL be announced through `announcer.ts` in the crayon folder.
4. TEXT and tokens SHALL pass `make contrast`. State SHALL never rely on colour alone: Owned, Equipped and Sold out are text.
5. ITEM images SHALL have `alt` equal to the item name; the hill scene is decorative.

### Requirement 9: Testing

1. PURE view-model functions (`groupByKind`, `itemState`, `canAfford`) SHALL have unit tests.
2. EACH presentational component SHALL have Storybook stories for its states.
3. E2E SHALL cover: guest sees link prompt on Buy; linked buy lowers balance; equip persists after reload; shop flag off; home hill links and axe pass.

## Out of scope

- Sponsor page and checkout (`.kiro/specs/sponsor-and-cosmetics/`, `.kiro/specs/payments-provider-port/`).
- Selling points for money. Players never buy points.
- Backend routes and tables. They are Weishen's, defined by the contract and `.kiro/specs/sponsor-and-cosmetics/requirements.md`.
- Unlinking an account, deleting a profile, avatars from uploads.

## Open questions

| #   | Question                                                            | Default used here                                                                                                   |
| --- | ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| P1  | Is the streak read from `daily.summary` or a field on `profile.me`? | Use `daily.summary` of the latest played date. Weishen may add `streak` to `profile.me`; the port hides the change. |
| P2  | Does a guest keep points when linking?                              | Yes, same user id (spike S3). The page refetches after link.                                                        |
| P3  | Is there a `/sponsor` route yet?                                    | Link target only; the page is owned by sponsor-and-cosmetics.                                                       |
