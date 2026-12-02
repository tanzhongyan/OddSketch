# Implementation Plan: Doodle Requests and Billboard (frontend)

**Goal:** Build the Draw tab screens on the contract shapes. `/board` shows the open Requests first and the pinned wall on a cork board. The Request page, draw screen and vote screen show the reference picture large beside the canvas or the duel.

**Architecture:** Screens read the `RequestsPort` through `useRequestsPort`. The fixture port serves them until fe-be-contract swaps in the tRPC port, with no screen change. Presentational components take props and carry stories. Connected components join hooks to them, and pages in `src/app/board/` render the connected components.

**Tech Stack:** React 19, Next.js 16 App Router, TanStack Query, Tailwind 4 tokens, crayon primitives in `src/shared/components/crayon/`, canvas-engine's React API, Storybook, Playwright with `@axe-core/playwright`.

**Spec:** `.kiro/specs/ad-bounties/requirements.md` (requirements 12 and 13) and `design.md` ("Screens"). Backend plan: `.kiro/specs/ad-bounties/tasks.md`. Every ticket here is built by Claude Opus 5.5 (S55). Zhong Yan owns the screens (A20).

## Screens

| Screen       | Route                    | Ticket |
| ------------ | ------------------------ | ------ |
| Board        | `/board`                 | F3     |
| Request      | `/board/[campaign]`      | F4     |
| Draw request | `/board/[campaign]/draw` | F4     |
| Vote duel    | `/board/[campaign]/vote` | F5     |

The admin Requests screen and the request form belong to admin-console Requirement 4, and the moderation queue to Requirement 5. The home page notice board belongs to app-shell-and-comfort; F2 only lifts its cork board look into a shared primitive.

## Contract used

The screens import only these. They never import `~/server/**` and never send a player id.

| Name                                                                                      | Where                    | Backend ticket |
| ----------------------------------------------------------------------------------------- | ------------------------ | -------------- |
| `DoodleRequest` (with `prizes`, `referenceImage`), `PinnedDrawing` (with `place`), `Duel` | `@repo/shared/contract`  | 5              |
| `VOTE_MIN_DUELS`, `REQUEST_DESCRIPTION_MAX_CHARS`, `MAX_SKIP_KEYS`, `MAX_AD_DURATION_MS`  | `@repo/shared/contract`  | 5              |
| App codes `request_not_open`, `link_required`                                             | `@repo/shared/contract`  | 5              |
| `pairKey`, `appendSkipKey`, `castOutcome`, `slotSizeForRank`, `formatPrizes`              | `~/features/ad-bounties` | 9, F1          |

## Global Constraints

- `ABD` means `src/features/ad-bounties`.
- `"use client"` files never import `~/server/**` or `server-only`.
- Tokens from `packages/shared/tokens.ts`, primitives from `src/shared/components/ui/` and `src/shared/components/crayon/`. No raw hex, no raw `<button>` or `<input>`.
- Player-facing copy never uses ad, ads, advert, sponsor, brand or bounty (S58). It says "Request", "drawing" and "Requested by <name>".
- Blind duels: the vote screen never shows an artist, a rating or a vote count, in the DOM, props or story data.
- A requester link opens with `target="_blank"` and `rel="noopener noreferrer"`.
- Every screen has ready, loading, empty and error states, keyboard access and accessible names.
- Each UI ticket extends `e2e/board.spec.ts` with its click-through and axe checks. The axe loop covers 375 px and 1440 px, each in Light and Dark (`page.emulateMedia({ colorScheme })`).
- Proof for UI tickets runs against `make dev` on the fixture port: `node scripts/playwright-run.mjs board`.
- F1 starts after backend ticket 5 (the contract change) merges. F3 to F5 follow F1, and F3 follows F2.
- Barrel `ABD/index.ts`: pure names above `// UI exports`, screens below it.
- Commits: Conventional Commits, explicit paths, never `git add -A`.
- Shared files: app-shell-and-comfort tickets 5 (sign-in body in `link-required-notice.tsx`, `draw-ad-form.tsx` and `vote-duel-view.tsx`), 9 (`RatingAsk` in `vote-duel-view.tsx`) and 10 (`AdSlot slot="board-wall"` in the empty `pinned-wall.tsx`, after F3, which builds 12.6) edit this feature; rebase on them, do not redo them.

## Review Focus

- A Request with no reference picture: the card and the draw screen keep the same layout with the crayon "?" frame.
- A 140-character description on a 375 px card: it wraps, and the action button stays in view without scrolling the card.
- The draw screen on a 375 px phone after Start: the picture collapses to a thumbnail, and "Show picture" opens it without covering the timer.
- A voter who taps one side fast: one `votes.cast` per duel, and a `CONFLICT` moves on silently.
- An empty wall shows the house card; a wall with one pinned drawing shows one slot, not an empty grid.

## Tasks

- [x] F1. (FE, Opus 5.5) Fixture data and hooks on the contract shape
  - Files: modify `ABD/types.ts` (re-export the contract types), `ABD/lib/fixture-port.ts`, `ABD/lib/fixture-port.test.ts`, `ABD/lib/client-rules.ts` (add `formatPrizes`), `ABD/lib/client-rules.test.ts`, `ABD/hooks/*.ts`, `ABD/testing/story-data.ts`, `ABD/index.ts`, and every `ABD/components/*.tsx` that reads `brand`, `brief`, `link` or `prize` (field renames only); create `public/requests/cocoa-ghost.webp`, `public/requests/haunted-loaf.webp`, `public/requests/gloomy-gum.webp` (fictional crayon pictures, each under 256 KiB and 1024 px a side)
  - Produces: fixture Requests with prize lists and reference pictures, and one Request without a picture. Pinned drawings carry `place`. `formatPrizes(prizes, catalogue)` returns the prize lines of the design. The fixture port raises `request_not_open` outside each phase. The current screens read `description`, `requesterName`, `requesterLink` and `prizes`.
  - Click-through: at 375 px and 1440 px, in Light and Dark, open `/board` and the cocoa ghost Request. Read its description, requester line and prize lines. Press "Draw it" and submit one stroke. Vote one duel on the haunted loaf Request. Run the axe check on `/board` at both widths and themes.
  - Proof: `bun run test:unit src/features/ad-bounties/lib`
  - _Requirements: 2.3, 2.5, 8.1, 12.13_

- [x] F2. (FE, Opus 5.5) Cork board primitive
  - Files: create `src/shared/components/crayon/cork-board.tsx`, `src/shared/components/crayon/cork-board.stories.tsx`; modify `src/features/home-hill/components/home-modes.tsx` (`NoticeBoard` renders `CorkBoard`), `e2e/board.spec.ts` (the home notice board links to `/board`, and the axe check on `/`)
  - Produces: `CorkBoard({ title?, children, className? })` with the cork panel, wooden frame and two posts of the home notice board; the home board looks the same as before
  - Click-through: at 375 px and 1440 px, in Light and Dark, open `/` and compare the notice board with the `CorkBoard` story. Open the Doodle Requests link from the board. Run the axe check on `/` at both widths and themes.
  - Proof: `node scripts/playwright-run.mjs board`
  - _Requirements: 12.5_

- [x] F3. (FE, Opus 5.5) Board layout
  - Files: create `ABD/components/request-card.tsx`, `ABD/components/request-card.stories.tsx`, `ABD/components/reference-picture.tsx`, `ABD/components/reference-picture.stories.tsx`, `ABD/components/prize-list.tsx`, `ABD/components/prize-list.stories.tsx`, `ABD/components/pinned-wall.tsx`, `ABD/components/pinned-wall.stories.tsx`; modify `ABD/components/billboard-view.tsx`, `ABD/components/billboard-slot.tsx` (place ribbon), `ABD/components/request-screen.tsx`, `src/app/board/page.tsx`, `ABD/index.ts`, `e2e/board.spec.ts`; delete `ABD/components/campaign-strip.tsx`, `campaign-strip.stories.tsx` and `requests-workspace.tsx`
  - Produces: `/board` with open Request cards as the main column, in 1, 2 or 3 columns by width, soonest end first. Each card has a large `ReferencePicture`, the description, `RequesterLine`, `PrizeList`, the time left and "Draw it" or "Vote". `PinnedWall` follows on `CorkBoard`, with place ribbons and replay on hover and focus. The empty wall keeps one wide box that app-shell-and-comfort ticket 10 fills with `AdSlot`. A no-open-Request state points to the wall.
  - Click-through: at 375 px and 1440 px, in Light and Dark, open `/board` and read the first card's prize list. Pick an open Request by its "Draw it" button and land on its page. Go back, scroll to the pinned wall and Tab to a pinned drawing to watch it replay. Run the axe check on `/board` at both widths and themes.
  - Proof: `node scripts/playwright-run.mjs board`
  - _Requirements: 2.8, 2.9, 11.2, 12.1, 12.2, 12.3, 12.4, 12.5, 12.7, 12.8, 12.13, 12.14_

- [ ] F4. (FE, Opus 5.5) Request page and draw screen
  - Files: create `ABD/components/request-detail.tsx`, `ABD/components/request-detail.stories.tsx`; modify `ABD/components/campaign-view.tsx`, `ABD/components/draw-ad-form.tsx`, `ABD/components/draw-ad-form.stories.tsx`, `ABD/components/draw-ad-screen.tsx`, `src/app/board/[campaign]/page.tsx`, `src/app/board/[campaign]/draw/page.tsx`, `e2e/board.spec.ts`; delete `ABD/components/campaign-panel.tsx` and `campaign-panel.stories.tsx`
  - Produces: `RequestDetail` with the picture large, description, requester, prizes, time left and the phase action. While `live` it says "Voting opens when drawing closes". The draw screen puts the picture beside the canvas from 1024 px and above it below that. On a phone the picture collapses to a thumbnail with "Show picture" after Start.
  - Click-through: at 375 px and 1440 px, in Light and Dark, open `/board`, pick the cocoa ghost Request and see its picture large. Press "Draw it", press Start and draw three strokes. On the phone, open and close "Show picture". Submit and read the result. Open the Request without a picture and check the frame keeps its size. Run the axe check on the Request page and draw screen at both widths and themes.
  - Proof: `node scripts/playwright-run.mjs board`
  - _Requirements: 11.12, 12.9, 12.10, 12.11, 12.12, 12.13, 12.14_

- [ ] F5. (FE, Opus 5.5) Vote screen with "How voting works"
  - Files: create `ABD/components/how-voting-works.tsx`, `ABD/components/how-voting-works.stories.tsx`; modify `ABD/components/vote-duel.tsx`, `ABD/components/vote-duel.stories.tsx`, `ABD/components/vote-duel-view.tsx`, `ABD/components/duel-card.tsx`, `src/app/board/[campaign]/vote/page.tsx`, `e2e/board.spec.ts`
  - Produces: the picture and description beside the duel from 1024 px, and above it below that. The drawings sit side by side from 640 px. `HowVotingWorks` is open on the first visit and collapsible, with the design's copy, the number from `VOTE_MIN_DUELS`, and the vote points line from `VOTE_POINTS` and `VOTE_POINTS_DAILY_MAX`. The screen shows the duels-judged count, a done state with a way back, and "Voting is not open yet" for a `live` Request.
  - Click-through: at 375 px and 1440 px, in Light and Dark, open `/board`, pick the haunted loaf Request and press "Vote". Read the "How voting works" note, including "Each counted vote earns 2 points when the Request closes, up to 40 a day". Vote ten duels with mixed left and right picks and one skip, then see "10 judged". Reload and check the note starts collapsed. Run the axe check on the vote screen at both widths and themes.
  - Proof: `node scripts/playwright-run.mjs board`
  - _Requirements: 4.14, 13.1, 13.2, 13.3, 13.4, 13.5, 13.6, 13.7, 13.8, 13.9, 13.10, 13.11, 12.14_

- [ ] F6. (FE, Opus 5.5) Frontend gates
  - Files: none; fix only what a gate reports, inside this plan's files
  - Produces: green gates; `git grep -n "CampaignStrip\|RequestsWorkspace\|CampaignPanel" src` prints nothing
  - Click-through: at 375 px and 1440 px, in Light and Dark, walk the whole flow once. Open `/board`, pick an open Request, see its picture, then draw and submit. Read the note, vote ten duels, then view the pinned wall. Run the full axe loop of `e2e/board.spec.ts`.
  - Proof: `make check`
  - _Requirements: 12.14_
