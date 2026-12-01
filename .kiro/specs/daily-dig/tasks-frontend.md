# Implementation Plan: daily-dig (frontend)

**Goal:** Build the `/daily` page: the 7-round run of 30-second rounds (round with its "Things that count" list, power-up button and `Bury it` button, dig or fail beat, "what others drew"), the end-of-day summary with the share card and the "Dug with help" mark, the shaft down to the core floor and the Daily ad slots, on top of the backend's pure modules and `daily` router.

**Architecture:** Presentational components take plain props (a round view, a result, a distribution, a summary) so Storybook can feed them fake data. One hook, `useDailyRound`, is the only place that touches the clock, `localStorage`, the recogniser and tRPC: it feeds events to the backend's `roundReducer` and calls `daily.*`. The page composes hook and components. No game rule lives here: tiers, depths, layers, the streak and the share text come from the backend modules and the contract package.

**Tech Stack:** React 19, Next.js 16 App Router, tRPC 11 client through `~/trpc/react`, TanStack Query, Tailwind with tokens from `packages/shared/tokens.ts`, primitives from `src/shared/components/ui/`, `sonner` toasts, Storybook, Playwright with `@axe-core/playwright` for click-through checks.

**Spec:** `.kiro/specs/daily-dig/requirements.md` and `design.md`; screens in `docs/product/ui-brief.md` (screens 2 to 4b); motion, layers and the share card in `docs/design/motion-and-strata.md` (sections 1 to 5); look in `docs/design/DESIGN.md` (Crayon World, `docs/design/prototypes/dir-2.html`); tools in `docs/design/cosmetics.md`. Backend plan: `.kiro/specs/daily-dig/tasks.md` (WeiShen). This file is Zhong Yan's. Numbers like "R4.7" are requirement numbers.

## Screens in this spec

| ui-brief screen                                                                                                                                                           | Component                                                                      | Task                  |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ | --------------------- |
| Daily round: round number and prompt, 3-2-1 countdown, canvas, tool dock, 30 s timer bar, live top-1 guess, "Things that count", power-up button, `Bury it` submit button | `DailyRound` (with `LiveGuess`, `SubmitButton`, `TimerBar`, `ThingsThatCount`) | F4, F7, F12, F14, F16 |
| Dig: block-by-block dig with the equipped tool to the new total, tier badge, metres, fail beat for a 0 m round                                                            | `DigScene` (on `Shaft`)                                                        | F3, F5                |
| What others drew: the round theme's chart after each round (social info only)                                                                                             | `OthersDrew`                                                                   | F6                    |
| End-of-day summary after round 7: shaft with the 7 drawings at depth, total, layer reached, "Dug with help", share and practise                                           | `DailySummary` (with `Shaft`, `ShareButton`)                                   | F8, F9, F17           |
| Ad slots: `daily-side` in the right column at 1180 px and wider, `daily-bottom` below the board                                                                           | `AdSlot` (app-shell-and-comfort)                                               | F18                   |

There is no separate Results screen. Each screen needs ready, loading, empty and error states where they apply (ui-brief). Layout, type and motion follow `docs/design/DESIGN.md` and the tokens.

## Contract from backend

Everything below exists once the named backend task is done. Frontend code imports pure names only from `~/features/daily-dig`, prompt data only from `packages/shared/contract`, calls the server only through `~/trpc/react`, and imports canvas pieces only from `~/features/canvas-engine`. Backend task numbers refer to `.kiro/specs/daily-dig/tasks.md`.

| Name                                                                                                                    | Where                                                              | Input -> output                                                                                                                                                                                                                                                                            | Backend task                          |
| ----------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------- |
| `daily.today`                                                                                                           | tRPC query, protected, class `read`                                | `void -> Today` = `{ date, dayNumber, themes: { round, themeId, prompt, classes: string[] }[], challenge, nextPromptAt: Date, rounds: Result[] }` (classes without tiers)                                                                                                                  | 16 (service 15)                       |
| `daily.submit`                                                                                                          | tRPC mutation, protected, class `dailySubmit`                      | `SubmitInput = { date, round, drawing: Drawing, label: string \| null, confidence: number } -> Result`; errors `BAD_REQUEST` (bad input or date out of the window), `TOO_MANY_REQUESTS`, `UNAUTHORIZED`; a repeat for the same date and round returns the stored `Result`                  | 16 (service 14)                       |
| `daily.distribution`                                                                                                    | tRPC query, protected, class `read`                                | `{ date, round } -> { date, round, themeId, total, top: { label, count, percent }[], other: { count, percent } }`; `FORBIDDEN` when the player has not submitted that round, `BAD_REQUEST` after today                                                                                     | 16 (service 15)                       |
| `daily.summary`                                                                                                         | tRPC query, protected, class `read`                                | `{ date } -> Summary` = `{ date, dayNumber, rounds: { round, drawing: Drawing \| null, label: string \| null, tier: Tier \| null, metres }[], totalMetres, layer: LayerId, streak, beatPercent: number \| null }`; `FORBIDDEN` until all 7 rounds are stored                               | 16 (service 15)                       |
| `daily.history`                                                                                                         | tRPC query                                                         | not used by this plan (the profile screen is not in this spec)                                                                                                                                                                                                                             | 16                                    |
| `Result`                                                                                                                | `~/features/daily-dig`                                             | `{ date, dayNumber, round, valid, label: string \| null, tier: Tier \| null, metres, totalMetres, layer: LayerId, streak, points: { depth, streakBonus } }`                                                                                                                                | 10                                    |
| `roundReducer`, `initialRound`, `RoundState`, `RoundEvent`, `COUNTDOWN_MS`, `ROUND_MS`, `GUESS_INTERVAL_MS`             | `~/features/daily-dig`                                             | `roundReducer(state, event) -> state`; phases `loading`, `ready`, `countdown`, `drawing`, `submitting`, `dig`, `others`, `summary`, `model-error`, `offline`, `rejected`; `RoundState.results` is `unknown[]`, narrow it to `Result[]`                                                     | 8                                     |
| `answerFromGuesses`, `outcomeOf`                                                                                        | `~/features/daily-dig`                                             | `(guesses \| null \| undefined) -> { label: string \| null; confidence: number }`                                                                                                                                                                                                          | 4                                     |
| `isValidAnswer`                                                                                                         | `~/features/daily-dig`                                             | used only to mark the live guess as "counts" or "off prompt" (label in the class list); never to decide a score                                                                                                                                                                            | 4                                     |
| `LAYERS`, `layerOf`, `roundDepth`, `totalDepth`, `MAX_TOTAL_METRES`, `LayerId`                                          | `~/features/daily-dig`                                             | nine layer rows with `fromMetres`; `layerOf(total) -> LayerId`; the shaft and the layer swipe read them, nothing here recomputes a depth                                                                                                                                                   | 5                                     |
| `buildShareText`, `buildShareCard`, `ShareCard`, `ShareRound`, `TIER_SQUARE`, `FAIL_SQUARE`                             | `~/features/daily-dig`                                             | `buildShareText({ dayNumber, rounds }) -> string` (one line); `buildShareCard({ dayNumber, date, rounds, variant, url?, accountName? }) -> ShareCard` (data only, no label)                                                                                                                | 7, 7.2                                |
| `classifySubmitError`, `retryDelayMs`                                                                                   | `~/features/daily-dig`                                             | `(error) -> { kind: "offline" } \| { kind: "rate-limited"; waitMs } \| { kind: "rejected" } \| { kind: "sign-in" }`; `waitMs` comes from the server's `data.retryAfterSeconds` (platform task 9), 5 s only when that is malformed                                                          | 9                                     |
| `planRetry`                                                                                                             | `~/features/daily-dig`                                             | `(outcome, { signInRetried }) -> { action: "resend-after"; ms } \| { action: "sign-in-then-resend" } \| { action: "wait-online" } \| { action: "discard" }`                                                                                                                                | 9                                     |
| `roundClock`                                                                                                            | `~/features/daily-dig`                                             | `(state: RoundState, nowMs) -> { countdownStep: 3 \| 2 \| 1 \| null; secondsLeft }`                                                                                                                                                                                                        | 8                                     |
| `savePending`, `loadPending`, `removePending`, `clearPending`, `KeyValueStore`, `PENDING_KEY`                           | `~/features/daily-dig`                                             | pure functions over an injected `KeyValueStore`; `loadPending(store, now)` returns the unsent rounds in round order and drops entries the server would refuse                                                                                                                              | 11                                    |
| `isSubmittableDate`, `utcDate`, `nextPromptAt`                                                                          | `~/features/daily-dig`                                             | date helpers; the page never reads the date from the client clock for anything the server decides                                                                                                                                                                                          | 2                                     |
| `CREDIT_LINE`                                                                                                           | `~/features/daily-dig`                                             | `"Quick, Draw! data CC BY 4.0"`                                                                                                                                                                                                                                                            | 1, 12                                 |
| `useDrawingCanvas`, `DrawingCanvas`, `ToolDock`, `StaticCanvas`, `ReplayCanvas`, `makeFakeDrawing`, `DrawingController` | `~/features/canvas-engine`                                         | `makeFakeDrawing` canvas-engine backend task 12 (barrel task 13); `useDrawingCanvas` and `DrawingController` frontend task F1, `DrawingCanvas` and `ToolDock` F3, `StaticCanvas` and `ReplayCanvas` F4, UI barrel lines F5; `DrawingController.snapshot()` returns the `Drawing` to submit | canvas-engine plan                    |
| The equipped tool (id, name, hit sound word, break quirk)                                                               | sponsor-and-cosmetics plan (name not final)                        | read-only; falls back to the starter Wobble Spade when the read fails or the player has none                                                                                                                                                                                               | not in either daily-dig plan          |
| `ensureGuestSession`                                                                                                    | `~/features/auth`                                                  | guest sign-in; retry the failed call once after `{ ok: true }`                                                                                                                                                                                                                             | platform plan, task 14                |
| `recognizeDoodle`, `preloadRecognizer`                                                                                  | `~/features/doodle-recognition`                                    | `recognizeDoodle(strokes: readonly Stroke[]) => Promise<{ label: string; confidence: number }[]>` three best first over all classes (the screen shows only the first); `preloadRecognizer() => Promise<void>`                                                                              | recognition-and-confirm tasks 2 and 5 |
| `scheduleForDate`, `ScheduledDay`, `thingsThatCount`, `HintRow`                                                         | `~/features/daily-dig`                                             | the rotation of a date (slots with theme, pool and cycle) and the sorted hint rows                                                                                                                                                                                                         | 3, 8.2                                |
| `PowerUpButton`, `useDailyPowerUp` (`onOpen`, `onCancel`, `onApplied(roundMs)`); `RedeemDialog`                         | `~/features/power-ups`; `~/shared/components/crayon/redeem-dialog` | the button, the shared `RedeemDialog` and the callbacks of power-ups design "Daily flow"                                                                                                                                                                                                   | power-ups plan                        |
| `AdSlot`                                                                                                                | `~/shared/components/` (app-shell-and-comfort)                     | `<AdSlot slot="daily-side" drawing={null} supportHref />` and the same for `daily-bottom`, with fixed sizes and the house-card fallback                                                                                                                                                    | app-shell-and-comfort plan            |

## Global Constraints

- Verification is `make typecheck`, `make lint`, `make anti-slop`, Storybook stories and the Playwright checks in `e2e/daily.spec.ts`. No `*.test.tsx` for daily screens (no DOM test project, no jsdom). Logic that needs a unit test is backend's.
- UI tickets are built by Claude Opus 5.5 (S55). Each names a click-through at 375 px and 1440 px, in Light and Dark (`page.emulateMedia({ colorScheme })`), with concrete actions, plus the axe check on the same page at both widths and themes. A screenshot alone never counts.
- A fixture run deeper than one day allows is set up by writing the fixture port's store key `oddsketch.daily.fixture` before load, as `e2e/daily.spec.ts` does for the deep-shaft check.
- `"use client"` files never import `~/server/**` or `server-only` (AGENTS.md); call the backend through `useTRPC()` from `~/trpc/react` as `src/features/feedback/components/feedback-dialog.tsx` does.
- Use tokens from `packages/shared/tokens.ts` and primitives from `src/shared/components/ui/` (`button`, `card`, `dialog`, `skeleton`, `badge`, `separator`, `sonner`). Colours and fonts come from the Crayon World tokens of `docs/design/DESIGN.md`; no hand-picked values. Themes are Light, Dark and Auto; every component renders in both.
- Motion numbers (block count by metres, beat lengths, the 3,000 ms cap, shake amplitude) are named constants in one `motion` config (`DIG_BLOCK_MS` and the like) whose values come from `docs/design/motion-and-strata.md` sections 2 to 5; do not copy the tables into components.
- Round clock: `performance.now()` for every `nowMs` fed to the reducer (monotonic, R4.5). Never `Date.now()` for the round; never the client date for what the server decides (R13.5).
- Copy: buttons are verbs ("Dig", "Bury it", "Share your dig", "Try again"); errors say what happened and what to do next (R15.9). Credit line exactly `Quick, Draw! data CC BY 4.0` in the `/daily` footer (R2.14).
- Accessibility (R15.8): every control reachable by keyboard with an accessible name; the countdown and each round result announced through an `aria-live="polite"` region; with `prefers-reduced-motion: reduce` every animation uses its reduced-motion version from `motion-and-strata.md` (final state without movement); the shaft carries a text alternative that names the layer and the depth. A tap anywhere skips a dig, fail beat or summary animation to its end state (R15.6).
- Never show or send the label to anyone but the player: the share text and card come only from `buildShareText` and `buildShareCard` (R11.3); "what others drew" shows other players' labels as counts only (R8.2).
- `src/features/daily-dig/index.ts` is created by backend task 12 with the pure exports; this plan adds only lines under its `// UI exports` comment. Server code (daily-dig's own `server/` and ghost-rooms' router) imports only pure names from this barrel, never what this plan adds.
- Commits: Conventional Commits, no AI trailers, explicit paths only (`git commit -m "..." -- <paths>`); never `git add -A`, `git add .` or `git commit -a`; on `index.lock` wait 10 s and retry.
- Paths marked (planned) do not exist yet; the task that lists them under `create` makes them.
- Shared files: app-shell-and-comfort tickets 8 (`useDockHidden` in `daily-round.tsx`), 9 (`RatingAsk` in `daily-summary.tsx`) and 10 (`AdSlot` in `daily-round.tsx`) edit this feature. Order on `daily-round.tsx`: F12, F14 and F16 first, then app-shell 8 and 10, then F18. F12 edits the Daily line of `src/features/home-hill/copy.ts` before app-shell ticket 12 touches that file.

## Review Focus

Each line has its check in the task named; checks are Storybook stories or a manual step because there is no DOM test project.

1. A throttled or backgrounded tab: the round must still end `ROUND_MS` after the countdown by the monotonic clock, not by counting timer ticks (F2, manual check).
2. The recogniser still loading when the player presses "Dig": the progress bar shows and the countdown starts only when it is ready; a load failure shows a retry button and leaves the round unused (F2, F7 stories).
3. An empty drawing at zero still submits and plays the fail beat with a share card square of ⬛ (F2, F5, F8 stories).
4. Offline at submit: the round is kept, the screen says so, and the result appears after reconnect or the next page load, in round order; a `BAD_REQUEST` clears it and says what to do (F2, manual check with the browser's offline switch).
5. A double tap on "Bury it" and a second tab: one submit per round (F2 guards with the reducer phase; the server returns the stored result for a repeat).
6. A reload after round 3: the run resumes at round 4 with the first three results in the shaft (F2, manual check).
7. Reduced motion, keyboard-only play and a screen reader: countdown announced, "Bury it" reachable, each result announced, skip works (F5, F7, F9 stories with the reduced-motion toggle).
8. The tool breaks apart only when the total reaches 400 m; a round that stays above the core never breaks it (F5 stories).
9. A theme change during the dig or the fail beat shows the new colours on the next animation beat, because the canvas reads token colours with `getComputedStyle` each beat (frontend-design-direction R4.4; F5 test).
10. Share copy blocked by the browser (no clipboard permission): the text appears in a selectable box (F8 story); the PNG never shows a label (F8 story).

## Tasks

- [x] F1. Fake recogniser and story fixtures
  - Files: create `src/features/daily-dig/recogniser.ts`, `src/features/daily-dig/fixtures.ts` (both planned)
  - Consumes: `Result`, `Summary`, `Tier`, `LayerId`, `layerOf` (backend tasks 5, 10); `makeFakeDrawing` (canvas-engine plan, task 12)
  - Produces: `type Guess = { label: string; confidence: number }`; `type Recogniser = { recognizeDoodle(strokes: readonly Stroke[]): Promise<Guess[]>; preloadRecognizer(): Promise<void> }`; `fakeRecogniser(opts?: { loadMs?: number; failLoad?: boolean; classes?: readonly string[] }): Recogniser` (deterministic: the guesses depend only on the number of stroke points, three labels from `classes`, confidences descending and summing to at most 1; no ink returns `[]`; `preloadRecognizer` resolves after `loadMs`, default 1500, or rejects when `failLoad`); `defaultRecogniser: Recogniser` (the fake today). In `fixtures.ts`: `sampleResult(round: number, tier: Tier | null, overrides?: Partial<Result>): Result`, `sampleRun(tiers: readonly (Tier | null)[]): { results: Result[]; summary: Summary }` with totals and layer consistent with `TIER_METRES` and `layerOf`, `sampleDistribution`, and `sampleToday` (7 themes), for stories.
  - Verification: no unit test (no DOM project); the fake is exercised by the stories of F5, F6 and F7.
  - Step 1: write `recogniser.ts`. The fake is the shipped default until spike S1 delivers doodle-recognition, so a real run stores fake labels in `daily_submissions` until then (owner informed 2026-11-26). One comment marks the swap: `shortcut: fake recogniser until doodle-recognition lands (spike S1); then replace the body of defaultRecogniser with the real exports, no caller changes`.
  - Step 2: write `fixtures.ts`.
  - Step 3: run `make typecheck`; expected exit 0
  - Step 4: run `make lint` and `make anti-slop`; expected exit 0 (run `node_modules/.bin/biome check --write src/features/daily-dig` first if it reports formatting)
  - Step 5: commit `feat(daily-dig): fake recogniser and story fixtures` with the two paths
  - _Requirements: 4.2_

- [x] F2. `useDailyRound` hook
  - Files: create `src/features/daily-dig/components/use-daily-round.ts` (planned)
  - Consumes: `roundReducer`, `initialRound`, `roundClock`, `COUNTDOWN_MS`, `ROUND_MS`, `GUESS_INTERVAL_MS`, `answerFromGuesses`, `classifySubmitError`, `planRetry`, `savePending`, `loadPending`, `removePending`, `clearPending`, `PENDING_KEY`, `Result`, `Summary`, `SubmitInput`, `utcDate` (backend tasks 2, 4, 8, 9, 10, 11); `useDrawingCanvas` (canvas-engine); `ensureGuestSession`; `defaultRecogniser`, `Recogniser`, `Guess` (F1); `daily.today`, `daily.submit`, `daily.distribution`, `daily.summary` through `useTRPC()`
  - Produces: `useDailyRound(opts?: { recogniser?: Recogniser }): DailyRoundView` where `DailyRoundView = { state: RoundState; today: Today | undefined; todayStatus: "pending" | "error" | "success"; controller: DrawingController; guess: Guess | null; canSubmit: boolean; submit(): void; secondsLeft: number; countdownStep: 3 | 2 | 1 | null; round: number; theme: { themeId: string; prompt: string; classes: string[] } | null; results: Result[]; distribution: Distribution | undefined; distributionStatus: "pending" | "error" | "success"; summary: Summary | undefined; summaryStatus: "pending" | "error" | "success"; start(): void; digDone(): void; next(): void; retryModel(): void; practise(): void; refetchToday(): void }`. Wiring only: every decision comes from the backend modules.
  - Verification: no unit test is possible (no DOM project); the decisions, including the clock numbers (`roundClock`) and the retry policy (`planRetry`), are tested in backend tasks 8, 9 and 11. Behaviour is checked by the manual steps below.
  - Step 1: implement the flow of design "Data flow of one run":
    - On mount, load `today`; start `initialRound({ nextRound, results })` where `nextRound` is one more than the highest stored round of `today.rounds` (8 when all 7 are stored, which opens the summary, R1.7, R1.8). Read `loadPending(browserStore(), new Date())` where `browserStore()` returns `window.localStorage` inside a `try/catch` and a no-op in-memory store when access throws (the `localStorage` binding lives here, not in the backend). Send the entries in round order; on success `removePending` and dispatch `RECOVERED` (R12.1, R12.3).
    - While all 7 rounds are stored, start no round; show the summary (F9, from `daily.summary`) and call `preloadRecognizer()` only when a round remains or the player chooses practice.
    - Dispatch `MODEL_READY` / `MODEL_FAILED` from `preloadRecognizer()`; `retryModel` dispatches `RETRY` and preloads again.
    - `start` dispatches `START` with `performance.now()`. A `requestAnimationFrame` loop (falling back to `setInterval` 100 ms when the tab is hidden) dispatches `TICK` with `performance.now()` while the phase is `countdown` or `drawing`; `countdownStep` and `secondsLeft` are `roundClock(state, performance.now())` (backend task 8, unit-tested there). `theme` is `today.themes[round - 1]`.
    - During `drawing`, every `GUESS_INTERVAL_MS` run `recogniser.recognizeDoodle(controller.snapshot())` only when the strokes changed since the last run and no run is pending (a `useRef<boolean>` guard), and store the first result in `guess` (`null` while the canvas is empty; clearing the canvas clears it and drops a pending result).
    - While in `drawing`: `canSubmit` is true when a guess exists. `submit()` dispatches `SUBMIT` with the current top-1 `guess` and does nothing without a guess or after the first call (R4.7, R4.9, R4.12). No final inference runs and there is no confirm step. When `ROUND_MS` of drawing time ends, or on an empty canvas at the end, `TICK` moves to `submitting` with `{ label: null, confidence: 0 }` (R4.6).
    - On entering `submitting`: build the `SubmitInput` from the submitted answer with `date: utcDate(new Date())` taken when the round started (stored in a ref at `START`, so a round that crosses midnight submits for the day it started), `round: state.round` and `drawing: controller.snapshot()`. In practice mode (`state.practice`) dispatch `SUBMIT_OK` with `null` and call nothing else (R4.11). Otherwise `savePending(browserStore(), input)` then call `daily.submit`.
    - On success: `removePending` for that round, dispatch `SUBMIT_OK(result)`, and refetch `today`. The dig scene (F5) plays in phase `dig`; its `onDone` calls `digDone()`, which dispatches `DIG_DONE` and starts the `daily.distribution` query for (date, round) (the player has submitted that round, so `FORBIDDEN` cannot occur). `next()` dispatches `NEXT`; after round 7 it starts the `daily.summary` query. On error take `planRetry(classifySubmitError(error), { signInRetried })` (backend task 9, unit-tested there) and do what it says: `wait-online` dispatches `SUBMIT_OFFLINE` (pending kept), and a `window` `online` listener dispatches `ONLINE` and resends; `resend-after` keeps the pending entry and resends after `ms`; `discard` runs `removePending` and dispatches `SUBMIT_REJECTED` with a message that says what to do next; `sign-in-then-resend` calls `ensureGuestSession()`, sets `signInRetried`, and resends once.
    - An abandoned round writes nothing: `savePending` runs only at `submitting` (R4.10).
    - Guard against a double submit: ignore `submit` unless the phase is `drawing`, and skip the send when a submit mutation is already pending.
    - `practise` dispatches `PRACTICE` and calls `controller.reset()`.
  - Step 2: run `make typecheck`; expected exit 0
  - Step 3: run `make lint` and `make anti-slop`; expected exit 0 (`"use client"` at the top; no `~/server/**` import)
  - Step 4: manual check, not automated, with `make dev` and the fake recogniser: (a) press "Dig" before the 1.5 s load ends, the bar shows and the countdown starts after it; (b) draw, then switch to another tab for 30 s during the drawing phase and return: the round has ended; (c) set the browser offline before the round ends: the screen says it is waiting, going online shows the result; (d) press "Bury it" twice quickly: the network panel shows one `daily.submit`; (e) reload during a round: nothing is stored for it and the start screen shows that round; (f) play 3 rounds and reload: the run resumes at round 4; (g) go offline for rounds 4 and 5, go online: both send in round order. Record each outcome in the commit body.
  - Step 5: commit `feat(daily-dig): seven-round hook over the reducer, recogniser and daily router` with the path
  - _Requirements: 1.7, 1.8, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 4.8, 4.9, 4.10, 4.11, 4.12, 4.13, 4.14, 12.1, 12.3, 12.4, 12.5_

- [x] F3. Shaft
  - Files: create `src/features/daily-dig/components/shaft.tsx`, `src/features/daily-dig/components/shaft.stories.tsx` (both planned)
  - Consumes: `LAYERS`, `LayerId`, `layerOf` (backend task 5); the layer colours, decorations and loops of `docs/design/motion-and-strata.md` section 1 through tokens and the `motion` config
  - Produces: `Shaft(props: { totalMetres: number; markers?: readonly { metres: number; node: ReactNode }[]; seed: string; showScale?: boolean; floorMetres?: number; animate?: boolean; className?: string }): JSX.Element`: the vertical cut-through of the nine layers (Sunny Lawn to Candy Core) and the heart rock floor, down to `floorMetres` (the summary passes `totalMetres + SHAFT_EXTRA_METRES`; the scrolling view passes `SHAFT_FLOOR_METRES`), with wavy boundary lines, wall decorations placed by a seeded pattern from `seed` (the UTC date, so every player sees the same shaft; never in the dig path; 3, 4 or 5 decorations per screen by layer group), a crayon metre scale every 50 m when `showScale` is set, and slots for `markers` (thumbnails or tier dots at their depths). Decoration loops pause when the tab is hidden and with reduced motion. Role `img` with an `aria-label` such as "Dug to 275 metres, Bone Attic".
  - Verification: no unit test (no DOM project). The gate is `make stories-build` (exit 0); then walk each story by hand in `make stories` (a dev server, not a pass/fail check).
  - Step 1: write the stories: one per layer at its top and bottom (0, 9, 10, 39, 40, 79, 80, 129, 130, 189, 190, 249, 250, 309, 310, 399, 400, 490), `WithMarkers` (seven thumbnails), and `Animated`; walk them in Light and Dark and with the reduced-motion emulation.
  - Step 2: implement the component with tokens and the existing primitives only.
  - Step 3: run `make typecheck`, `make lint`, `make anti-slop`; expected exit 0
  - Step 4: commit `feat(daily-dig): nine-layer shaft`
  - _Requirements: 7.3, 15.3, 15.8_

- [x] F4. Live guess, submit button and timer bar
  - Files: create `src/features/daily-dig/components/guess-chips.tsx`, `src/features/daily-dig/components/guess-chips.stories.tsx` (planned)
  - Consumes: `Guess` (F1), `isValidAnswer` (backend task 4), `submitState` from `src/shared/components/crayon/submit-state.ts`
  - Produces: `LiveGuess(props: { guess: Guess | null; classes: readonly string[]; className?: string }): JSX.Element` (one label with a confidence bar and no threshold; marked "counts" or "off prompt" from `isValidAnswer` over the round theme's classes; `null` renders the empty state); `SubmitButton(props: { guess: Guess | null; classes: readonly string[]; onSubmit(guess: Guess): void; disabled?: boolean; className?: string }): JSX.Element` (a large always-visible bevelled button: "Draw something" and disabled on an empty canvas; "Bury it: …" and disabled until the first guess; otherwise enabled with the text "Bury it: {label}", marked "off prompt" when the label is outside the round's list but still submittable; one `onSubmit` per round; no alternatives, no "not this?", no "none of these", no timer, R4.12); `TimerBar(props: { secondsLeft: number; totalSeconds: number }): JSX.Element` (a `role="progressbar"` with `aria-valuenow`; the number is not announced every second, only at 10 and 5 seconds through the live region of F7)
  - Verification: no unit test; stories by hand.
  - Step 1: write the stories: `Empty`, `LiveCounts`, `LiveOffPrompt`, `SubmitDisabledEmpty`, `SubmitKeepDrawing`, `SubmitReady`, `SubmitOffPrompt`, `TimerFull`, `TimerLow`.
  - Step 2: implement.
  - Step 3: run `make typecheck`, `make lint`, `make anti-slop`; expected exit 0
  - Step 4: commit `feat(daily-dig): live guess, submit button and timer bar`
  - _Requirements: 4.8, 4.12, 4.13, 15.8_

- [x] F5. Dig scene and fail beat
  - Files: create `src/features/daily-dig/components/dig-scene.tsx`, `src/features/daily-dig/components/dig-scene.stories.tsx`, `src/features/daily-dig/components/motion.ts` (all planned)
  - Consumes: `Shaft` (F3), `Result`, `layerOf`, `LAYERS` (backend tasks 5, 10), `StaticCanvas` (canvas-engine); `docs/design/motion-and-strata.md` sections 2 to 4 and the "End (break)" column of `docs/design/cosmetics.md` section 3
  - Produces: `motion.ts` with the named constants of those sections (block count by metres, `DIG_BLOCK_MS` and the beat lengths, the 3,000 ms cap, the fail-beat lengths, shake amplitude 6 px and 4 px on phones); `DigScene(props: { result: Result; previousTotal: number; drawing: Drawing | null; tool: { id: string; name: string; breakQuirk: string }; onDone(): void; className?: string })`. For a result with metres above 0 it plays the dig from `previousTotal` to `result.totalMetres`: the thumbnail flies to the shaft side, the tool breaks block by block, one drop-crack-shatter cycle per block with the block count set by the round's metres, crumbs in the layer colours, a 120 ms layer swipe with the new layer's name each time a boundary is crossed, the metre counter rolling in step, a settle bounce, then the tier badge stamped in with the tier's reveal (Crumb puff to Moonstone fireworks) and its metres. It breaks the tool apart with the equipped tool's quirk only when `result.totalMetres` reaches 400 m or more (and only on the round that crosses or sits in the core); it never breaks the tool otherwise, and a new tool of the same kind fades back in on the next round. For a result with metres 0 it plays the fail beat of section 4: hold, a screen shake, a red-orange scribble crossing out the hole, the tool's bonk and bounce, the words "Nothing dug up" (rotating alternatives seeded per round), dust and stars, then settle. A tap anywhere jumps to the end state (and plays one "thunk" through the existing sound hook if the app has one); `onDone` fires when the end state is reached or after the skip. With reduced motion: no camera movement, shake, crumbs or scribble animation; the shaft cross-fades (200 ms) to the new depth, the counter steps to the new total, the badge fades in (150 ms) at final size, and the fail beat shows the X, the tool on the grass and the label with a 150 ms fade. The result is announced once through an `aria-live="polite"` region ("Pebble, 8 metres, total 12, Wormy Soil" or "Nothing dug up").
  - Verification: no unit test; stories by hand with the browser's reduced-motion emulation.
  - Step 1: write the stories: `Crumb` (1 block), `Pebble`, `Crystal` (2 blocks), `Relic` (4 blocks), `MoonstoneFireworks`, `LayerCrossing` (a block that crosses 40 m), `CoreBreakWobbleSpade`, `CoreBreakEspressoAuger`, `CoreBreakSpokePick`, `NoBreakAt399`, `FailTimeout`, `FailOffPrompt`, `Skipped` (tap during the dig), `ReducedMotion`, `ReducedMotionFail`; check each of `Crumb` to `MoonstoneFireworks` finishes within the 3,000 ms cap.
  - Step 2: implement with tokens and the existing primitives only; keep every number in `motion.ts`.
  - Step 3: run `make typecheck`, `make lint`, `make anti-slop`; expected exit 0
  - Step 4: commit `feat(daily-dig): block-by-block dig, core break and fail beat`
  - _Requirements: 4.14, 15.4, 15.5, 15.6, 15.8_

- [x] F6. What others drew
  - Files: create `src/features/daily-dig/components/others-drew.tsx`, `src/features/daily-dig/components/others-drew.stories.tsx` (planned)
  - Consumes: `Distribution`, `sampleDistribution` (F1)
  - Produces: `OthersDrew(props: { distribution: Distribution | undefined; status: "pending" | "error" | "success"; prompt: string; yourLabel: string | null; onRetry(): void; onNext(): void; nextLabel: string })`: the chart for the round's theme (top 8 labels with counts and percents, the rest as "other"; the player's own label marked when present; empty state "You are the first dig of the day"; error state "Could not load the chart. Try again" with the retry callback), the theme's prompt as the chart title, and a verb button "Next round" (or "See your dig" after round 7) calling `onNext`. The chart is social information only and shows no tier or score. Never shows another player's id, handle or drawing (R8.2).
  - Verification: no unit test; stories by hand.
  - Step 1: write the stories: `Default`, `YourLabelMarked`, `Empty`, `Loading`, `Error`, `LastRound`.
  - Step 2: implement with primitives only.
  - Step 3: run `make typecheck`, `make lint`, `make anti-slop`; expected exit 0
  - Step 4: commit `feat(daily-dig): what others drew chart`
  - _Requirements: 3.8, 4.14, 8.2, 15.3, 15.9_

- [x] F7. Daily round screen
  - Files: create `src/features/daily-dig/components/daily-round.tsx`, `src/features/daily-dig/components/daily-round.stories.tsx` (planned)
  - Consumes: `DailyRoundView` (F2), `LiveGuess`, `SubmitButton`, `TimerBar` (F4), `DigScene` (F5), `OthersDrew` (F6), `DrawingCanvas`, `ToolDock` (canvas-engine), `Today`; `fakeRecogniser` (F1)
  - Produces: `DailyRound(props: { view: DailyRoundView; tool: { id: string; name: string; breakQuirk: string } })` rendering by `view.state.phase`: `loading` (start screen with "Round n of 7", the prompt, the digging progress bar and a "Dig" button that is accepted early and remembered, R4.3); `ready` ("Round n of 7", "Dig" button, prompt text, challenge badge when `today.challenge`, the rounds already dug as small tier dots); `countdown` (the 3-2-1 step, canvas disabled); `drawing` (canvas, tool dock, timer bar, `LiveGuess`, `SubmitButton`); `submitting` (the frozen canvas, "Burying your dig..." with the buttons disabled); `dig` (`DigScene` for the latest result); `others` (`OthersDrew`); `offline` ("No signal. Your dig is saved and will be sent when you are back online."); `model-error` (what happened, a "Try again" button that calls `retryModel`, and the note that the round is unused); `rejected` (`state.message` and a "Back to today" button that calls `refetchToday`). The phone layout stacks info panel, canvas and tool dock (ui-brief "Layout per breakpoint"). A visually hidden `aria-live="polite"` region announces the countdown steps, 10 s and 5 s left, and "Time is up".
  - Verification: no unit test; stories by hand.
  - Step 1: write the stories by building a `view` object per phase (no hook needed): `Loading`, `LoadingStartPressed`, `Ready`, `ReadyRound4`, `Challenge`, `Countdown`, `Drawing` (a real `useDrawingCanvas` controller in a decorator), `Confirming`, `Submitting`, `Dig`, `Others`, `Offline`, `ModelError`, `Rejected`. Walk each at 375 px and 1280 px in Light and Dark; walk `Drawing` with the keyboard only (Tab reaches the tool dock and "Bury it").
  - Step 2: implement with primitives only; the canvas stays the hero element on every width.
  - Step 3: run `make typecheck`, `make lint`, `make anti-slop`; expected exit 0
  - Step 4: commit `feat(daily-dig): daily round screen`
  - _Requirements: 4.2, 4.3, 4.4, 4.8, 4.12, 4.14, 12.1, 12.5, 15.3, 15.8, 15.9_

- [x] F8. Share button and card
  - Files: create `src/features/daily-dig/components/share-button.tsx`, `src/features/daily-dig/components/share-card.ts`, `src/features/daily-dig/components/share-button.stories.tsx` (planned)
  - Consumes: `buildShareText`, `buildShareCard`, `ShareCard`, `ShareRound` (backend tasks 7, 7.2), `Summary`; `toast` from `sonner`; the current theme (Light or Dark) from the app's theme provider
  - Produces: `paintShareCard(card: ShareCard, target: HTMLCanvasElement): void` (draws the 1080×1350 card of `motion-and-strata.md` section 5: the title and date at the top, the shaft with the 7 drawing thumbnails at their `depthMetres` and tier dots in the middle, "{n} m deep" and the "Reached {layer}" line at the bottom, the game link in the footer; the account name only when `card.accountName` is set; colours from the tokens of `card.variant`); `ShareButton(props: { summary: Pick<Summary, "dayNumber" | "date" | "rounds">; accountName?: string; className?: string }): JSX.Element`. On press it builds `ShareRound[]` from the summary (tier and metres only, never the label), copies `buildShareText(...)` with `navigator.clipboard.writeText` and shows a toast "Copied. Paste it into your group chat."; where `navigator.canShare({ files })` is true it offers the PNG (`paintShareCard` on an offscreen canvas, `toBlob`) through `navigator.share`, else a "Save image" link. If copying throws or the Clipboard API is missing it shows the text in a selectable read-only box with the focus on it and no toast (R11.6). The card variant follows the current theme (R11.5). The component makes no server call (R11.8).
  - Verification: no unit test; stories by hand.
  - Step 1: write the stories: `Default`, `ClipboardBlocked` (a decorator that makes `navigator.clipboard.writeText` reject), `AllFail` (seven ⬛ squares and 0 m, R11.7), `CardLight`, `CardDark`, `CardWithAccountName`; in each card story check by eye that no label, theme or prompt is painted.
  - Step 2: implement.
  - Step 3: run `make typecheck`, `make lint`, `make anti-slop`; expected exit 0
  - Step 4: commit `feat(daily-dig): share button and 1080x1350 card`
  - _Requirements: 11.2, 11.4, 11.5, 11.6, 11.7, 11.8, 15.8, 15.9_

- [x] F9. End-of-day summary
  - Files: create `src/features/daily-dig/components/daily-summary.tsx`, `src/features/daily-dig/components/daily-summary.stories.tsx` (planned)
  - Consumes: `Shaft` (F3), `ShareButton` (F8), `StaticCanvas` (canvas-engine), `Summary`, `LAYERS`, `layerOf`, `nextPromptAt`; `sampleRun` (F1); `docs/design/motion-and-strata.md` section 5
  - Produces: `DailySummary(props: { summary: Summary | undefined; status: "pending" | "error" | "success"; nextPromptAt: Date; onRetry(): void; onPractise(): void; drawHref: string; accountName?: string; practice?: boolean })`. Shows: the `Shaft` with the 7 drawings as pinned paper cards (48 px, tilted up to 3°) at their cumulative depths with the answer label and a tier colour dot, a failed round as a grey X card at the previous depth, the metre scale; the total "{n} m" in the display font in the colour of the day's best tier; "Reached {layer}"; the streak; "Deeper than {n}% of diggers" only when `beatPercent` is not null; a crown tag on the best find; a `ShareButton`, a "Practise, unranked" button calling `onPractise`, a link-styled button to `drawHref`, and a live countdown to `nextPromptAt` (`aria-live="off"`, refreshed once a second). The sequence plays once per day after round 7: camera at the lawn, a 1,800 ms descent with a card popping as the camera passes its depth, the total rolling up, the crown dropping, then the buttons fading in; a tap skips to the end state. With reduced motion the shaft shows at once, the cards fade in together (150 ms) and the total does not roll. It has an error state with a retry and a skeleton for `pending`. `practice` true shows the unranked label and hides share and points. The layer reached and the total are announced once through an `aria-live="polite"` region. There is no separate Results screen.
  - Verification: no unit test; stories by hand.
  - Step 1: write the stories: `SunnyLawn` (all fail, 0 m), `RootTangle`, `BoneAttic`, `GoldVein`, `CandyCore` (490 m), `OneFailRound`, `BeatPercentHidden`, `DrawingsCleared` (null drawings), `Loading`, `Error`, `Practice`, `ReducedMotion`; walk each in Light and Dark, with Tab only.
  - Step 2: implement with primitives only.
  - Step 3: run `make typecheck`, `make lint`, `make anti-slop`; expected exit 0
  - Step 4: commit `feat(daily-dig): end-of-day summary`
  - _Requirements: 1.8, 4.11, 8.5, 15.3, 15.7, 15.8, 15.9_

- [x] F10. `/daily` page and UI exports
  - Files: create `src/app/daily/page.tsx`, `src/features/daily-dig/components/daily-page.tsx` (planned); modify `src/features/daily-dig/index.ts` (add only the lines below the `// UI exports` comment)
  - Consumes: `useDailyRound`, `DailyRound`, `DailySummary`, `CREDIT_LINE`
  - Produces: `DailyPage(): JSX.Element` (client component): shows a skeleton while `daily.today` loads and an error state with a "Try again" button when it fails (`refetchToday`); renders `DailySummary` when the phase is `summary` (all 7 rounds stored, on load or after round 7; the countdown shows `today.nextPromptAt`), `DailyRound` otherwise; passes `drawHref` as the constant `DRAW_HREF = "/board"` declared at the top of the file (the ad-bounties billboard route, `.kiro/specs/ad-bounties/tasks-frontend.md` F2); reads the equipped tool through the sponsor-and-cosmetics read and falls back to Wobble Spade; renders the footer line `CREDIT_LINE`. `src/app/daily/page.tsx` is a server component that renders `<DailyPage />` and sets the page title "Daily Dig". UI exports added under `// UI exports`: `export { DailyPage } from "./components/daily-page";`, `export { Shaft } from "./components/shaft";`, `export { ShareButton } from "./components/share-button";`.
  - Verification: no unit test; manual walk-through.
  - Step 1: implement both files.
  - Step 2: run `make typecheck`, `make lint`, `make anti-slop`; expected exit 0
  - Step 3: run `make knip`; expected no unused file under `src/features/daily-dig/`; export hits the other plans will use are recorded in the commit body.
  - Step 4: manual check, not automated, with `supabase start` and `make dev` and the demo seed run: load `/daily` in a fresh browser profile: the start screen shows "Round 1 of 7" and today's first prompt; play a round with the fake recogniser; the dig plays with the starter Wobble Spade and "what others drew" shows the seeded chart; play all 7 rounds: the summary shows the shaft with 7 drawings, the total, the layer reached and the copied share text is one line and never a label; reload: the summary shows with a countdown; "Practise, unranked" runs a round that makes no `daily.submit` request in the network panel; the footer shows `Quick, Draw! data CC BY 4.0`. Record the outcomes in the commit body.
  - Step 5: commit `feat(daily-dig): the /daily page` with the three paths
  - _Requirements: 1.8, 2.9, 15.1, 15.3_

- [x] F11. Final gates
  - Files: none (fix only what a gate reports, inside `src/features/daily-dig/components/`, `src/features/daily-dig/recogniser.ts`, `src/features/daily-dig/fixtures.ts`, `src/app/daily/`)
  - Step 1: run `make typecheck`, `make lint`, `make anti-slop`, `make policy`; expected exit 0 each
  - Step 2: run `make tokens`, `make contrast`, `make brand-check`; expected exit 0 (no hand-picked colours were added)
  - Step 3: run `make stories-build`; expected exit 0 with every story of F3 to F9 built
  - Step 4: confirm `git grep -n "console\." src/features/daily-dig src/app/daily` prints nothing and `git grep -nE "\.test\.tsx|playwright" -- src/features/daily-dig` prints nothing
  - Step 5: if a gate forced a change, commit `fix(daily-dig): satisfy frontend final gates` with the exact changed paths; otherwise no commit.
  - _Requirements: 15.3, 15.8_

- [x] F12. (FE, Opus 5.5) 30-second rounds everywhere
  - Files: modify `src/features/daily-dig/components/daily-round.tsx` (both copy lines), `src/app/daily/page.tsx` (page description), `src/features/home-hill/copy.ts` (the Daily line), `src/features/daily-dig/components/daily-round.stories.tsx`, `src/shared/components/crayon/timer-bar.stories.tsx`, `src/features/daily-dig/run/engine.test.ts`, `e2e/daily.spec.ts`
  - Consumes: `ROUND_MS` (backend task 8)
  - Produces: every line of design "Copy that names the round length" reads `ROUND_MS / 1000`; `rg -n "20 s|20-second|20 seconds" src` prints nothing for the Daily
  - Click-through: at 375 px and 1440 px, in Light and Dark, open `/` and read the Daily line, open `/daily` and read "Seven rounds, 30 s each" and the start copy, press Dig, watch the timer start at 30 and count down, let it run out and see the fail beat. Run the axe check on `/` and `/daily` at both widths and themes.
  - Proof: `bun run test:unit src/features/daily-dig/run/engine.test.ts`
  - _Requirements: 4.1, 4.2, 4.6_

- [x] F13. (FE, Opus 5.5) Rotation in the fixture run
  - Files: modify `src/features/daily-dig/run/fixture-port.ts` (`fixtureToday` reads `scheduleForDate(date)` instead of seven consecutive dates; tiers from `tierOf` once task 1 lands), `src/features/daily-dig/run/fixtures.ts`, `src/features/daily-dig/run/engine.test.ts`, `src/features/daily-dig/components/daily-page.tsx` (credit line from the contract)
  - Consumes: `scheduleForDate`, `themeById`, `tierOf` (backend tasks 1, 3)
  - Produces: the fixture `today` holds the 7 themes of `scheduleForDate(today)`; the next date shares none of them
  - Click-through: at 375 px and 1440 px, in Light and Dark, play a full 7-round run on `/daily`: draw and bury in rounds 1 to 3, let rounds 4 and 5 time out, bury in rounds 6 and 7, then read the summary. Check that the 7 prompts match `scheduleForDate` for today and that no two share more than 2 classes in their lists. Run the axe check on `/daily` at both widths and themes.
  - Proof: `bun run test:unit src/features/daily-dig/run`
  - _Requirements: 1.2, 2.4_

- [x] F14. (FE, Opus 5.5) Things that count
  - Files: create `src/features/daily-dig/components/things-that-count.tsx`, `things-that-count.stories.tsx`; modify `src/features/daily-dig/components/daily-round.tsx`, `src/features/daily-dig/index.ts` (UI exports), `e2e/daily.spec.ts`
  - Consumes: `thingsThatCount` (backend task 8.2), the round theme's classes, the live guess
  - Produces: `ThingsThatCount(props: { classes: readonly string[]; guessLabel: string | null; collapsible: boolean })` with the layout of design "Things that count"; the current entry has a crayon tick and `aria-current="true"`
  - Click-through: at 1440 px in Light and Dark, open `/daily`, read the list in the right column before pressing Dig, press Dig, draw a doodle until the guess names a listed class and see that entry marked. At 375 px in Light and Dark, open the "Things that count" toggle, read the list, close it, press Dig and check the canvas, the timer and the submit button are visible without scrolling. Run the axe check on `/daily` at both widths and themes.
  - Proof: `bunx playwright test e2e/daily.spec.ts`
  - _Requirements: 4.15, 4.16, 4.17_

- [ ] F15. (FE, Opus 5.5) Shaft down to the core floor
  - Files: modify `src/features/daily-dig/components/shaft.tsx` (`floorMetres` replaces `extraMetres`; the heart rock floor below 490 m), `shaft-column.tsx` (draw to `SHAFT_FLOOR_METRES`; the container background is the heart rock colour, not `bg-sky-scene`; clamp the camera), `motion.ts` (`SHAFT_FLOOR_METRES`; delete `GROUND_BELOW_METRES` from `shaft-column.tsx`), `daily-summary.tsx`, `shaft.stories.tsx` (stories at 280, 400, 450 and 490 m, and a tall view at 0 m), `dig-scene.stories.tsx`, `packages/shared/tokens.test.ts` (the ΔE check of design "Shaft"), `e2e/daily.spec.ts` (a fixture run at 420 m and a probe that the view's bottom never shows the container colour)
  - Consumes: `MAX_TOTAL_METRES`, `CORE_METRES`, `LAYERS` (backend task 5); the Dark `sky-scene` of app-shell-and-comfort (A31), with which every Dark stratum passes the check
  - Produces: design "Shaft"; the ΔE check passes in Light and Dark
  - Click-through: at 375 px and 1440 px, in Light and Dark, dig past 400 m in a fixture run: write six 70 m rounds to `oddsketch.daily.fixture`, open `/daily`, play round 7 and watch the dig from 420 m toward the floor; scroll the summary shaft to the heart rock; then open `/daily` with a 0 m fixture at 2560×1440 and see ground to the bottom of the view. Check that the Gem Pocket walls at 280 m do not read as sky in Dark. Run the axe check on `/daily` at both widths and themes.
  - Proof: `bun run test:unit packages/shared/tokens.test.ts`
  - _Requirements: 7.2, 7.3, 15.10, 15.11, 15.12, 15.13_

- [ ] F16. (FE, Opus 5.5) Power-ups in the round
  - Files: modify `src/features/daily-dig/components/use-daily-round.ts` (map `useDailyPowerUp` callbacks to `POWER_UP_OPEN`, `POWER_UP_CANCEL` and `POWER_UP_APPLIED` with `performance.now()`; lock the canvas and stop the recognition loop while `paused`), `daily-round.tsx` (the `PowerUpButton` beside the submit button and the shared `RedeemDialog`; the peek and hint panels of power-ups never cover the canvas on phones), `daily-round.stories.tsx` (drawing, paused, used, guest), `e2e/daily.spec.ts`
  - Needs: shop-and-profile F5 (`RedeemDialog`), power-ups F1 and F2
  - Consumes: `PowerUpButton`, `useDailyPowerUp` (power-ups plan), `RedeemDialog` (shop-and-profile); the reducer events of backend task 8
  - Produces: the round flow of R17: pause on open, resume on cancel, a fresh `ROUND_MS` on success, "Used" after one power-up, "No power-ups left today" after the third use of the day, the guest state of power-ups R5.7; `powerups.use` with the `ranked` context in a ranked round and the `practice` context in practice (R17.10)
  - Click-through: at 375 px and 1440 px, in Light and Dark, as a linked fixture player with points: press Dig, draw for 20 s, pick Peek and see "Redeem 150 points for Peek?", wait 5 s and see the timer frozen, cancel and see it resume at the same second; pick Peek again, press Redeem, read "Redeemed Peek" and see the timer restart at 30 and the peek panel open; see the button read "Used". With a fixture player who used three power-ups today, see "No power-ups left today". As a guest, see the button disabled with "Link your account to use power-ups". Run the axe check on `/daily` with the dialog open and closed at both widths and themes.
  - Proof: `bunx playwright test e2e/daily.spec.ts`
  - _Requirements: 17.1, 17.2, 17.3, 17.4, 17.5, 17.6, 17.7, 17.8, 17.10_

- [ ] F17. (FE, Opus 5.5) "Dug with help" on the summary
  - Files: modify `src/features/daily-dig/components/daily-summary.tsx`, `daily-summary.stories.tsx` (assisted and unassisted runs), `src/features/daily-dig/run/model.ts` and `run/fixture-port.ts` (`assisted` and `powerUp` per round from the fixture's use records), `e2e/daily.spec.ts`
  - Consumes: `summarySchema` with `assisted` and `powerUp` (backend task 10)
  - Produces: design "Dug with help" mark: the tag beside the total and the percentile line, and the power-up icon on each assisted round marker, each with an accessible name
  - Click-through: at 375 px and 1440 px, in Light and Dark, finish a fixture run that used a peek in round 2 and read "Dug with help" beside the total and the percentile line, and see the peek icon on round 2; finish a run with no power-up and see no tag. Run the axe check on the summary at both widths and themes.
  - Proof: `bunx playwright test e2e/daily.spec.ts`
  - _Requirements: 15.14_

- [ ] F18. (FE, Opus 5.5) Daily ad slots
  - Files: modify `src/features/daily-dig/components/daily-page.tsx` (render `daily-bottom` after the grid), `src/app/daily/page.tsx` (pass `supportHref`), `e2e/daily.spec.ts`
  - Consumes: `AdSlot` and the `daily-bottom` entry of `AD_SLOTS` (app-shell-and-comfort); its AdSlot ticket already swaps the `daily-side` billboard card in `daily-round.tsx`
  - Produces: design "Ad slots"
  - Click-through: at 1440 px in Light and Dark, open `/daily`, see `daily-side` under "Today's dig" and `daily-bottom` below the board, play one round and check neither slot moves the canvas or the submit button; block the ad request and see the house card. At 375 px in Light and Dark, see no side slot, play one round and find `daily-bottom` only below the board. Run the axe check on `/daily` at both widths and themes.
  - Proof: `bunx playwright test e2e/daily.spec.ts`
  - _Requirements: 19.1, 19.2, 19.3, 19.4, 19.5_

## Requirement coverage (frontend share)

Requirements the backend plan does not fully close are closed here. The full table over both plans is in `.kiro/specs/daily-dig/tasks.md`.

| Requirement                                              | Frontend task   |
| -------------------------------------------------------- | --------------- |
| 1.2 the day's 7 themes in the run                        | F13             |
| 1.7 resume at the next unplayed round                    | F2              |
| 1.8 summary and countdown when all 7 are stored          | F2, F9, F10     |
| 2.14 credit line                                         | F10             |
| 3.8 "what others drew" is social info only               | F6              |
| 4.1, 4.2, 4.6 the 30 s round and its copy                | F2, F12         |
| 4.3 to 4.5, 4.7 timing and states, driven by the reducer | F2, F7          |
| 4.8, 4.9 live top-1 guess and the button                 | F2, F4          |
| 4.10 abandoned round                                     | F2              |
| 4.11 practise                                            | F2, F9          |
| 4.12, 4.13 one submit and the off-theme submit           | F2, F4, F7      |
| 4.14 dig, chart, next round                              | F2, F5, F6, F7  |
| 4.15 to 4.17 Things that count                           | F14             |
| 8.2, 8.5 chart and summary display                       | F6, F9          |
| 11.2, 11.4 to 11.8 share card and button                 | F8              |
| 12.1, 12.3, 12.4, 12.5 failure handling                  | F2, F7          |
| 15.1 UI exports                                          | F10             |
| 15.3 screens                                             | F3, F7, F9, F10 |
| 15.4, 15.5, 15.6 dig, fail beat, skip                    | F5              |
| 15.7 summary                                             | F9              |
| 15.8, 15.9 accessibility and copy                        | F3 to F18       |
| 15.10 to 15.13 shaft to the floor and strata contrast    | F15             |
| 15.14 "Dug with help"                                    | F17             |
| 17.1 to 17.8 power-ups in the round                      | F16             |
| 19.1 to 19.5 ad slots                                    | F18             |

## Self-review notes

- Every backend name used here is in the Contract table with its backend task; nothing in the frontend reimplements a rule (validity, tier, depth, layer, streak, share text, date window, retry delay).
- Types match: `DailyRoundView` (F2) is what `DailyRound` (F7) takes; `Guess` (F1) is what `LiveGuess` and `SubmitButton` (F4) take; `Result` flows from the hook to `DigScene` (F5); `Distribution` to `OthersDrew` (F6); `Summary` to `DailySummary` (F9) and `ShareButton` (F8).
- Not done here, by design: any `*.test.tsx`, the home hub, the profile, the shop and the Draw page; sound production (the dig only calls the app's existing sound hook if present).
- Checked by hand only (no DOM project): the 250 ms top-1 guess loop never overlapping runs (R4.8), the monotonic timer under a throttled tab (R4.5), the offline path and the 3,000 ms dig cap.
