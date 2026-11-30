# Implementation Plan: daily-dig (frontend)

**Goal:** Build the `/daily` page: the round, the result and the already-played screens, on top of the backend's pure modules and `daily` router.

**Architecture:** Presentational components take plain props (a round view, a result, a distribution) so Storybook can feed them fake data. One hook, `useDailyRound`, is the only place that touches the clock, `localStorage`, the recogniser and tRPC: it feeds events to the backend's `roundReducer` and calls `daily.*`. The page composes hook and components. No game rule lives here.

**Tech Stack:** React 19, Next.js 16 App Router, tRPC 11 client through `~/trpc/react`, TanStack Query, Tailwind with tokens from `packages/shared/tokens.ts`, primitives from `src/shared/components/ui/`, `sonner` toasts, Storybook.

**Spec:** `.kiro/specs/daily-dig/requirements.md` and `design.md`; screens in `docs/product/ui-brief.md` (screens 2 Daily round, 3 Daily result, 4 Already played). Backend plan: `.kiro/specs/daily-dig/tasks.md` (WeiShen). This file is Zhong Yan's. Numbers like "R3.7" are requirement numbers.

## Screens in this spec

| ui-brief screen                                                                                                                                 | Component                                         | Task       |
| ----------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- | ---------- |
| 2 Daily round: 3-2-1 countdown, canvas, tool dock, 20 s timer bar, live top-1 guess, confirm step                                                           | `DailyRound`                                      | F7         |
| 3 Daily result: drawing, AI label, share %, dig animation, depth in metres, "what others drew" chart, share button, practise and bounty buttons | `DailyResult` (with `StrataStrip`, `ShareButton`) | F3, F5, F6 |
| 4 Already played: today's result, countdown to next prompt                                                                                      | `DailyResult` in `played` mode                    | F6, F8     |

Each screen needs ready, loading, empty and error states where they apply (ui-brief). No visual direction is chosen in this plan: Zhong Yan picks layout, type and motion within the tokens and the ui-brief "Feel" table.

## Contract from backend

Everything below exists once the named backend task is done. Frontend code imports pure names only from `~/features/daily-dig`, calls the server only through `~/trpc/react`, and imports canvas pieces only from `~/features/canvas-engine`. Backend task numbers refer to `.kiro/specs/daily-dig/tasks.md`.

| Name                                                                                                                                          | Where                                                 | Input -> output                                                                                                                                                                                                                                                                                                                 | Backend task                                                                |
| --------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| `daily.today`                                                                                                                                 | tRPC query, protected, class `read`                   | `void -> Today` = `{ date, dayNumber, themeId, prompt, classes: string[], challenge, nextPromptAt: Date, played: Result \| null }`                                                                                                                                                                                              | 16 (service 15)                                                             |
| `daily.submit`                                                                                                                                | tRPC mutation, protected, class `dailySubmit`         | `SubmitInput = { date, drawing: Drawing, label: string \| null, confidence: number, outcome: Outcome } -> Result`; errors `BAD_REQUEST` (bad input or date out of the window), `TOO_MANY_REQUESTS`, `UNAUTHORIZED`; a repeat for the same date returns the stored `Result`                                                                        | 16 (service 14)                                                             |
| `daily.distribution`                                                                                                                          | tRPC query, protected, class `read`                   | `{ date } -> { date, total, top: { label, count }[], other }`; `FORBIDDEN` when the player has not submitted for `date`, `BAD_REQUEST` after today                                                                                                                                                                              | 16 (service 15)                                                             |
| `daily.history`                                                                                                                               | tRPC query                                            | not used by this plan (the profile screen is not in this spec)                                                                                                                                                                                                                                                                  | 16                                                                          |
| `Result`                                                                                                                                      | `~/features/daily-dig`                                | `{ date, dayNumber, valid, label: string \| null, depth, stratum: StratumId, sharePercent, streak, points: { depth, streakBonus } }`                                                                                                                                                                                            | 10                                                                          |
| `roundReducer`, `initialRound`, `RoundState`, `RoundEvent`, `COUNTDOWN_MS`, `ROUND_MS`, `GUESS_INTERVAL_MS`                                   | `~/features/daily-dig`                                | `roundReducer(state, event) -> state`; phases `loading`, `ready`, `countdown`, `drawing`, `confirming`, `submitting`, `result`, `model-error`, `offline`, `rejected`; `RoundState.result` is `unknown`, narrow it to `Result`                                                                                                                 | 8                                                                           |
| `answerFromGuesses`                                                                                                                           | `~/features/daily-dig`                                | `(guesses \| null \| undefined) -> { label: string \| null; confidence: number }`                                                                                                                                                                                                                                               | 4                                                                           |
| `isValidAnswer`                                                                                                                               | `~/features/daily-dig`                                | used only to mark the live guess as "counts" or "off prompt" (threshold `CONFIRM_CONFIDENCE_MIN` from the contract package); never to decide a score                                                                                                                                                                                                                                      | 4                                                                           |
| `STRATA`, `stratumName`, `StratumId`                                                                                                          | `~/features/daily-dig`                                | six strata rows in depth order plus `fog`; `stratumName(id) -> string`                                                                                                                                                                                                                                                          | 5                                                                           |
| `buildShareText`                                                                                                                              | `~/features/daily-dig`                                | `({ dayNumber, depth, stratum }, url?) -> string` (3 lines)                                                                                                                                                                                                                                                                     | 7                                                                           |
| `classifySubmitError`, `retryDelayMs`                                                                                                         | `~/features/daily-dig`                                | `(error) -> { kind: "offline" } \| { kind: "rate-limited"; waitMs } \| { kind: "rejected" } \| { kind: "sign-in" }`; `waitMs` comes from the server's `data.retryAfterSeconds` (platform task 9), 5 s only when that is malformed                                                                                               | 9                                                                           |
| `planRetry`                                                                                                                                   | `~/features/daily-dig`                                | `(outcome, { signInRetried }) -> { action: "resend-after"; ms } \| { action: "sign-in-then-resend" } \| { action: "wait-online" } \| { action: "discard" }`                                                                                                                                                                     | 9                                                                           |
| `roundClock`                                                                                                                                  | `~/features/daily-dig`                                | `(state: RoundState, nowMs) -> { countdownStep: 3 \| 2 \| 1 \| null; secondsLeft }`                                                                                                                                                                                                                                             | 8                                                                           |
| `savePending`, `loadPending`, `clearPending`, `KeyValueStore`, `PENDING_KEY`                                                                  | `~/features/daily-dig`                                | pure functions over an injected `KeyValueStore`; `loadPending(store, now)` drops entries the server would refuse                                                                                                                                                                                                                | 11                                                                          |
| `isSubmittableDate`, `utcDate`, `nextPromptAt`                                                                                                | `~/features/daily-dig`                                | date helpers; the page never reads the date from the client clock for anything the server decides                                                                                                                                                                                                                               | 2                                                                           |
| `CREDIT_LINE`                                                                                                                                 | `~/features/daily-dig`                                | `"Quick, Draw! data CC BY 4.0"`                                                                                                                                                                                                                                                                                                 | 1                                                                           |
| `useDrawingCanvas`, `DrawingCanvas`, `ToolDock`, `StaticCanvas`, `ReplayCanvas`, `strokesToImageData`, `makeFakeDrawing`, `DrawingController` | `~/features/canvas-engine`                            | `strokesToImageData` canvas-engine backend task 4, `makeFakeDrawing` backend task 12 (barrel task 13); `useDrawingCanvas` and `DrawingController` frontend task F1, `DrawingCanvas` and `ToolDock` F3, `StaticCanvas` and `ReplayCanvas` F4, UI barrel lines F5; `DrawingController.snapshot()` returns the `Drawing` to submit | canvas-engine plan                                                          |
| `ensureGuestSession`                                                                                                                          | `~/features/auth`                                     | guest sign-in; retry the failed call once after `{ ok: true }`                                                                                                                                                                                                                                                                  | platform plan, task 14                                                      |
| `recognizeDoodle`, `preloadRecognizer`                                                                                                        | `~/features/doodle-recognition` (not built, spike S1) | `recognizeDoodle(pixels: ImageData) => Promise<{ label: string; confidence: number }[]>` three best first (the live display shows the first; the other two feed "not this?"); `preloadRecognizer() => Promise<void>`                                                                                                                                                                               | not in either daily-dig plan; F1 supplies a fake behind the same signatures |

## Global Constraints

- Verification is `make typecheck`, `make lint`, `make anti-slop` and Storybook stories. No Playwright and no `*.test.tsx` anywhere (no DOM test project, no jsdom). Logic that needs a test is backend's and already tested.
- `"use client"` files never import `~/server/**` or `server-only` (AGENTS.md); call the backend through `useTRPC()` from `~/trpc/react` as `src/features/feedback/components/feedback-dialog.tsx` does.
- Use tokens from `packages/shared/tokens.ts` and primitives from `src/shared/components/ui/` (`button`, `card`, `dialog`, `skeleton`, `badge`, `separator`, `sonner`). Hand-picked colours or fonts are out; make no visual direction choices in this plan.
- Round clock: `performance.now()` for every `nowMs` fed to the reducer (monotonic, R3.4). Never `Date.now()` for the round; never the client date for what the server decides (R12.5).
- Copy: buttons are verbs ("Dig", "Bury it", "Share your dig", "Try again"); errors say what happened and what to do next (R15.5). Credit line exactly `Quick, Draw! data CC BY 4.0` in the `/daily` footer (R2.9).
- Accessibility (R15.4): every control reachable by keyboard with an accessible name; the countdown and the final result announced through an `aria-live="polite"` region; with `prefers-reduced-motion: reduce` the dig animation is skipped and the final depth shown at once; the strata strip carries a text alternative that names the stratum and depth.
- Never show or send the label to anyone but the player: the share card text comes only from `buildShareText` (R10.3).
- `src/features/daily-dig/index.ts` is created by backend task 12 with the pure exports; this plan adds only lines under its `// UI exports` comment. Server code (daily-dig's own `server/` and ghost-rooms' router) imports only pure names from this barrel, never what this plan adds.
- Commits: Conventional Commits, no AI trailers, explicit paths only (`git commit -m "..." -- <paths>`); never `git add -A`, `git add .` or `git commit -a`; on `index.lock` wait 10 s and retry.
- Paths marked (planned) do not exist yet; the task that lists them under `create` makes them.

## Review Focus

Each line has its check in the task named; checks are Storybook stories or a manual step because there is no DOM test project.

1. A throttled or backgrounded tab: the round must still end 20 s after the countdown by the monotonic clock, not by counting timer ticks (F2, manual check).
2. The recogniser still loading when the player presses "Dig": the progress bar shows and the countdown starts only when it is ready; a load failure shows a retry button and leaves the try unused (F2, F7 stories).
3. An empty drawing at zero still submits and shows the Lost in the fog result with a share card (F2, F6 stories).
4. Offline at submit: the round is kept, the screen says so, and the result appears after reconnect or the next page load; a `BAD_REQUEST` clears it and says what to do (F2, manual check with the browser's offline switch).
5. A double tap on "Bury it" and a second tab: one submit per round (F2 guards with the reducer phase; the server returns the stored result for a repeat).
6. Reduced motion, keyboard-only play and a screen reader: countdown announced, "Bury it" reachable, result announced (F6, F7 stories with the reduced-motion toggle).
7. Share copy blocked by the browser (no clipboard permission): the text appears in a selectable box (F5 story).

## Tasks

- [ ] F1. Fake recogniser and story fixtures
  - Files: create `src/features/daily-dig/recogniser.ts`, `src/features/daily-dig/fixtures.ts` (both planned)
  - Consumes: `STRATA`, `StratumId`, `Result` (backend tasks 5, 10); `makeFakeDrawing` (canvas-engine plan, task 12)
  - Produces: `type Guess = { label: string; confidence: number }`; `type Recogniser = { recognizeDoodle(pixels: ImageData): Promise<Guess[]>; preloadRecognizer(): Promise<void> }`; `fakeRecogniser(opts?: { loadMs?: number; failLoad?: boolean; classes?: readonly string[] }): Recogniser` (deterministic: the guesses depend only on the count of non-background pixels, three labels from `classes`, confidences descending and summing to at most 1; an empty image returns `[]`; `preloadRecognizer` resolves after `loadMs`, default 1500, or rejects when `failLoad`); `defaultRecogniser: Recogniser` (the fake today). In `fixtures.ts`: `sampleResult(stratum: StratumId, overrides?: Partial<Result>): Result` covering depth, share and streak consistent with `STRATA`, and `sampleDistribution`, for stories.
  - Verification: no unit test (no DOM project); the fake is exercised by the stories of F4 and F7.
  - Step 1: write `recogniser.ts`. The fake is the shipped default until spike S1 delivers doodle-recognition, so a real run stores fake labels in `daily_submissions` until then (owner informed 2026-11-26). One comment marks the swap: `shortcut: fake recogniser until doodle-recognition lands (spike S1); then replace the body of defaultRecogniser with the real exports, no caller changes`.
  - Step 2: write `fixtures.ts`.
  - Step 3: run `make typecheck`; expected exit 0
  - Step 4: run `make lint` and `make anti-slop`; expected exit 0 (run `node_modules/.bin/biome check --write src/features/daily-dig` first if it reports formatting)
  - Step 5: commit `feat(daily-dig): fake recogniser and story fixtures` with the two paths
  - _Requirements: 4.1_

- [ ] F2. `useDailyRound` hook
  - Files: create `src/features/daily-dig/components/use-daily-round.ts` (planned)
  - Consumes: `roundReducer`, `initialRound`, `roundClock`, `COUNTDOWN_MS`, `ROUND_MS`, `GUESS_INTERVAL_MS`, `answerFromGuesses`, `classifySubmitError`, `planRetry`, `savePending`, `loadPending`, `clearPending`, `PENDING_KEY`, `Result`, `SubmitInput`, `utcDate` (backend tasks 2, 4, 8, 9, 10, 11); `useDrawingCanvas`, `strokesToImageData` (canvas-engine); `ensureGuestSession`; `defaultRecogniser`, `Recogniser`, `Guess` (F1); `daily.today`, `daily.submit` through `useTRPC()`
  - Produces: `useDailyRound(opts?: { recogniser?: Recogniser }): DailyRoundView` where `DailyRoundView = { state: RoundState; today: Today | undefined; todayStatus: "pending" | "error" | "success"; controller: DrawingController; guess: Guess | null; finalGuesses: Guess[]; confirm(answer: { label: string | null; confidence: number; outcome: Outcome }): void; secondsLeft: number; countdownStep: 3 | 2 | 1 | null; start(): void; submitEarly(): void; retryModel(): void; practise(): void; refetchToday(): void }`. Wiring only: every decision comes from the backend modules.
  - Verification: no unit test is possible (no DOM project); the decisions, including the clock numbers (`roundClock`) and the retry policy (`planRetry`), are tested in backend tasks 4, 8, 9 and 11. Behaviour is checked by the manual steps below.
  - Step 1: implement the flow of design "Data flow of one round":
    - On mount, load `today`; read `loadPending(browserStore(), new Date())` where `browserStore()` returns `window.localStorage` inside a `try/catch` and a no-op in-memory store when access throws (the `localStorage` binding lives here, not in the backend). If an entry exists, set phase `submitting` and send it (steps below); on success dispatch `RECOVERED` (R11.1, R11.3).
    - While `today.played` is set, start no round (screen F8 shows the played view); calling `preloadRecognizer()` only when `played` is null.
    - Dispatch `MODEL_READY` / `MODEL_FAILED` from `preloadRecognizer()`; `retryModel` dispatches `RETRY` and preloads again.
    - `start` dispatches `START` with `performance.now()`. A `requestAnimationFrame` loop (falling back to `setInterval` 100 ms when the tab is hidden) dispatches `TICK` with `performance.now()` while the phase is `countdown` or `drawing`; `countdownStep` and `secondsLeft` are `roundClock(state, performance.now())` (backend task 8, unit-tested there).
    - During `drawing`, every `GUESS_INTERVAL_MS` run `recogniser.recognizeDoodle(strokesToImageData(controller.snapshot()))` only when the strokes changed since the last run and no run is pending (a `useRef<boolean>` guard), and store the first result in `guess` (`null` while the canvas is empty; clearing the canvas clears it and drops a pending result).
    - On entering `confirming`: run the recogniser once more on the final drawing (R3.8) and keep the three guesses in `finalGuesses`. An empty drawing dispatches `CONFIRMED` at once with `{ label: null, confidence: 0 }` and outcome `timed_out` (R3.9). Otherwise the screen shows the confirm step (F4): one tap confirms `answerFromGuesses(finalGuesses)`, "not this?" lists the other two guesses at `CONFIRM_CONFIDENCE_MIN` or more, and "none of these" gives a null label with outcome `rejected` (R3.13). The choice calls `confirm(answer)`, which dispatches `CONFIRMED`; the outcome is `confirmed` when the label is in `today.classes` at `CONFIRM_CONFIDENCE_MIN` or more, else `rejected`.
    - On entering `submitting`: build the `SubmitInput` from the confirmed answer and its outcome with `date: utcDate(new Date())` taken when the round started (stored in a ref at `START`, so a round that crosses midnight submits for the day it started) and `drawing: controller.snapshot()`. In practice mode (`state.practice`) dispatch `SUBMIT_OK` with `null` and call nothing else (R3.12). Otherwise `savePending(browserStore(), input)` then call `daily.submit`.
    - On success: `clearPending`, dispatch `SUBMIT_OK(result)`, and refetch `today`. On error take `planRetry(classifySubmitError(error), { signInRetried })` (backend task 9, unit-tested there) and do what it says: `wait-online` dispatches `SUBMIT_OFFLINE` (pending kept), and a `window` `online` listener dispatches `ONLINE` and resends; `resend-after` keeps the pending entry and resends after `ms`; `discard` runs `clearPending` and dispatches `SUBMIT_REJECTED` with a message that says what to do next; `sign-in-then-resend` calls `ensureGuestSession()`, sets `signInRetried`, and resends once.
    - An abandoned round writes nothing: `savePending` runs only at `submitting` (R3.10).
    - Guard against a double submit: ignore `submitEarly` unless the phase is `drawing`, and skip the send when a submit mutation is already pending.
    - `practise` dispatches `PRACTICE` and calls `controller.reset()`.
  - Step 2: run `make typecheck`; expected exit 0
  - Step 3: run `make lint` and `make anti-slop`; expected exit 0 (`"use client"` at the top; no `~/server/**` import)
  - Step 4: manual check, not automated, with `make dev` and the fake recogniser: (a) press "Dig" before the 1.5 s load ends, the bar shows and the countdown starts after it; (b) draw, then switch to another tab for 30 s during the drawing phase and return: the round has ended; (c) set the browser offline before the round ends: the screen says it is waiting, going online shows the result; (d) press "Bury it" twice quickly: the network panel shows one `daily.submit`; (e) reload during a round: nothing is stored and the start screen shows. Record each outcome in the commit body.
  - Step 5: commit `feat(daily-dig): round hook over the reducer, recogniser and daily router` with the path
  - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8, 3.9, 3.10, 3.12, 3.13, 3.14, 4.1, 11.1, 11.3, 11.4, 11.5_

- [ ] F3. Strata strip
  - Files: create `src/features/daily-dig/components/strata-strip.tsx`, `src/features/daily-dig/components/strata-strip.stories.tsx` (both planned)
  - Consumes: `STRATA`, `stratumName`, `StratumId` (backend task 5)
  - Produces: `StrataStrip(props: { stratum: StratumId; depth: number; animate?: boolean; className?: string }): JSX.Element`: the vertical graveyard cross-section (lawn, topsoil, grave row, catacombs, fossil layer, core) with a marker at the player's depth; `fog` renders the strip with no marker and the text "Lost in the fog". With `animate` true and reduced motion off, the marker travels from the top to its depth; with reduced motion on, it appears at its depth at once. Role `img` with an `aria-label` such as "Dug to 275 metres, Catacombs".
  - Verification: no unit test (no DOM project). The gate is `make stories-build` (exit 0); then walk each story by hand in `make stories` (a dev server, not a pass/fail check).
  - Step 1: write the stories: one per stratum (depths at the band tops and bottoms: 0, 9, 10, 49, 50, 149, 150, 399, 400, 899, 900, 1000), `Fog`, and `Animated` (reduced motion off); verify with the browser's reduced-motion emulation that the marker jumps instead of moving.
  - Step 2: implement the component with tokens and the existing primitives only.
  - Step 3: run `make typecheck`, `make lint`, `make anti-slop`; expected exit 0
  - Step 4: commit `feat(daily-dig): strata strip with reduced-motion handling`
  - _Requirements: 15.3, 15.4_

- [ ] F4. Live guess, confirm step and timer bar
  - Files: create `src/features/daily-dig/components/guess-chips.tsx`, `src/features/daily-dig/components/guess-chips.stories.tsx` (planned)
  - Consumes: `Guess` (F1), `isValidAnswer` (backend task 4), `CONFIRM_CONFIDENCE_MIN` from the contract package
  - Produces: `LiveGuess(props: { guess: Guess | null; classes: readonly string[]; className?: string }): JSX.Element` (one label with a confidence bar and no threshold; marked "counts" or "off prompt" from `isValidAnswer` over the day's classes; `null` renders the empty state "Keep drawing"); `ConfirmPanel(props: { guesses: readonly Guess[]; classes: readonly string[]; onConfirm(answer: { label: string | null; confidence: number }): void; className?: string }): JSX.Element` (a large one-tap button for the top-1 label; a "not this?" control that shows the other two guesses with confidence at or above `CONFIRM_CONFIDENCE_MIN`; a "none of these" button, shown in the first view too when no alternative exists; a label outside the day's list is marked "off prompt" and stays selectable; no timer, R3.13); `TimerBar(props: { secondsLeft: number; totalSeconds: number }): JSX.Element` (a `role="progressbar"` with `aria-valuenow`; the number is not announced every second, only at 10 and 5 seconds through the live region of F7)
  - Verification: no unit test; stories by hand.
  - Step 1: write the stories: `Empty`, `LiveCounts`, `LiveOffPrompt`, `ConfirmTop1`, `ConfirmAlternatives`, `ConfirmNoAlternatives`, `TimerFull`, `TimerLow`.
  - Step 2: implement.
  - Step 3: run `make typecheck`, `make lint`, `make anti-slop`; expected exit 0
  - Step 4: commit `feat(daily-dig): live guess, confirm panel and timer bar`
  - _Requirements: 3.7, 3.13, 15.4_

- [ ] F5. Share button
  - Files: create `src/features/daily-dig/components/share-button.tsx`, `src/features/daily-dig/components/share-button.stories.tsx` (planned)
  - Consumes: `buildShareText` (backend task 7), `Result`; `toast` from `sonner`
  - Produces: `ShareButton(props: { result: Pick<Result, "dayNumber" | "depth" | "stratum">; className?: string }): JSX.Element`. On press it copies `buildShareText(result)` with `navigator.clipboard.writeText` and shows a toast "Copied. Paste it into your group chat." If copying throws or the Clipboard API is missing it shows the text in a selectable read-only box with the focus on it and no toast (R10.4). The component makes no server call (R10.6).
  - Verification: no unit test; stories by hand.
  - Step 1: write the stories: `Default`, `ClipboardBlocked` (a decorator that makes `navigator.clipboard.writeText` reject), `Fog` (a 0 m result still renders a card, R10.5).
  - Step 2: implement.
  - Step 3: run `make typecheck`, `make lint`, `make anti-slop`; expected exit 0
  - Step 4: commit `feat(daily-dig): share button with a selectable fallback`
  - _Requirements: 10.4, 10.5, 10.6, 15.4, 15.5_

- [ ] F6. Daily result screen
  - Files: create `src/features/daily-dig/components/daily-result.tsx`, `src/features/daily-dig/components/daily-result.stories.tsx` (planned)
  - Consumes: `StrataStrip` (F3), `ShareButton` (F5), `StaticCanvas` (canvas-engine), `Result`, `stratumName`, `nextPromptAt`; `sampleResult`, `sampleDistribution` (F1); `makeFakeDrawing`
  - Produces: `DailyResult(props: { result: Result; drawing: Drawing | null; distribution: Distribution | null; distributionStatus: "pending" | "error" | "success"; mode: "fresh" | "played"; nextPromptAt: Date; onPractise(): void; bountyHref: string; practice?: boolean })`. Shows: the drawing (`StaticCanvas`; when `drawing` is null, an empty-state tile "Drawing cleared after 30 days"), the AI label (or "No guess" for a null label), the share percent, `StrataStrip` with `animate` only in `fresh` mode, the depth in metres, the "what others drew" chart from `distribution` (top 8 plus other; empty state "You are the first dig of the day"; its error state says "Could not load the chart. Try again" with a retry callback), `ShareButton`, a "Dig again" button calling `onPractise` (labelled "Practise, unranked"), and a link-styled button to `bountyHref`. In `played` mode it also shows a live countdown to `nextPromptAt` (`aria-live="off"`, refreshed once a second). `practice` true shows the unranked label and hides share and points. The final depth and stratum are announced once through an `aria-live="polite"` region.
  - Verification: no unit test; stories by hand.
  - Step 1: write the stories: `Lawn`, `Catacombs`, `MoltenCore`, `Fog` (invalid, 0 m, "No guess" for the null-label variant), `ChartEmpty`, `ChartLoading`, `ChartError`, `DrawingCleared`, `AlreadyPlayed`, `Practice`; walk each with reduced motion on and off, and with Tab only.
  - Step 2: implement with primitives only.
  - Step 3: run `make typecheck`, `make lint`, `make anti-slop`; expected exit 0
  - Step 4: commit `feat(daily-dig): result and already-played screen`
  - _Requirements: 3.11, 3.12, 7.1, 7.2, 7.6, 15.3, 15.4, 15.5_

- [ ] F7. Daily round screen
  - Files: create `src/features/daily-dig/components/daily-round.tsx`, `src/features/daily-dig/components/daily-round.stories.tsx` (planned)
  - Consumes: `DailyRoundView` (F2), `LiveGuess`, `ConfirmPanel`, `TimerBar` (F4), `DrawingCanvas`, `ToolDock` (canvas-engine), `Today`; `fakeRecogniser` (F1)
  - Produces: `DailyRound(props: { view: DailyRoundView })` rendering by `view.state.phase`: `loading` (start screen with the prompt, the digging progress bar and a "Dig" button that is accepted early and remembered, R3.2); `ready` ("Dig" button, prompt text, challenge badge when `today.challenge`); `countdown` (the 3-2-1 step, canvas disabled); `drawing` (canvas, tool dock, timer bar, `LiveGuess`, "Bury it" button for early submit); `confirming` (the frozen canvas and `ConfirmPanel`); `submitting` ("Burying your dig..." with the buttons disabled); `offline` ("No signal. Your dig is saved and will be sent when you are back online."); `model-error` (what happened, a "Try again" button that calls `retryModel`, and the note that the daily try is unused); `rejected` (`state.message` and a "Back to today" button that calls `refetchToday`). The phone layout stacks info panel, canvas and tool dock (ui-brief "Layout per breakpoint"). A visually hidden `aria-live="polite"` region announces the countdown steps, 10 s and 5 s left, and "Time is up".
  - Verification: no unit test; stories by hand.
  - Step 1: write the stories by building a `view` object per phase (no hook needed): `Loading`, `LoadingStartPressed`, `Ready`, `Challenge`, `Countdown`, `Drawing` (a real `useDrawingCanvas` controller in a decorator), `Confirming`, `Submitting`, `Offline`, `ModelError`, `Rejected`. Walk each at 375 px and 1280 px; walk `Drawing` with the keyboard only (Tab reaches the tool dock and "Bury it").
  - Step 2: implement with primitives only; the canvas stays the hero element on every width.
  - Step 3: run `make typecheck`, `make lint`, `make anti-slop`; expected exit 0
  - Step 4: commit `feat(daily-dig): daily round screen`
  - _Requirements: 3.1, 3.2, 3.3, 3.7, 11.1, 11.5, 15.3, 15.4, 15.5_

- [ ] F8. `/daily` page and UI exports
  - Files: create `src/app/daily/page.tsx`, `src/features/daily-dig/components/daily-page.tsx` (planned); modify `src/features/daily-dig/index.ts` (add only the lines below the `// UI exports` comment)
  - Consumes: `useDailyRound`, `DailyRound`, `DailyResult`, `CREDIT_LINE`, `daily.distribution` through `useTRPC()`
  - Produces: `DailyPage(): JSX.Element` (client component): shows a skeleton while `daily.today` loads and an error state with a "Try again" button when it fails (`refetchToday`); renders `DailyResult` in `played` mode when `today.played` is set (R3.11), `DailyResult` in `fresh` mode when the phase is `result` (drawing from `controller.snapshot()`, `distribution` queried for `today.date` once there is a result, so the player has already submitted and `FORBIDDEN` cannot occur), `DailyRound` otherwise; passes `bountyHref` as the constant `BOUNTY_HREF = "/board"` declared at the top of the file (the ad-bounties billboard route, `.kiro/specs/ad-bounties/tasks-frontend.md` F2); renders the footer line `CREDIT_LINE`. `src/app/daily/page.tsx` is a server component that renders `<DailyPage />` and sets the page title "Daily Dig". UI exports added under `// UI exports`: `export { DailyPage } from "./components/daily-page";`, `export { StrataStrip } from "./components/strata-strip";`, `export { ShareButton } from "./components/share-button";`.
  - Verification: no unit test; manual walk-through.
  - Step 1: implement both files.
  - Step 2: run `make typecheck`, `make lint`, `make anti-slop`; expected exit 0
  - Step 3: run `make knip`; expected no unused file under `src/features/daily-dig/`; export hits the other plans will use are recorded in the commit body.
  - Step 4: manual check, not automated, with `supabase start` and `make dev` and the demo seed run: load `/daily` in a fresh browser profile: the start screen shows today's prompt; play a round with the fake recogniser; the result shows depth, strata strip, chart and the copied share text has three lines and never the label; reload: the already-played screen shows with a countdown; "Practise, unranked" runs a round that makes no `daily.submit` request in the network panel; the footer shows `Quick, Draw! data CC BY 4.0`. Record the outcomes in the commit body.
  - Step 5: commit `feat(daily-dig): the /daily page` with the three paths
  - _Requirements: 2.9, 3.11, 15.1, 15.3_

- [ ] F9. Final gates
  - Files: none (fix only what a gate reports, inside `src/features/daily-dig/components/`, `src/features/daily-dig/recogniser.ts`, `src/features/daily-dig/fixtures.ts`, `src/app/daily/`)
  - Step 1: run `make typecheck`, `make lint`, `make anti-slop`, `make policy`; expected exit 0 each
  - Step 2: run `make tokens`, `make contrast`, `make brand-check`; expected exit 0 (no hand-picked colours were added)
  - Step 3: run `make stories-build`; expected exit 0 with every story of F3 to F7 built
  - Step 4: confirm `git grep -n "console\." src/features/daily-dig src/app/daily` prints nothing and `git grep -nE "\.test\.tsx|playwright" -- src/features/daily-dig` prints nothing
  - Step 5: if a gate forced a change, commit `fix(daily-dig): satisfy frontend final gates` with the exact changed paths; otherwise no commit.
  - _Requirements: 15.3, 15.4_

## Requirement coverage (frontend share)

Requirements the backend plan does not fully close are closed here. The full table over both plans is in `.kiro/specs/daily-dig/tasks.md`.

| Requirement                                           | Frontend task |
| ----------------------------------------------------- | ------------- |
| 2.9                                                   | F8            |
| 3.1 to 3.6 (timing and states, driven by the reducer) | F2, F7        |
| 3.7 live top-1 guess                                  | F2, F4        |
| 3.13, 3.14 confirm step and submit                    | F2, F4, F7    |
| 3.8, 3.9 final run, empty drawing                     | F2            |
| 3.10 abandoned round                                  | F2            |
| 3.11 already played                                   | F6, F8        |
| 3.12 practise                                         | F2, F6        |
| 4.1 recogniser call                                   | F1, F2        |
| 7.1, 7.2, 7.6 result and chart display                | F6            |
| 10.4, 10.5, 10.6 share button                         | F5            |
| 11.1, 11.3, 11.4, 11.5 failure handling               | F2, F7        |
| 15.1 UI exports                                       | F8            |
| 15.3, 15.4, 15.5 screens, accessibility, copy         | F3 to F9      |

## Self-review notes

- Every backend name used here is in the Contract table with its backend task; nothing in the frontend reimplements a rule (validity, depth, streak, share text, date window, retry delay).
- Types match: `DailyRoundView` (F2) is what `DailyRound` (F7) takes; `Guess` (F1) is what `LiveGuess` and `ConfirmPanel` (F4) take; `Result` flows from the hook to `DailyResult` (F6) and `ShareButton` (F5).
- Not done here, by design: any `*.test.tsx`, Playwright, visual direction, the home hub, the profile and the bounty page.
- Checked by hand only (no DOM project): the 250 ms top-1 guess loop never overlapping runs (R3.7), the monotonic timer under a throttled tab (R3.4), and the offline path.
