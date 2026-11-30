# Implementation Plan: Doodle Requests and Billboard (frontend)

**Goal:** Build the screens of pillar 3 on top of the backend contract: the billboard, a Request page that shows the description and the optional reference picture, the draw screen, the vote duel and the admin queue.

**Architecture:** TanStack Query hooks wrap the `ads`, `votes` and `admin` tRPC routes. Presentational components take props and carry Storybook stories for their ready, loading, empty and error states. Thin connected components join hooks to presentational ones, and pages in `src/app/` render the connected components. Drawing, static and replay canvases come from canvas-engine; nothing here touches strokes directly.

**Tech Stack:** React 19, Next.js 16 App Router, tRPC 11 client with TanStack Query (`useTRPC` from `~/trpc/react`), Tailwind 4 tokens, `src/shared/components/ui/` primitives, Storybook 10, canvas-engine's React API.

**Spec:** `.kiro/specs/ad-bounties/requirements.md` and `design.md`. Backend plan: `.kiro/specs/ad-bounties/tasks.md` (Weishen, `@weishenl`). This file is Zhong Yan's. Screens come from `docs/product/ui-brief.md` (10 Billboard, 11 Request, 12 Draw request, 13 Vote duel, 17 Admin queue) and routes from the sitemap in `docs/product/experience.md`.

## Screens in this spec

| #   | Screen       | Route (decided here)     | Task |
| --- | ------------ | ------------------------ | ---- |
| 10  | Billboard    | `/board`                 | F2   |
| 11  | Request      | `/board/[campaign]`      | F3   |
| 12  | Draw request | `/board/[campaign]/draw` | F4   |
| 13  | Vote duel    | `/board/[campaign]/vote` | F5   |
| 17  | Admin queue  | `/admin`                 | F6   |

`[campaign]` is the Request uuid. In Next 16 a page receives `params: Promise<{ campaign: string }>`; await it. The sitemap lists `/board/[campaign]` as "Request description, draw, vote"; this plan gives draw and vote their own sub-routes so each screen has one job. Rename them freely, the plan names no component after the route.

Not in this plan (belongs to the app shell, Zhong Yan's call): the home-hub billboard strip (screen 1), the top bar and the nav tabs (Daily, Draw, Multiplayer, Shop, Profile; the Draw tab opens `/board`), the link account modal (screen 16; see F3 for the hook-in point), and UI to seed or advance a Request (`admin.seedCampaign` and `admin.advanceCampaign` have no screen in the brief; an admin calls them through the tRPC client until a screen is specified).

## Contract from backend

Frontend code imports only these. It never imports `~/server/**`, never builds a stroke by hand and never sends a player id.

| Name                                              | Where                                   | Type                                                                                                                                                                                                                                                         | Backend task |
| ------------------------------------------------- | --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------ |
| `ads.list`                                        | tRPC query, public, class `read`        | `{ campaignId?: string } -> BillboardResult`; unknown or draft id gives `NOT_FOUND`                                                                                                                                                                          | 11, 14       |
| `ads.submit`                                      | tRPC mutation, linked, class `adSubmit` | `{ campaignId: string; strokes: Drawing } -> SubmitAdResult`; errors `FORBIDDEN` ("This Request is not accepting drawings" or "Link your account to do this"), `CONFLICT` ("You already drew this Request"), `BAD_REQUEST`, `NOT_FOUND`, `TOO_MANY_REQUESTS` | 11, 14       |
| `ads.report`                                      | tRPC mutation, linked, class `write`    | `{ adId: string } -> { ok: true }`; `NOT_FOUND` when the drawing is not visible. No screen in the brief shows a report button; F5 adds one on each duel card                                                                                                 | 11, 14       |
| `votes.duel`                                      | tRPC query, linked, class `read`        | `{ campaignId: string; skip?: string[] } -> Duel`; `FORBIDDEN` "Voting is not open"; `skip` holds at most `MAX_SKIP_KEYS` pair keys                                                                                                                          | 12, 14       |
| `votes.cast`                                      | tRPC mutation, linked, class `vote`     | `{ campaignId: string; winnerId: string; loserId: string } -> { ok: true }`; `CONFLICT` when the pair was already voted; `BAD_REQUEST`; `FORBIDDEN` "Voting is not open"                                                                                     | 12, 14       |
| `admin.reviewReports`                             | tRPC query, admin, class `read`         | `void -> ReportedAd[]`: reported drawings and pending drawings (count 0 when unreported), most reported first                                                                                                                                                | 13, 14       |
| `admin.approveAd`                                 | tRPC mutation, admin, class `write`     | `{ adId: string } -> { ok: true }`; `CONFLICT` unless the drawing is `pending`                                                                                                                                                                               | 13, 14       |
| `admin.rejectAd`                                  | tRPC mutation, admin, class `write`     | `{ adId: string } -> { ok: true }`; `CONFLICT` unless the drawing is `pending`                                                                                                                                                                               | 13, 14       |
| `admin.hideAd`                                    | tRPC mutation, admin, class `write`     | `{ adId: string } -> { ok: true }`; repeatable                                                                                                                                                                                                               | 13, 14       |
| Types                                             | `~/features/ad-bounties`                | `BillboardResult`, `BillboardCampaign` (with `description`, `requesterName`, `link`, `referenceImage`), `BillboardAd`, `Duel`, `DuelAd`, `ReportedAd`, `SubmitAdResult`, `CampaignStatus`, `ModerationVerdict`                                               | 6, 8         |
| Constants                                         | `~/features/ad-bounties`                | `AD_ROUND_MS` (30 000), `MAX_AD_DURATION_MS` (35 000), `MAX_SKIP_KEYS` (20), `REQUEST_DESCRIPTION_MAX_CHARS` (140)                                                                                                                                           | 6, 8         |
| `pairKey`                                         | `~/features/ad-bounties`                | `(a: string, b: string) => string`; the key to put in `skip`                                                                                                                                                                                                 | 5, 8         |
| `appendSkipKey`, `castOutcome`, `slotSizeForRank` | `~/features/ad-bounties`                | `(keys, key) => string[]` keeping the `MAX_SKIP_KEYS` newest; `(errorCode?) => "next" \| "error"` with `CONFLICT` as `"next"`; `(rank) => "1x1" \| "2x1" \| "2x2"`                                                                                           | 8            |
| `RouterOutputs`                                   | `~/trpc/react`                          | inferred from `AppRouter`, for tRPC-shaped mock data in stories (platform `RouterInputs`/`RouterOutputs` export)                                                                                                                                             | platform     |

From canvas-engine (`~/features/canvas-engine`, exported by its frontend plan): `Drawing`, `Stroke`, `useDrawingCanvas`, `DrawingController`, `DrawingCanvas`, `ToolDock`, `StaticCanvas`, `ReplayCanvas`, `makeFakeDrawing`, `CANVAS_WIDTH`, `CANVAS_HEIGHT`. From platform: `ensureGuestSession` is already run by the tRPC provider, so every visitor has a session; a guest on a linked route gets `FORBIDDEN` with the message `Link your account to do this`.

## Global Constraints

- Verification is `make typecheck`, `make lint`, `make anti-slop` and Storybook stories. No Playwright and no `*.test.tsx` (no jsdom in this repo). Each task lists the exact commands.
- `"use client"` files never import `~/server/**` or `server-only` (AGENTS.md); call the backend through `useTRPC` from `~/trpc/react`.
- Other features import Doodle Requests only through `~/features/ad-bounties`; `src/app/**` pages import UI from that barrel. Inside the feature use relative imports.
- Tokens come from `packages/shared/tokens.ts`; primitives from `src/shared/components/ui/` (`button`, `card`, `dialog`, `badge`, `skeleton`, `tabs`, `sonner`). No raw hex, no raw `<button>` or `<input>` (the `brand-*` ast-grep rules). No visual direction is chosen in this plan: layout, type, motion and decoration are Zhong Yan's.
- Every screen has ready, loading, empty and error states where they apply (`ui-brief.md`). Loading uses `Skeleton`; errors show the server's message and a Retry button where a retry makes sense. Every control is reachable by keyboard and has an accessible name (`experience.md`).
- Player-facing copy (every string, accessible name and story title a player can see) never uses the words ad, ads, advert, sponsor, brand or bounty (decision S58). Say "Request", "Doodle Requests", "drawing" and "Requested by <name>". Identifiers, file names and routes keep their names.
- Copy voice is short, playful and clear; buttons are verbs (`ui-brief.md`). No claim copy: show the Request's reward cosmetic name and image as given (9.2, 9.5).
- A requester link opens with `target="_blank"` and `rel="noopener noreferrer"` (`design.md` "Rules left to the builder").
- Blind duels: the vote screen never shows an artist, a rating or a vote count, and the DOM, story data and tRPC mocks carry none of them (4.7, 5.7).
- `ABD/index.ts` is created by backend task 8 with the pure exports. Each task below adds only its own UI export lines under the `// UI exports` comment, and nothing above it (backend task 8's test checks exactly that, not that the file ends with the comment). `ABD` means `src/features/ad-bounties`.
- The `vote` analytics event is added to `packages/shared/analytics.ts` by backend task 12 only; this plan sends no analytics event and edits no file under `packages/shared/`.
- `/admin` is owned by this plan (F6); the platform plan leaves it out of the app-shell list.
- Story files sit next to the component as `<name>.stories.tsx`, `title` like `AdBounties/BillboardSlot`, with `Meta` and `StoryObj` from `@storybook/react` (see `src/features/_example/components/example-list.stories.tsx`). Presentational components take data as props, so a story needs no tRPC. Use `makeFakeDrawing(seed)` for strokes. Connected components and pages get no story.
- Commits: Conventional Commits, no AI trailers. Stage explicit paths and commit with `git commit -m "..." -- <paths>`; never `git add -A`, `git add .` or `git commit -a`.
- Paths marked (planned) do not exist yet; the task that lists them under `create` makes them.

## Review Focus

Input classes the spec implies; each task's manual check covers its own line:

- A guest taps Draw, Vote or Report and the server answers `FORBIDDEN` "Link your account to do this": the screen shows that message and the link-account hook-in (F3 defines it), never a blank page or a generic error (F3, F4, F5).
- Two quick taps on the same duel card: one `votes.cast` call, the second tap is ignored while the first is pending, and a `CONFLICT` answer silently fetches the next duel (F5).
- The 30 s round ends mid-stroke: the canvas stops accepting ink at 0, Submit stays usable, and what is submitted never runs past `MAX_AD_DURATION_MS` (F4).
- A billboard with no pinned drawings, a Request with no drawings, and a duel pool that runs out each show their own empty state with a next step, not an empty box (F2, F3, F5).
- A pinned drawing whose strokes replay on hover: keyboard focus also starts the replay, and a visitor who prefers reduced motion sees the final frame (canvas-engine's `ReplayCanvas` handles the preference; F2 passes `playing` from focus and hover only) (F2).

## Tasks

- [ ] F1. Data hooks
  - Files: create `ABD/hooks/use-billboard.ts`, `ABD/hooks/use-duel.ts`, `ABD/hooks/use-submit-ad.ts`, `ABD/hooks/use-admin-queue.ts`, `ABD/hooks/use-countdown.ts` (all planned)
  - Consumes: `useTRPC` (`~/trpc/react`), `useQuery`, `useMutation`, `useQueryClient` from `@tanstack/react-query`; types and `pairKey`, `MAX_SKIP_KEYS`, `appendSkipKey`, `castOutcome` from the barrel (backend tasks 6, 8; their unit tests live there); routes of the Contract table
  - Produces: `useBillboard(campaignId?: string): UseQueryResult<BillboardResult>` (`trpc.ads.list.queryOptions`, `retry: false` on `NOT_FOUND`); `useDuel(campaignId: string): { duel: Duel | undefined; isLoading: boolean; error: TRPCClientErrorLike | null; voted: number; pick(winnerId: string): void; skip(): void; isCasting: boolean; refetch(): void }`, holding `skip` pair keys and the vote count in `useState` for this visit only (5.9: skipping calls no route; the list is updated with `appendSkipKey` from the barrel, which keeps the `MAX_SKIP_KEYS` newest keys), querying with `staleTime: 0` and `gcTime: 0` so a revisit never shows a stale pair, ignoring `pick` while `isCasting`, and deciding what a `votes.cast` result means with `castOutcome(error?.data?.code)` (`"next"` for success and for `CONFLICT`, which fetches the next duel); `useSubmitAd(): UseMutationResult<SubmitAdResult, TRPCClientErrorLike, { campaignId: string; strokes: Drawing }>` that invalidates `ads.list` on success; `useAdminQueue(): { reports: ReportedAd[] | undefined; isLoading: boolean; error: ...; approve(adId): void; reject(adId): void; hide(adId): void; isPending: boolean }` that invalidates `admin.reviewReports` after each mutation; `useCountdown(target: Date | string): { msLeft: number; done: boolean }` ticking once per second via `setInterval`, cleared on unmount, computed from `Date.now()` each tick (no drift counter)
  - Step 1: write the failing check: `git grep -n "useBillboard" ABD/hooks`; expected no match
  - Step 2: write the five hooks as above; each file starts with `"use client";`
  - Step 3: run `make typecheck`, `make lint`, `make anti-slop`; expected PASS (the boundary rule holds: no `~/server` import)
  - Step 4: run `git grep -n "useBillboard" ABD/hooks`; expected one definition
  - Step 5: commit `feat(ad-bounties): add billboard, duel, submit and admin hooks`
  - _Requirements: 2.1, 2.2, 2.3, 3.1, 4.1, 4.8, 5.1, 5.9, 8.3, 8.5, 8.7_

- [ ] F2. Billboard screen (10)
  - Files: create `ABD/components/billboard-slot.tsx`, `ABD/components/billboard-slot.stories.tsx`, `ABD/components/billboard-grid.tsx`, `ABD/components/billboard-grid.stories.tsx`, `ABD/components/campaign-strip.tsx`, `ABD/components/campaign-strip.stories.tsx`, `ABD/components/billboard-view.tsx`, `src/app/board/page.tsx` (all planned); modify `ABD/index.ts` (under `// UI exports`)
  - Consumes: `useBillboard`, `useCountdown` (F1); `ReplayCanvas` from `~/features/canvas-engine`; `BillboardAd`, `BillboardCampaign`; `Card`, `Badge`, `Skeleton`, `Button` primitives
  - Produces: `BillboardSlot({ ad: BillboardAd; size: "1x1" | "2x1" | "2x2" }): JSX.Element` (a replaying drawing with the artist handle and character, the small line "Requested by <name>" when the Request has a requester name, and the requester link when it has one; replay plays on hover and keyboard focus, `playing` is that state); slot size from `slotSizeForRank(rank)` in the barrel (backend task 8, unit-tested there; the UI decides slot size from rank, the server returns rank only, 2.10; to change the mapping, change that function and its test); `BillboardGrid({ ads: BillboardAd[] }): JSX.Element` (rank order, empty state with a call to action); `CampaignStrip({ campaigns: BillboardCampaign[] }): JSX.Element` (live and voting Requests, each linking to `/board/<id>` with status and a countdown to the relevant end); `BillboardView(): JSX.Element` (connected: `useBillboard()` with loading, error with Retry, empty); `/board` page renders `BillboardView`. Barrel lines: `export { BillboardView } from "./components/billboard-view";`
  - Step 1: write the failing check: `git grep -n "BillboardView" src/app/board`; expected no match
  - Step 2: build the components. Stories: `BillboardSlot` Ready (each size), `BillboardGrid` Ready, Empty and Loading (skeleton); `CampaignStrip` Ready (one live, one voting) and Empty. The deleted-artist case is a story: handle `Unknown ghost` (2.8).
  - Step 3: run `make typecheck`, `make lint`, `make anti-slop`, `make knip`; expected PASS
  - Step 4: run `make stories-build`; expected exit 0 with the three new story files listed in the output
  - Step 5: manual check, not automated: with `make dev`, `bun scripts/seed-campaign.ts` run once (backend task 15) and the seeded Request advanced to `pinned` by an admin, open `/board`: pinned drawings replay on hover and on Tab focus, the requester link opens in a new tab, a visitor with no session still sees the page (2.1), and with the database empty the empty state shows
  - Step 6: commit `feat(ad-bounties): add the billboard screen`
  - _Requirements: 2.1, 2.2, 2.4, 2.7, 2.8, 2.9, 2.10, 9.4_

- [ ] F3. Request screen (11)
  - Files: create `ABD/components/campaign-panel.tsx`, `ABD/components/campaign-panel.stories.tsx`, `ABD/components/campaign-view.tsx`, `ABD/components/link-required-notice.tsx`, `ABD/components/link-required-notice.stories.tsx`, `src/app/board/[campaign]/page.tsx` (all planned); modify `ABD/index.ts`
  - Consumes: `useBillboard(campaignId)`, `useCountdown` (F1); `BillboardGrid` (F2); `CampaignStatus`; `Button` as a link
  - Produces: `CampaignPanel({ campaign: BillboardCampaign; pinned: BillboardAd[] }): JSX.Element` showing the description (as a text node), the reference picture beside it when `referenceImage` is not null (an `img` with the given `alt`, a fixed maximum display size, `loading="lazy"`), the small line "Requested by <name>" when present, the reward cosmetic (as given), the requester link when present, a countdown (to `endsAt` while `live`, to `votingEndsAt` while `voting`), a Draw button enabled only when `status === "live"`, a Vote button enabled only when `status === "voting"`, and the pinned drawings in a `BillboardGrid` when `status === "pinned"`; disabled buttons say why in text, not only by colour. `LinkRequiredNotice({ message: string; onLink?: () => void }): JSX.Element`, the single hook-in point for the link-account modal (`onLink` is wired by the app shell; until it exists the notice shows the server's message and no button). `CampaignView({ campaignId }): JSX.Element` (connected; `NOT_FOUND` shows "This grave is empty" with a way back to `/board`). Barrel line for `CampaignView` and `LinkRequiredNotice`.
  - Step 1: write the failing check: `git grep -n "CampaignView" src/app/board`; expected no match
  - Step 2: build. Stories: `CampaignPanel` Live (with picture), LiveNoPicture, Voting, Pinned (with drawings), PinnedEmpty (no drawings), each with the reward cosmetic, plus one with no requester name; `LinkRequiredNotice` Ready and WithButton.
  - Step 3: run `make typecheck`, `make lint`, `make anti-slop`, `make knip`; expected PASS
  - Step 4: run `make stories-build`; expected exit 0
  - Step 5: manual check: open `/board/<id>` for a live, a voting and a pinned Request, and a random uuid (expect the not-found state); the Draw and Vote buttons are enabled only in their phase
  - Step 6: commit `feat(ad-bounties): add the campaign screen`
  - _Requirements: 2.3, 2.6, 2.7, 9.1, 9.4_

- [ ] F4. Draw screen (12)
  - Files: create `ABD/components/draw-ad-screen.tsx`, `ABD/components/draw-ad-form.tsx`, `ABD/components/draw-ad-form.stories.tsx`, `src/app/board/[campaign]/draw/page.tsx` (all planned); modify `ABD/index.ts`
  - Consumes: `useSubmitAd`, `useBillboard(campaignId)`, `useCountdown` (F1); `useDrawingCanvas`, `DrawingCanvas`, `ToolDock`, `DrawingController` from `~/features/canvas-engine`; `AD_ROUND_MS`; `LinkRequiredNotice` (F3)
  - Produces: `DrawAdForm(props: { description: string; requesterName: string | null; referenceImage: { url: string; alt: string } | null; controller: DrawingController; msLeft: number; started: boolean; onStart(): void; onSubmit(): void; isSubmitting: boolean; error: string | null; submitted: SubmitAdResult | null }): JSX.Element` (presentational: the description pinned above the canvas and the reference picture beside it from 640 px up, or in a collapsible panel above the canvas on a phone, the timer, Start, Submit, the result message); `DrawAdScreen({ campaignId }): JSX.Element` (connected). Behaviour of the connected screen: the 30 s timer (`AD_ROUND_MS`) starts when the player presses Start, so the recorded time never exceeds 30 000 ms; at 0 the controller's `disabled` option is set and no more ink is accepted; Submit is enabled once there is at least one stroke; Submit sends `controller.snapshot()` to `ads.submit` (the field is `strokes`); on success it shows "Submitted" plus the moderation state in words (a `pending` drawing reads as awaiting review, since a failed moderation call leaves the drawing `pending`) and a link back to the Request; errors show the server message (`This Request is not accepting drawings`, `You already drew this Request`, a rate-limit message for `TOO_MANY_REQUESTS`, `Link your account to do this` through `LinkRequiredNotice`). If the Request is not `live`, the screen shows the Request page's reason instead of a canvas. Barrel line for `DrawAdScreen`.
  - Step 1: write the failing check: `git grep -n "DrawAdScreen" src/app/board`; expected no match
  - Step 2: build. Stories for `DrawAdForm` (given a stub controller object typed as `DrawingController`, with `makeFakeDrawing` strokes): BeforeStart, Drawing (msLeft 12 000), TimeUp (msLeft 0, Submit enabled), Submitting, Submitted (pending), ErrorAlreadyEntered, ErrorNotAccepting, LinkRequired, WithPicture (picture beside the canvas), NoPicture (description only), LongDescription (140 characters) and PhoneWidth (picture in the collapsible panel).
  - Step 3: run `make typecheck`, `make lint`, `make anti-slop`, `make knip`; expected PASS
  - Step 4: run `make stories-build`; expected exit 0
  - Step 5: manual check: as a linked player on a live Request: Start, draw, let the clock run to 0 mid-stroke (ink stops), Submit; a second Submit shows the "You already drew this Request" message; as a guest the link notice shows; the keyboard shortcuts from canvas-engine (B, E, Z) work and Enter submits
  - Step 6: commit `feat(ad-bounties): add the draw screen`
  - _Requirements: 3.1, 3.2, 3.4, 3.6, 3.7, 3.8, 3.10, 8.2_

- [ ] F5. Vote duel screen (13)
  - Files: create `ABD/components/duel-card.tsx`, `ABD/components/duel-card.stories.tsx`, `ABD/components/vote-duel.tsx`, `ABD/components/vote-duel.stories.tsx`, `ABD/components/vote-duel-view.tsx`, `src/app/board/[campaign]/vote/page.tsx` (all planned); modify `ABD/index.ts`
  - Consumes: `useDuel` (F1); `useMutation` for `ads.report`; `StaticCanvas` from `~/features/canvas-engine`; `DuelAd`, `Duel`; `LinkRequiredNotice` (F3)
  - Produces: `DuelCard({ ad: DuelAd; label: string; disabled: boolean; onPick(): void; onReport(): void }): JSX.Element` (a static drawing, a pick button with an accessible name, a Report button); `VoteDuel({ duel: Duel; voted: number; isCasting: boolean; onPick(winnerId: string): void; onSkip(): void; onReport(adId: string): void }): JSX.Element` (two cards side by side, stacked under 640 px; Skip; "N voted" progress; `{ done: true }` shows the pool-finished state with a way back to `/board/<id>`); `VoteDuelView({ campaignId }): JSX.Element` (connected: `useDuel`, `ads.report`, states: loading, `Voting is not open` message with a way back, error with Retry, link-required). A report that answers `NOT_FOUND` is treated as already handled; a successful report shows a toast and fetches the next duel. Nothing rendered, stored in props or in story data names an artist, rating or count (4.7). Barrel line for `VoteDuelView`.
  - Step 1: write the failing check: `git grep -n "VoteDuelView" src/app/board`; expected no match
  - Step 2: build. Stories: `DuelCard` Ready and Disabled; `VoteDuel` Ready, Casting, Done, and a phone-width story using the viewport parameter.
  - Step 3: run `make typecheck`, `make lint`, `make anti-slop`, `make knip`; expected PASS
  - Step 4: run `make stories-build`; expected exit 0
  - Step 5: manual check: seed a Request (backend task 15) and open `/board/<id>/vote` as a linked player: vote through all pairs until the done state; double-tap one card and confirm one request in the network panel; Skip never repeats the skipped pair until the pool runs out; the page source and network responses contain no handle, Elo or count
  - Step 6: commit `feat(ad-bounties): add the vote duel screen`
  - _Requirements: 4.1, 4.2, 4.5, 4.6, 4.7, 4.8, 5.1, 5.3, 5.7, 5.9, 8.6_

- [ ] F6. Admin queue screen (17)
  - Files: create `ABD/components/admin-ad-card.tsx`, `ABD/components/admin-ad-card.stories.tsx`, `ABD/components/admin-ad-queue.tsx`, `ABD/components/admin-ad-queue.stories.tsx`, `ABD/components/admin-ad-queue-view.tsx`, `src/app/admin/page.tsx` (all planned); modify `ABD/index.ts`
  - Consumes: `useAdminQueue` (F1); `StaticCanvas` from canvas-engine; `ReportedAd`; `Badge`, `Button`, `Card`
  - Produces: `AdminAdCard({ ad: ReportedAd; onApprove(): void; onReject(): void; onHide(): void; disabled: boolean }): JSX.Element` (drawing, report count, state badge; Approve and Reject enabled only when `state === "pending"`, Hide always enabled and repeatable); `AdminAdQueue({ reports: ReportedAd[]; ... }): JSX.Element` (most reported first, as the server returns them; empty state "Nothing reported"); `AdminAdQueueView(): JSX.Element` (connected; a non-admin sees the server's `FORBIDDEN` message, a guest sees the link notice). `/admin` renders it. Barrel line for `AdminAdQueueView`. The queue shows what `admin.reviewReports` returns: reported drawings and every `pending` drawing, a pending drawing with no report showing count 0 (8.7), so a new drawing can be approved without a report.
  - Step 1: write the failing check: `git grep -n "AdminAdQueueView" src/app/admin`; expected no match
  - Step 2: build. Stories: `AdminAdCard` Pending, Approved, Hidden, Busy; `AdminAdQueue` Ready (three drawings with counts 5, 3, 1), Empty.
  - Step 3: run `make typecheck`, `make lint`, `make anti-slop`, `make knip`; expected PASS
  - Step 4: run `make stories-build`; expected exit 0
  - Step 5: manual check: as a linked player submit a drawing, then as an admin on the allowlist table open `/admin` and see it listed as `pending` with count 0, approve it; report a seeded drawing from three linked accounts (auto-hide at 3, 8.8), open `/admin`, see it listed with count 3 and state `hidden`; approving it is disabled; as a linked non-admin the page shows the forbidden message
  - Step 6: commit `feat(ad-bounties): add the admin ad queue`
  - _Requirements: 8.3, 8.5, 8.7, 8.10_

- [ ] F7. Final gates (frontend files)
  - Files: none (fix only what a gate reports, inside this plan's files)
  - Consumes: F1 to F6
  - Step 1: run `make typecheck`, `make lint`, `make anti-slop`, `make policy`; expected exit 0 each
  - Step 2: run `make knip`; expected no unused file among this plan's files and no unused export on `ABD/index.ts`
  - Step 3: run `make stories-build`; expected exit 0 with the story files of F2 to F6 listed
  - Step 4: run `git grep -n "\.test\.tsx\|playwright" -- ABD src/app/board src/app/admin`; expected no output. Run `git grep -n "console\." -- ABD src/app/board src/app/admin`; expected no output.
  - Step 5: run `git status --short` and confirm only paths from this plan changed (barrel `ABD/index.ts` only below `// UI exports`)
  - Step 6: if a gate forced a change, commit `fix(ad-bounties): satisfy frontend gates` with the exact changed paths; otherwise no commit
  - _Requirements: 2.10_
