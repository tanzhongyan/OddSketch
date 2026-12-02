# Implementation Plan: app-shell-and-comfort

**Goal:** Add sign-in and an account menu to the header, feedback on every page, a rating ask after a session and one shared billboard slot. Rebuild the home page with the scribble layer, a village that names every room and the Request board. Replace the Dark palette, take the site URL from env and rewrite the legal copy.

**Architecture:** `src/shared/` shells take feature parts as props, and `src/app/layout.tsx` joins them. A new `account` feature holds the header menu because it needs both auth and shop. Pure rules live in small files with unit and property tests: `readAuthReturn`, `resolveSiteUrl`, `askDue`, `nextSlotView`, `scribble.ts`, `layoutVillage`, `featuredRequest`. Components stay presentational where they can, with a connected wrapper on top.

**Tech Stack:** Next.js 16 App Router, React 19, TypeScript strict, tRPC 11, Tailwind CSS 4 tokens, Base UI primitives, Supabase JS, Vitest, `fast-check`, Playwright with `@axe-core/playwright`, Storybook. No new dependency.

**Spec:** `.kiro/specs/app-shell-and-comfort/requirements.md` and `design.md`.

**Side:** every ticket is FE (Zhong Yan, `@tanzhongyan`) except ticket 7, which changes the contract and needs both owners, and ticket 16, which is BE (Weishen, `@weishenl`). UI tickets are built by Claude Opus 5.5 (decision S55).

## Global Constraints

- Gates: `make verify` while working, `make check` before merging.
- Open `docs/design/prototypes/dir-2.html` and `docs/design/DESIGN.md` first. Take colours only from token names; never write a raw hex in product code.
- Every UI ticket passes its click-through check at 375 by 812 and 1440 by 900, in Light and in Dark. It also passes the axe check on every screen and state it touches. Screenshots alone never count.
- A `(FE, non-UI)` ticket changes no screen, so it has no click-through check.
- Every animation has a reduced-motion version; timings come from `docs/design/motion-and-strata.md` or the design.
- `src/shared/` never imports a feature. Features import each other only through `~/features/<name>`.
- Tests target public contracts only. Existing tests change only for the contract changes named in a ticket.
- Home and Draw copy never uses the words ad, ads, advert, sponsor, brand or bounty (decision S58).
- Commits: Conventional Commits, explicit paths, never `git add -A`.
- Shared files: tickets 8 and 10 edit `src/features/daily-dig/components/daily-round.tsx` after daily-dig F12, F14 and F16, and before daily-dig F18. Ticket 12 edits `src/features/home-hill/copy.ts` after daily-dig F12 changes its Daily line.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1", "2", "3", "4", "7", "16"] },
    { "id": 1, "tasks": ["5", "8", "10", "12", "13"] },
    { "id": 2, "tasks": ["6", "9", "11", "14"] },
    { "id": 3, "tasks": ["15"] }
  ]
}
```

| Task | Needs                                                                                                                        |
| ---- | ---------------------------------------------------------------------------------------------------------------------------- |
| 1    | nothing                                                                                                                      |
| 2    | nothing                                                                                                                      |
| 3    | nothing                                                                                                                      |
| 4    | nothing                                                                                                                      |
| 5    | 4                                                                                                                            |
| 6    | 4, 5                                                                                                                         |
| 7    | nothing; merges as its own pull request before 9                                                                             |
| 8    | nothing                                                                                                                      |
| 9    | 7, 8                                                                                                                         |
| 10   | feature-flags Requirement 1 (the `sponsor_page` read) for the page wiring; ad-bounties F3 (`pinned-wall.tsx`)                |
| 11   | 10, the impression route of adblock-monetisation Requirement 1.4                                                             |
| 12   | 3 (the scribble tokens)                                                                                                      |
| 13   | ghost-rooms Requirement 3 exports (`roomCardState`, `sortRoomCards`, the Room_Card type)                                     |
| 14   | 10                                                                                                                           |
| 15   | 11, 13, 14; ghost-rooms `useRoomList`; the daily-dig summary read; the ad-bounties open Request read; fe-be-contract task 17 |
| 16   | fe-be-contract task 19.9 (`account.mergeGuest` in `routeContract`); platform ledger and `players` table                      |

## Tasks

- [x] 1. (FE, non-UI) Site URL from env
  - Files: modify `src/shared/config/env.js`, `src/shared/config/site.ts`, `src/features/daily-dig/share.ts`, `src/features/daily-dig/components/share-card.ts`, `src/features/daily-dig/index.ts`; create `src/shared/config/site.test.ts` and a no-domain scan test in `src/shared/config/`
  - Files, tests changed for the named contract change (`SHARE_URL` removed): `src/features/daily-dig/share.test.ts`, `src/features/daily-dig/share.property.test.ts`, `src/features/daily-dig/components/share-card.test.ts`
  - Produces: `resolveSiteUrl`, `site.url`, `site.host`; `NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL` in the client schema and `runtimeEnv`; the production boot error "Set NEXT_PUBLIC_SITE_URL or deploy on Vercel"; the share text and card print `site.host`; `SHARE_URL` and `SITE_URL_FALLBACK` gone; property P6; the scan test fails on the product domain written anywhere under `src/` or `packages/`
  - Proof: `bun run test:unit src/shared/config src/features/daily-dig`
  - _Requirements: 13.1, 13.2, 13.3, 13.4, 13.5, 13.6_

- [x] 2. (FE, Opus 5.5) Plain-language legal copy
  - Files: modify `src/shared/config/site.ts` (`site.legal.terms`, `privacy`, `refund`, `effectiveDate`); create a legal copy test in `src/shared/config/`
  - Produces: the Terms, Privacy and Refunds drafts of the design, word for word; the test fails on a file name with an extension, "subscription" or "billing portal" in any legal string
  - Proof: `bun run test:unit src/shared/config`
  - Check: at 375 and 1440, in Light and Dark, open `/terms`, `/privacy` and `/refund`; read every section, including the Age line with 13 or older and the parent or guardian rule; see no age gate screen anywhere; follow the contact address link; tab through the page and see each focus ring; run axe on all three
  - _Requirements: 14.1, 14.2, 14.3, 14.4, 14.5, 14.6, 14.7, 14.8, 14.9_

- [x] 3. (FE, Opus 5.5) Dark palette and scribble tokens
  - Files: modify `packages/shared/tokens.ts`, `packages/shared/tokens.test.ts`, `docs/design/DESIGN.md` (section 1 Dark row, section 2 Dark columns, the Dark contrast column, the Home world row's Dark values, a new "Scribble crayons" table, the section 4 phone row); regenerate `src/styles/generated/tokens.css` with `make tokens`
  - Produces: the Dark values of the design table; tokens `scribble-1` to `scribble-5`; the tokens test checks the Dark surface chroma ceiling of 0.03 and the 12:1 to 16:1 band for Dark body text on paper, and still checks DESIGN.md against `tokens.ts`
  - Proof: `make verify`
  - Check: in Dark at 375 and 1440, scribble on the home sky; play one Daily round to its dig; open the shop, pick an item and equip it; join a room from `/rooms`; open the Account_Panel. Repeat the same path in Light and confirm nothing changed there. Use the Dark path for five minutes at 1440 and record in the pull request whether any purple surface is larger than a button or anything glares. Run axe on each screen
  - _Requirements: 12.1, 12.2, 12.3, 12.4, 12.5, 12.6, 12.7, 12.8, 15.4_

- [x] 4. (FE, non-UI) Auth client: switch player, sign out and the return URL
  - Files: modify `src/features/auth/client.ts`, `src/features/auth/index.ts`, `src/features/auth/client.test.ts`; create the planned `use-sign-in.ts` in `src/features/auth/`
  - Produces: `signInWithProvider` (keeps the Guest's access token under `oddsketch-guest-merge` first), `takeGuestMergeToken`, `signOut`, `readAuthReturn`, `clearAuthReturn`, `useSignIn` (calls `account.mergeGuest` once on a `linked` return with a kept token and shows the merge toasts); `linkProvider` stores the attempted provider in sessionStorage; property P8; unit cases for every row of the `readAuthReturn` table and for a kept token removed on every return
  - Proof: `bun run test:unit src/features/auth`
  - _Requirements: 1.3, 1.5, 1.6, 1.7, 1.8, 2.5, 16.1, 16.11, 16.12_

- [x] 5. (FE, Opus 5.5) One sign-in body for every prompt
  - Files: modify `src/shared/components/crayon/link-cta.tsx` and `link-cta.stories.tsx`; create `src/shared/components/crayon/link-cta.test.tsx`; modify `src/features/shop/components/link-dialog.tsx`, `src/features/shop/components/shop-client.tsx`, `src/features/ad-bounties/components/link-required-notice.tsx` and its story, `src/features/ad-bounties/components/draw-ad-form.tsx`, `src/features/ad-bounties/components/vote-duel-view.tsx`, `src/features/profile/components/profile-client.tsx`
  - Produces: `LinkCtaView` with the conflict step and `density`; the connected `LinkCta` wrapper deleted; the shop Redeem prompt and the Request draw and vote prompts render `LinkCtaView` with `useSignIn` and keep their own note; the Profile "Save your bones" card replaced by the guest line; the admin queue keeps its message-only notice
  - Proof: `bun run test:unit src/shared/components/crayon/link-cta.test.tsx`
  - Check: at 375 and 1440, in Light and Dark: as a guest on `/shop?scenario=guest`, pick Big Spoon and press Redeem, see "Save your bones" with Google and Discord; on a Request press "Draw it" as a guest and see the same body; open a vote screen as a guest and see it too; open `/profile` as a guest and read the guest line; open the conflict story and press "Stay a guest"; run axe on each
  - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 1.6_

- [x] 6. (FE, Opus 5.5) Account menu in the header
  - Files: run `make new-feature name=account`; create in `src/features/account/` the planned `use-account.ts`, `components/account-menu.tsx`, `components/account-panel.tsx`, a story for each state and a static markup test of `AccountPanelView`; modify `src/shared/components/site-header.tsx`, `src/shared/components/nav-links.tsx` (compact tabs from 700 to 1179 px), `src/app/layout.tsx`; create the planned `e2e/shell.spec.ts`
  - Produces: `AccountMenu`, `AccountPanelView`, `useAccount`; `SiteHeader` takes `account`; the header layouts per width of the design; the sign-in, conflict, failure and sign-out toasts; stories for loading, guest, linked, conflict and error; the e2e spec covers the guest panel, the linked panel on the shop fixture scenarios, Escape returning focus, no sideways scroll from 360 to 1920 px, and axe at 375 and 1440 in both themes
  - Proof: `bunx playwright test e2e/shell.spec.ts` with `make dev` running
  - Check: at 375 and 1440, in Light and Dark: as a guest tap "Sign in" in the header, see both providers and, at 375, the Theme row, then switch to Dark from the panel; with the linked fixture open the avatar menu, read the handle, provider and points, follow "Profile" and come back, press "Sign out" and read the toast; drag the window from 360 to 1920 px and see no sideways scroll; press Escape and see focus return to the Account_Button; on the conflict fixture read "Your guest points and items move to that player.", press "Switch to that player", come back on the merge fixture and read "Signed in as <handle>. Your guest points and items came with you.", then repeat on the failed-merge fixture and read "Your guest points stayed behind."; run axe with the panel open
  - _Requirements: 1.1, 1.2, 1.4, 1.5, 1.6, 1.9, 16.11, 16.12, 2.1, 2.2, 2.3, 2.4, 2.6, 2.7, 2.8, 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 15.1, 15.2_

- [x] 7. (Both) Feedback rating kind in the contract
  - Files: modify `packages/shared/contract/api/feedback.ts`, `packages/shared/contract/api/api.test.ts`, `packages/shared/contract/fixtures/routes.ts`, `src/features/feedback/schemas/feedback.ts`, `src/features/feedback/server/router.ts`
  - Files, test changed for this named contract change: `src/features/feedback/server/router.db.test.ts` (the `nps` score case becomes a `rating` score case)
  - Produces: `FEEDBACK_KINDS` with `rating` and without `nps`; `submitFeedbackSchema` as the discriminated union of the design; the router stores `score` for a rating and `null` for a note; a contract test that a rating takes an empty body and a note does not
  - Proof: `make test`
  - _Requirements: 6.6_
  - Done: the feature copy `src/features/feedback/schemas/feedback.ts` is deleted rather than changed; the router reads `submitFeedbackSchema` from `@repo/shared/contract` (fe-be-contract K7).

- [x] 8. (FE, Opus 5.5) Feedback dock on every page
  - Files: create the planned `use-floating-dock.ts` in `src/shared/hooks/` and its test; create `src/features/feedback/components/feedback-dock.tsx` and its story; modify `src/features/feedback/components/feedback-dialog.tsx` (trigger prop and copy), `src/features/feedback/index.ts`, `src/app/layout.tsx`, `src/app/terms/page.tsx`, `src/app/privacy/page.tsx`, `src/app/refund/page.tsx`, `src/shared/components/site-footer.tsx` (the `action` prop goes)
  - Files, one hook call each: `src/features/daily-dig/components/daily-round.tsx` (`useDockHidden` while the timer runs), `src/features/ghost-rooms/components/room-screen.tsx` (`useDockHidden` while playing), `src/features/shop/components/try-it-on.tsx` (`useDockRaise` for the phone buy bar)
  - Produces: `FeedbackDock` in the root layout; `useDockHidden`, `useDockRaise`, `useDockState`; the new dialog copy; the legal pages without a feedback button; `e2e/shell.spec.ts` sends a Bug note from home and from `/terms`
  - Proof: `bunx playwright test e2e/shell.spec.ts` with `make dev` running
  - Check: at 375 and 1440, in Light and Dark: on `/`, `/rooms`, `/shop`, `/profile` and `/terms` tap the dock, pick Bug, type a note, send it, read the toast and see focus back on the dock; start a Daily round and see the dock gone until the round ends; on `/shop` at 375 pick an item and see the dock above the buy bar; run axe with the dialog open
  - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 5.7, 5.8, 5.9_

- [x] 9. (FE, Opus 5.5) Rating ask after a session
  - Files: create the planned `ask-rules.ts` in `src/features/feedback/` and its test, `src/features/feedback/components/rating-ask.tsx` with a story and a static markup test; modify `src/features/feedback/index.ts`
  - Files, one render call each: `src/features/daily-dig/components/daily-summary.tsx` (after the share button, ranked run only), `src/features/ghost-rooms/components/match-end.tsx` (after the standings), `src/features/ad-bounties/components/vote-duel-view.tsx` (a vote end state after `VOTE_SESSION_SIZE` votes or when no duel is left after one vote)
  - Produces: `RatingAsk`, `askDue`, `utcDay`, `VOTE_SESSION_SIZE`; property P7; the polite announcement; the "Thanks. That helps." state
  - Proof: `bun run test:unit src/features/feedback`
  - Check: at 375 and 1440, in Light and Dark: finish a 7-round fixture run and see the card after the share button; pick "Loved it", type a note, press Send and read the thanks; finish a practice run the same day and see no card; clear the storage key, play the scripted mock room match to the end with `make mock-rooms` running, see the card after the standings and press "Not now"; cast 10 votes and see the end state with the card; listen for the announcement with a screen reader; run axe on each end screen
  - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7, 6.8, 6.9_

- [x] 10. (FE, Opus 5.5) Shared billboard slot
  - Files: create the planned `ad-slot.tsx`, `ad-slot-rules.ts`, `ad-slot-rules.test.ts`, `ad-slot.test.tsx` and `ad-slot.stories.tsx` in `src/shared/components/`; modify `src/shared/components/crayon/billboard-card.tsx` (shape and the hide button), `packages/shared/analytics.ts` (`impression`, `house_card_shown`), `src/features/daily-dig/components/daily-round.tsx` (render `AdSlot`, delete `SUPPORTER_HREF`), `src/features/daily-dig/components/daily-summary.tsx` (render `AdSlot slot="daily-summary"` after the share button), `src/features/ad-bounties/components/pinned-wall.tsx` (the empty wall renders `AdSlot slot="board-wall"`), `src/app/daily/page.tsx` and `src/app/board/page.tsx` (read `sponsor_page`, pass `supportHref`)
  - Produces: `AdSlot`, `AD_SLOTS`, `SlotName`, `nextSlotView`; the House_Card and Board_Card views; one House_Card per page; the 7-day hide; property P5; a markup test that the server frame has the registry size and no class, id or data attribute with the banned words
  - Proof: `bun run test:unit src/shared/components/ad-slot-rules.test.ts`
  - Check: at 375 and 1440, in Light and Dark: open `/daily` and see the House_Card in the side slot at 1440; press "Hide for a week" and see the Board_Card in the same box with no jump; reload and see the Board_Card again; clear storage, turn `sponsor_page` off in `FEATURE_FLAGS_OVERRIDE` and see the plain-text line; open `/board` with an empty pinned wall and see the House_Card in the wall's box; open each AdSlot story; run axe on each view
  - _Requirements: 7.1, 7.2, 7.4, 7.5, 7.6, 7.7, 7.8, 7.10, 7.11; ad-bounties 12.6_

- [x] 11. (FE, Opus 5.5) Pinned drawing in a slot
  - Files: create `PinnedDrawingSlot` in `src/features/ad-bounties/components/` with a story and a static markup test; modify `src/features/ad-bounties/index.ts`
  - Produces: `PinnedDrawingSlot` renders `AdSlot` with a `ReplayCanvas`, the artist line and the requester line, and reports impressions through the impression route; the wide and tall shapes both fit the drawing at 4:3
  - Proof: `bun run test:unit src/features/ad-bounties/components`
  - Check: at 375 and 1440, in Light and Dark: open the story with a pinned drawing, hover it and see it replay; block the drawing request in DevTools and see the House_Card take the same box after 10 seconds; run axe on both states
  - _Requirements: 7.3, 7.9_

- [x] 12. (FE, Opus 5.5) Scribble layer
  - Files: create the planned `scribble.ts` and `scribble.test.ts` in `src/features/home-hill/`, and `components/scribble-layer.tsx`; modify `src/features/home-hill/components/home-modes.tsx` (`data-paper` markers, mount the layer), `src/features/home-hill/copy.ts` (intro line), `src/features/home-hill/copy.test.ts`; create the planned `e2e/home.spec.ts`
  - Produces: `ScribbleLayer`, `strokeAlpha`, `rasterize`, `grainSkips`, `addStroke`, `canStart`; properties P3 and P4; the e2e spec drags on the sky and finds crayon pixels, drags from the Daily button and finds none, and swipes up with touch emulation and sees the page scroll
  - Proof: `bun run test:unit src/features/home-hill`
  - Check: at 1440, in Light and Dark, drag a loop on the sky and watch it hold for 12 seconds and fade out by 14; start a drag on the Daily button and see no stroke and the link still work; at 375 with touch emulation swipe up on the grass and see the page scroll, then drag sideways and see a stroke; turn on reduced motion and see a stroke vanish at once at 14 seconds; draw, go to `/daily` and back, and see clean paper; switch the theme and see the next stroke use the other palette; run axe on home
  - _Requirements: 8.7, 9.1, 9.2, 9.3, 9.4, 9.5, 9.6, 9.7, 9.8, 9.9, 9.10, 9.11, 9.12, 9.13, 15.3_

- [x] 13. (FE, Opus 5.5) Village for every public room
  - Files: rewrite `src/features/home-hill/components/village.tsx`; create the planned `village-layout.ts` and `village-layout.test.ts` in `src/features/home-hill/`; modify `src/features/home-hill/components/home-modes.tsx`, `src/features/home-hill/components/home-modes.stories.tsx` (0, 1, 6, 7, 12, 15 and 20 rooms), `src/features/home-hill/copy.ts` (the Room_Card type from ghost-rooms replaces `HomeRoom`), `docs/design/DESIGN.md` (the Home world row's village text)
  - Produces: `layoutVillage`, `villageColumns`; the string-tag and plank layouts; `StackedVillage` lists every room; the accessible names of the design; properties P1 and P2; `MAX_HOUSES` and the tag caps gone
  - Proof: `bun run test:unit src/features/home-hill/village-layout.test.ts`
  - Check: at 375 and 1440, in Light and Dark, open the village stories at 0, 1, 6, 7, 12, 15 and 20 rooms and read every name; tab through every house; join an open room; open a mid-match room and arrive as a spectator; see a full room skipped by Tab and read as "full"; at 1440 by 900 see no vertical scroll with 15 rooms and at most 80 px with 20; run axe on each story
  - _Requirements: 8.3, 8.4, 10.1, 10.2, 10.3, 10.4, 10.5, 10.6, 10.7, 10.8, 10.9, 10.10, 10.11_

- [x] 14. (FE, Opus 5.5) Request board and home billboard slot
  - Files: create the planned `notice-board.tsx` in `src/features/home-hill/components/`, and the planned `featured-request.ts` and its test in `src/features/home-hill/`; modify `src/features/home-hill/components/home-modes.tsx` (the Doodle Requests place of the design, the reward tag removed, the `home-billboard` slot added), `src/features/home-hill/copy.ts`, `src/features/home-hill/copy.test.ts`, `src/features/home-hill/demo.ts`
  - Produces: `NoticeBoard`, `featuredRequest`, the new `HomeRequest`; the prize line; the phase-based primary action; the empty board line; the copy test covers every board string
  - Proof: `bun run test:unit src/features/home-hill`
  - Check: at 375 and 1440, in Light and Dark, open the home stories for a drawing-phase Request with a reference picture, a voting-phase Request and no Request; follow "Draw it", "Vote on drawings" and "See all Requests"; see the House_Card in the home slot; at 1440 by 900 with 6 rooms see no vertical scroll; run axe on each story
  - _Requirements: 8.1, 8.2, 8.5, 8.6, 8.8, 11.1, 11.2, 11.3, 11.4, 11.5, 11.6, 11.7, 11.8, 11.9_

- [x] 15. (FE, Opus 5.5) Home reads live data
  - Files: modify `src/app/page.tsx` (drop the `env.NODE_ENV` switch, read `sponsor_page`), `src/features/home-hill/index.ts`, `src/features/home-hill/components/home-modes.tsx` (client islands for the rooms, the dig tag and the board); move the demo data into the home stories and fixture ports; extend `e2e/home.spec.ts`
  - Produces: the home page on `useRoomList`, the daily-dig summary read, the ad-bounties open Request read and `PinnedDrawingSlot`; no demo data in a page
  - Proof: `bunx playwright test e2e/home.spec.ts` with `make dev` and `make mock-rooms` running
  - Check: at 375 and 1440, in Light and Dark, with `make mock-rooms` and local Supabase running: open home and see the live rooms; create a public room in another tab and see its house appear with its name; play one Daily round and see the dig tag move to round 2; see the open Request on the board and its pinned drawing in the slot; run axe on home
  - _Requirements: 8.9, 8.10, 10.1_

- [x] 16. (BE) Guest merge route
  - Files: modify `src/server/db/schema.ts` (`players.merged_into`, `players.merged_at`) and run `make db-generate`; `src/features/points/server/ledger.ts` (`LEDGER_REASONS` gains `guest_merge`); create `src/features/auth/server/merge-guest.ts`, `src/features/auth/server/account-router.ts`, `src/features/auth/server/merge-guest.db.test.ts`; add `account` to `src/server/api/root.ts`
  - Produces: `account.mergeGuest` (linked, `write`) with `.input` and `.output` from `routeContract`; `mergeGuest` of the design: token check, both rows locked in id order, one `guest_merge` row pair, items moved without duplicates or starters, `merged_into` set, the anonymous user deleted after commit; property P9; db tests for two racing calls, a repeat, a missing Guest row, daily rounds moved except on a date both played and `guest_token_invalid` for a linked, expired or own token
  - Proof: `bun run test src/features/auth/server/merge-guest.db.test.ts`
  - _Requirements: 16.2, 16.3, 16.4, 16.5, 16.6, 16.7, 16.8, 16.9, 16.10, 16.13, 16.14_

- [x] 16.1 (BE) Guest merge moves daily rounds
  - Files: modify `src/features/auth/server/merge-guest.ts` (move the Guest's `daily_submissions` rows on dates the player has not played) and `src/features/auth/server/merge-guest.db.test.ts` (tests and property P10)
  - Produces: the daily-round move of design "Guest merge" step 4b; tests for rounds moved on unplayed dates, rounds kept on a shared date, no `daily_streak` row written, and P10
  - Proof: `bun run test src/features/auth/server/merge-guest.db.test.ts`
  - _Requirements: 16.7, 16.14_
