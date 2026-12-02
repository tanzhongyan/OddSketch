# Design Document

## Overview

This spec changes what every page shares and rebuilds the home page. It stays inside the current stack: Next.js App Router, React 19, tRPC, Tailwind tokens, Base UI primitives in `src/shared/components/ui/` and the crayon components in `src/shared/components/crayon/`. It adds no dependency.

The work splits into eight parts:

1. Header sign-in and account menu, with a phone layout.
2. One sign-in body for every link prompt, including the Identity_Conflict step and the Guest_Merge after it.
3. The Feedback_Dock on every page and the inline Rating_Ask after a session.
4. The shared `AdSlot` with fixed sizes, the House_Card and the Board_Card.
5. The home page: layout, Scribble_Layer, Village, Notice_Board and the home billboard slot.
6. The Dark palette.
7. The Site_URL from env.
8. Plain-language legal copy.

## Architecture

`src/shared/` never imports a feature, so shared shells take feature parts as props. The root layout in `src/app/layout.tsx` is the only place that joins them.

```text
src/app/layout.tsx
├─ SiteHeader (shared)            points={<PointsPill/>}  account={<AccountMenu/>}
│   └─ ThemeSwitch (shared)       hidden under 700 px
├─ {children}
├─ TabBar (shared)
├─ FeedbackDock (feedback)        reads useDockState() from shared
└─ Toaster (shared)
```

| Part                     | Lives in                                                            | Imports                                                       |
| ------------------------ | ------------------------------------------------------------------- | ------------------------------------------------------------- |
| `SiteHeader`             | `src/shared/components/site-header.tsx`                             | shared only; takes `points` and `account` nodes               |
| `AccountMenu`            | new feature `account` (`make new-feature name=account`)             | `~/features/auth`, `~/features/shop`, shared                  |
| Auth client and sign-in  | `src/features/auth/`                                                | Supabase client, shared                                       |
| `account.mergeGuest`     | `src/features/auth/server/` (`account-router.ts`, `merge-guest.ts`) | `~/server/auth`, `~/features/points`, the db                  |
| Sign-in body             | `src/shared/components/crayon/link-cta.tsx`                         | shared only; presentational                                   |
| `FeedbackDock`           | `src/features/feedback/components/`                                 | shared, `~/trpc/react`                                        |
| `RatingAsk`              | `src/features/feedback/components/`                                 | `~/features/auth` (user id), shared, `~/trpc/react`           |
| Dock store               | `src/shared/hooks/` (a planned `use-floating-dock.ts`)              | React only                                                    |
| `AdSlot`, cards          | `src/shared/components/` (a planned `ad-slot.tsx`)                  | shared only; the drawing arrives as a node                    |
| Pinned drawing in a slot | `src/features/ad-bounties/` (a `PinnedDrawingSlot` wrapper)         | `~/shared/components/ad-slot`, canvas-engine `ReplayCanvas`   |
| Home page                | `src/features/home-hill/`                                           | `~/features/ghost-rooms`, `~/features/ad-bounties`, daily-dig |
| Site_URL                 | `src/shared/config/site.ts`, `src/shared/config/env.js`             | env only                                                      |

The account feature exists because the header needs both auth and shop data. Shop already imports auth, so putting the menu in either would create an import cycle.

## Components and Interfaces

### Auth client additions (`src/features/auth/client.ts`)

```ts
export type LinkProvider = "google" | "discord";
export type LinkResult = { ok: true } | { ok: false; message: string };

/** Existing. Now also stores the attempted provider under `oddsketch-link-attempt` in sessionStorage. */
export function linkProvider(
  provider: LinkProvider,
  options?: { redirectTo?: string },
): Promise<LinkResult>;

/** Signs in to the player that owns this identity. Used only after an Identity_Conflict.
 *  First stores the Guest's access token under `oddsketch-guest-merge` in sessionStorage. */
export function signInWithProvider(
  provider: LinkProvider,
  options?: { redirectTo?: string },
): Promise<LinkResult>;

/** Returns the Kept_Guest_Token and removes it, or null when none is kept. */
export function takeGuestMergeToken(): string | null;

/** Signs out locally, then starts a new Guest session with ensureGuestSession(). */
export function signOut(): Promise<LinkResult>;

export type AuthReturn =
  | { kind: "linked"; provider: LinkProvider }
  | { kind: "conflict"; provider: LinkProvider }
  | { kind: "failed" }
  | null;

/** Pure. Reads `error_code` and `error` from the query and the hash of a return URL. */
export function readAuthReturn(url: URL, attempted: LinkProvider | null): AuthReturn;

/** Removes the Supabase return parameters from the address bar with history.replaceState. */
export function clearAuthReturn(): void;
```

`readAuthReturn` rules, in order:

| Input                                 | Result                  |
| ------------------------------------- | ----------------------- |
| no stored attempt                     | `null`                  |
| `error_code=identity_already_exists`  | `conflict` with attempt |
| any other `error` or `error_code`     | `failed`                |
| stored attempt and no error parameter | `linked` with attempt   |

A Supabase link redirect reports errors through these parameters on the return URL, so the conflict is only known after the redirect.

### Sign-in hook (`src/features/auth`, a planned `use-sign-in.ts`)

```ts
export interface SignInState {
  pending: LinkProvider | null;
  error: string | null;
  conflict: LinkProvider | null;
  onLink: (provider: LinkProvider) => void;
  onSwitch: () => void; // signInWithProvider(conflict)
  onStay: () => void; // clears the conflict and the stored attempt
}
export function useSignIn(options?: { redirectTo?: string }): SignInState;
```

On mount the hook calls `readAuthReturn(new URL(location.href), storedAttempt)`. It sets `conflict`, shows the failure toast or reports a link, then calls `clearAuthReturn()`. On a `linked` return, when `takeGuestMergeToken()` gives a token, the hook calls `account.mergeGuest({ guestToken })` once and shows the merge toast of Requirement 16 instead of the link toast. On a `failed` return it still calls `takeGuestMergeToken()`, so no token outlives the attempt.

### Sign-in body (`LinkCtaView` in `src/shared/components/crayon/link-cta.tsx`)

`LinkCtaView` stays presentational and gains the conflict step.

```ts
export interface LinkCtaViewProps {
  pending: LinkProviderName | null;
  error: string | null;
  conflict: LinkProviderName | null;
  onLink: (provider: LinkProviderName) => void;
  onSwitch: () => void;
  onStay: () => void;
  note?: string;
  headingLevel?: 2 | 3;
  density?: "card" | "compact";
  className?: string;
}
```

| State    | Heading         | Body                                                                                                                                           | Buttons                                                    |
| -------- | --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| Idle     | Save your bones | Link an account to keep your points, cosmetics and streak on any device.                                                                       | Google, Discord (`draw` tone)                              |
| Pending  | Save your bones | same                                                                                                                                           | "Opening Google..." on the chosen one; both disabled       |
| Error    | Save your bones | same, then the error in `text-error` with `role="alert"`                                                                                       | Google, Discord                                            |
| Conflict | Save your bones | "That Google account already has a player." then muted "Your guest points and items move to that player. Your guest dig history stays behind." | Switch to that player (`draw`), Stay a guest (`secondary`) |

There is no connected `LinkCta` wrapper; its ticket deletes it. The shop `LinkDialog`, the ad-bounties link prompt and the Account_Panel all render `LinkCtaView` with `useSignIn()`. Each in-flow prompt keeps its own `note`, for example "Redeeming points needs a linked account."

### Guest merge (`account.mergeGuest`)

```ts
account.mergeGuest: linked, limit `write`
  input  { guestToken: z.string().min(1).max(4096) }
  output { merged: boolean; points: number; items: number }
  error  guest_token_invalid (BAD_REQUEST)
```

`mergeGuest(db, { playerId, guestToken })`:

1. `verifyAccessToken(guestToken)` from `~/server/auth`. Refuse `guest_token_invalid` when it returns null, `is_anonymous` is not true, or `sub` equals `playerId`.
2. Open a transaction and lock both `players` rows `for update` in id order. Return `{ merged: false, points: 0, items: 0 }` when the Guest row is missing or `merged_into` is set.
3. `balance = balanceOf(tx, guestId)`. When it is above 0, `spendPoints` on the Guest and `earnPoints` on the player, both with reason `guest_merge` and ref key `merge:<guestId>`.
4. Move inventory: update `player_id` to the player on the Guest's rows whose source is not `starter` and whose cosmetic the player does not own.
   4b. Move daily rounds: update `player_id` to the player on the Guest's `daily_submissions` rows whose date is not among the player's own dates. Write no ledger row.
5. Set `merged_into = playerId` and `merged_at = now` on the Guest row. Commit.
6. Call the Supabase admin API to delete the anonymous user `guestId` with `SUPABASE_SERVICE_ROLE_KEY`. A failure, or a missing key in local runs, is logged with `src/server/log.ts` and never undoes the merge.

The Guest row stays because its append-only ledger rows, room results and any daily rounds on dates both played point to it. Guests cannot redeem points (A4), so a Guest holds no power-ups and no bought cosmetics; the items that move are event grants. The token is never logged.

### Account menu (`src/features/account/`)

```ts
type AccountView =
  | { status: "loading" }
  | { status: "guest"; balance: number | null }
  | {
      status: "linked";
      handle: string;
      provider: "google" | "discord";
      character: string | null;
      balance: number | null;
    };

export function useAccount(): AccountView; // useMe() and the balance hook from ~/features/shop
export function AccountMenu(): JSX.Element; // the Account_Button and the Account_Panel
export function AccountPanelView(props: AccountPanelViewProps): JSX.Element; // presentational, for stories
```

`AccountMenu` subscribes to `onAuthStateChange` from the browser Supabase client. On a change it invalidates the `profile.me` and `points.balance` queries. When the user flips from anonymous to linked in this tab, it shows the "Signed in as <handle>" toast once.

Account_Button looks:

| Width       | Loading              | Guest                                                         | Linked                                                                 |
| ----------- | -------------------- | ------------------------------------------------------------- | ---------------------------------------------------------------------- |
| under 1440  | 84 by 44 `Skeleton`  | `CrayonButton` secondary, `LogIn` icon and "Sign in", 44 tall | 64 by 44 button: a 36 px avatar and a chevron                          |
| 1440 and up | 160 by 44 `Skeleton` | same as above                                                 | avatar, the handle (bold 16 px, truncated at 14 characters), a chevron |

Under 700 px the linked button drops the chevron and is 44 by 44.

The avatar is a circle with a 2 px `border` ring, `chip` fill and the equipped character art from `~/features/shop`. With no character art it shows the handle's first letter in `font-heading`.

Account_Panel, built on `Popover` from `src/shared/components/ui/popover.tsx`, styled as a sticker card (3 px `border`, hard `shadow`, `card` fill):

| Area    | Guest                                                                                   | Linked                                                                   |
| ------- | --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| Top     | `LinkCtaView` with `density="compact"`, heading level 2                                 | 48 px avatar, handle (bold 18 px), "Signed in with Google" (muted 14 px) |
| Points  | under 1440 px: "1,240 pts" in `font-pixel`, "Redeem points for power-ups and cosmetics" | under 1440 px: the same row; from 1440 px the header pill shows it       |
| Actions | none                                                                                    | "Profile" `CrayonLink` to `/profile`; "Sign out" secondary button        |
| Theme   | under 1180 px: a "Theme" label and `ThemeSwitch` at full width                          | same                                                                     |

Width is 320 px from 700 px up. Under 700 px it is `calc(100vw - 24px)`, at most 360 px, anchored under the Account_Button. Focus moves to the panel heading on open and returns to the button on close. The open animation is a 120 ms fade and 4 px drop; reduced motion keeps only the fade.

### Header (`src/shared/components/site-header.tsx`)

```ts
export function SiteHeader(props: {
  points?: React.ReactNode;
  account: React.ReactNode;
}): JSX.Element;
```

Today the header overflows from 700 to about 1005 px, measured in a dev build. The page scroll width is 1006 px at 700 and at 900 px, and the tabs alone take 558 px. The Account_Button needs a layout per width.

| Width        | Left to right                                                    | Moves into the Account_Panel |
| ------------ | ---------------------------------------------------------------- | ---------------------------- |
| under 700    | wordmark, spacer, `account`; the tab bar stays at the bottom     | theme switch, points         |
| 700 to 1179  | wordmark, compact tabs, spacer, `account`                        | theme switch, points         |
| 1180 to 1439 | wordmark, brush tabs, spacer, `ThemeSwitch`, `account`           | points                       |
| 1440 and up  | wordmark, brush tabs, spacer, `points`, `ThemeSwitch`, `account` | nothing                      |

Compact tabs are `NavLinks` with an icon over the tab's `short` label, the labels of the phone tab bar. The label is 13 px bold. Each tab is 64 px wide and 52 px tall, with the crayon underline under the icon. Five tabs take 336 px with gaps. At 700 px the row is 24 + 144 + 12 + 336 + spacer + 84 + 24 px, which leaves 76 px.

At 1180 px the row is 24 + 144 + 26 + 640 (brush tabs) + 14 + 182 (theme with labels) + 14 + 84 + 24 px. That leaves 28 px for a Guest and 48 px for a Linked_Player. At 1440 px the points pill (98 px) and the linked button (160 px) still leave 100 px. At 360 px the row is 12 + 120 + 84 + 12 px, which leaves 132 px.

`ThemeSwitch` takes `hidden min-[1180px]:inline-flex` and the `points` wrapper `hidden min-[1440px]:block`.

The `points` pill reads the balance through the shop port. It stays hidden in production until the shop port switches to tRPC (fe-be-contract task 17); this spec does not change that gate.

### Feedback dock and dock store

```ts
// src/shared/hooks: a planned use-floating-dock.ts
export function useDockHidden(hidden: boolean): void; // while mounted and true, the dock hides
export function useDockRaise(px: number): void; // while mounted, the dock sits px higher
export function useDockState(): { hidden: boolean; raise: number };
```

The store is a module-level counter set read through `useSyncExternalStore`. The dock hides while any caller asks it to. It takes the largest raise.

| Caller                                    | Call                                 |
| ----------------------------------------- | ------------------------------------ |
| Daily round, while the round timer runs   | `useDockHidden(timerRunning)`        |
| Room screen, while the phase is `playing` | `useDockHidden(phase === "playing")` |
| Shop phone buy bar, while it shows        | `useDockRaise(barHeight + 8)`        |

`FeedbackDock` renders the existing `FeedbackDialog` with its trigger:

| Width       | Trigger                                                                               | Position                                                                         |
| ----------- | ------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| under 700   | 44 by 44 round sticker button, `MessageSquarePlus` icon, `aria-label="Send feedback"` | `right: 16px`, `bottom: calc(68px + env(safe-area-inset-bottom) + 12px + raise)` |
| 700 to 1179 | same                                                                                  | `right: 16px`, `bottom: calc(16px + raise)`                                      |
| 1180 and up | pill with icon and "Feedback", 44 tall                                                | same                                                                             |

The dock uses `z-40`, under dialogs and popovers at `z-50`. It is hidden in print. The dialog description becomes "Tell us about a bug, an idea or something you liked on this page." The `UNAUTHORIZED` message becomes "We could not reach your session. Reload the page and try again." The legal pages drop their footer `action` and render `SiteFooter` with no feedback button.

### Rating ask

```ts
// src/features/feedback: a planned ask-rules.ts (pure)
export const VOTE_SESSION_SIZE = 10;
export function utcDay(now: Date): string; // "2026-12-01"
export function askDue(lastAsked: string | null, now: Date): boolean; // lastAsked !== utcDay(now)

// src/features/feedback/components: a planned rating-ask.tsx
export function RatingAsk(props: { activity: "daily" | "room" | "vote" }): JSX.Element | null;
```

`RatingAsk` reads the storage key `oddsketch-rating-asked:<userId>`. If `askDue` is false it renders nothing. On first render it writes today's UTC day, so a dismissal or a reload counts as the showing.

| Element    | Look                                                                                             |
| ---------- | ------------------------------------------------------------------------------------------------ |
| Card       | `StickerCard` dashed, full width of its column, at most 420 px                                   |
| Heading    | "How was that?" in `font-heading` 26 px                                                          |
| Choices    | three `Chip`s with `aria-pressed`: "Meh", "Fine", "Loved it", each with a tiny crayon face       |
| Note       | after a choice: `Textarea` labelled "Tell us more (optional)", 2 rows, max 2000 characters       |
| Buttons    | "Send" (`primary`, disabled until a choice), "Not now" (ghost)                                   |
| After send | the card becomes the line "Thanks. That helps." for 4 seconds, then collapses with a 150 ms fade |

Each Session_End screen renders `<RatingAsk activity=... />` as its last element:

| Activity | Screen                                                                                                    | Owner spec  |
| -------- | --------------------------------------------------------------------------------------------------------- | ----------- |
| `daily`  | ranked Daily run summary, after the share button                                                          | daily-dig   |
| `room`   | room match-end screen, after the standings                                                                | ghost-rooms |
| `vote`   | the vote screen's end state, shown after `VOTE_SESSION_SIZE` votes or when no duel is left after one vote | ad-bounties |

This spec's tickets add the three render calls and the vote end state. The owner specs keep the rest of those screens.

### Feedback contract change

`packages/shared/contract/api/feedback.ts` and the feature copy in `src/features/feedback/schemas/feedback.ts` change together:

```ts
export const FEEDBACK_KINDS = ["bug", "idea", "praise", "rating"] as const;

const noteSchema = z.strictObject({
  kind: z.enum(["bug", "idea", "praise"]),
  body: z.string().min(1).max(2000),
  page: z.string().max(512),
});
const ratingSchema = z.strictObject({
  kind: z.literal("rating"),
  score: z.number().int().min(1).max(3),
  body: z.string().max(2000),
  page: z.string().max(512),
});
export const submitFeedbackSchema = z.discriminatedUnion("kind", [noteSchema, ratingSchema]);
```

The `nps` kind goes. The table needs no migration: `kind` is a varchar, `score` is nullable and an empty `body` is a valid text value. The router stores `score` for a rating and `null` for a note.

### AdSlot

```ts
export const AD_SLOTS = {
  "home-billboard": { shape: "wide" },
  "daily-side": { shape: "tall" },
  "daily-bottom": { shape: "wide" },
  "daily-summary": { shape: "wide" },
  "board-wall": { shape: "wide" },
} as const satisfies Record<string, { shape: "wide" | "tall" }>;
export type SlotName = keyof typeof AD_SLOTS;

export type AdSlotProps = {
  slot: SlotName;
  /** `/sponsor` while sponsor_page is on, else null. The page reads the flag on the server. */
  supportHref: string | null;
  className?: string;
} & ({ drawing: React.ReactNode; onImpression: () => Promise<boolean> } | { drawing: null });

export function AdSlot(props: AdSlotProps): JSX.Element;
```

Box sizes, reserved by CSS before anything loads:

| Shape | Width                                            | Height | Inside                                                               |
| ----- | ------------------------------------------------ | ------ | -------------------------------------------------------------------- |
| wide  | 100% of its column, at most 480 px               | 140 px | 4:3 drawing at 136 by 102 on the left, caption and link on the right |
| tall  | 300 px from 700 px up; 100% at most 360 px below | 340 px | 4:3 drawing at 268 by 201 on top, caption and link below             |

View states, from the pure function `nextSlotView(view, event, context)` in a planned `ad-slot-rules.ts`:

| View       | Event                                                                                                | Next view                               |
| ---------- | ---------------------------------------------------------------------------------------------------- | --------------------------------------- |
| `waiting`  | mount with `drawing: null`                                                                           | `fallback`                              |
| `waiting`  | half visible for 1 s, then `onImpression` resolves true                                              | `drawing`                               |
| `waiting`  | image `error` (caught with `onErrorCapture`), zero size, or 10 s in view with no accepted impression | `fallback`                              |
| `fallback` | `context.houseFree` and not `context.dismissed`                                                      | `house` (claims the page's House_Card)  |
| `fallback` | otherwise                                                                                            | `board`                                 |
| `house`    | the player activates "Hide for a week"                                                               | `board`, and stores the 7-day dismissal |

The server renders the empty reserved frame: the dashed sticker outline and the small "Billboard" tag. The client picks the view after mount, because the dismissal lives in local storage and the claim needs every slot on the page. A module-level claim set holds at most one House_Card; a slot releases its claim on unmount, so a route change frees it.

| Card       | Content                                                                                                                                                                                                                        |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| House_Card | "Billboard" tag, the empty-sign art, "**The billboard keeps OddSketch free.** Supporters get an exclusive cosmetic.", "See supporter gifts" link to `supportHref` (plain text when null), and an icon button "Hide for a week" |
| Board_Card | "Billboard" tag, a small notice-board doodle, "Open Requests: draw what someone asked for.", "See Requests" link to `/board`                                                                                                   |

`BillboardCard` in `src/shared/components/crayon/billboard-card.tsx` becomes the House_Card body inside `AdSlot`, with a `shape` prop and the hide button. Only `AdSlot` renders it. `daily-round.tsx` renders `<AdSlot slot="daily-side" drawing={null} />`. On `/board`, the empty pinned wall in ad-bounties' `pinned-wall.tsx` renders `<AdSlot slot="board-wall" drawing={null} />`. Both get the flag-derived `supportHref`, and `SUPPORTER_HREF` is deleted.

Markup is `<section aria-label="Billboard" data-board-slot="<slot>">`. The analytics taxonomy in `packages/shared/analytics.ts` gains client events `impression` and `house_card_shown`, each with the property `slot`.

`PinnedDrawingSlot` in ad-bounties wraps `AdSlot`. It passes `<ReplayCanvas>` with the drawing, the artist line and the requester line, and calls the impression route of adblock-monetisation Requirement 1.4.

### Home page layout

`src/app/page.tsx` stays a server component. It reads `sponsor_page` and passes `supportHref`. Client islands render the live parts.

| Width       | Layout                                                                                                                         |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------ |
| under 700   | One column: title and intro, Daily Dig, Ghost Rooms, Doodle Requests. Each place has its own back and front hill band          |
| 700 to 1179 | One column, wider signs (at most 46 characters a line), the same order                                                         |
| 1180 and up | Three columns: Daily `minmax(480px,1.2fr)`, Rooms `minmax(0,1.35fr)`, Requests `minmax(0,1fr)`; one land SVG across the bottom |

Doodle Requests place, top to bottom: the sign, the Notice_Board, the actions row, then the `home-billboard` AdSlot. The separate reward tag and the "Up on the board" strip go. The prize line moves into the pinned card, and the pinned drawing lives in the billboard slot. The board's legs shrink from 40 to 28 px.

Height budget at 1440 by 900, the tightest fit check. Today the Doodle Requests column sets the page height there with no slack, measured in a dev build. Its sky row runs from 144 to 710 px and its ground row from 710 to 900 px. The three columns share both rows through the subgrid.

| Change in the Doodle Requests column           | Sky row | Ground row |
| ---------------------------------------------- | ------- | ---------- |
| Remove the "Up on the board" strip and its gap | −63     |            |
| Add the prize line to the pinned card          | +20     |            |
| Shorter board legs                             | −12     |            |
| Remove the reward tag and its gap              |         | −104       |
| Add the 140 px billboard slot and its gap      |         | +152       |
| **Net**                                        | **−55** | **+48**    |

The page gets 7 px shorter, so it still fits. The Ghost Rooms sky has room for the Village up to 298 px tall, which is three plank rows. Four rows (16 to 20 rooms) add about 70 px, which Requirement 8.4 allows. At 1920 by 1080 the sky row is 740 px tall and four rows fit.

Live data, all behind the public barrels:

| Data                               | Source                                                                        |
| ---------------------------------- | ----------------------------------------------------------------------------- |
| Today's dig (rounds, depth, layer) | daily-dig's public read of `daily.summary`                                    |
| Public rooms                       | `useRoomList`, `sortRoomCards`, `roomCardState` from `~/features/ghost-rooms` |
| Featured_Request                   | ad-bounties' public read of the open Request list                             |
| Pinned drawing                     | `PinnedDrawingSlot` from `~/features/ad-bounties`                             |

`DEMO_DAILY`, `DEMO_ROOMS` and `DEMO_REQUEST` move to the home stories and fixture ports. The `env.NODE_ENV` switch in `src/app/page.tsx` goes.

### Scribble layer

Files in `src/features/home-hill/`: a planned `scribble.ts` (pure) and a planned `components/scribble-layer.tsx` (client).

```ts
export const SCRIBBLE_PIXEL = 3; // CSS px per crayon pixel
export const SCRIBBLE_FADE_START_MS = 12_000;
export const SCRIBBLE_LIFETIME_MS = 14_000;
export const SCRIBBLE_MAX_STROKES = 60;
export const SCRIBBLE_GRAIN_SKIP = 14; // percent of pixels skipped

export interface Stroke {
  colour: 0 | 1 | 2 | 3 | 4;
  points: [number, number][];
  lastAt: number;
}
export function strokeAlpha(stroke: Stroke, now: number, reducedMotion: boolean): number;
export function rasterize(stroke: Stroke, offsetX: number, offsetY: number): [number, number][];
export function grainSkips(x: number, y: number): boolean; // ((x*73856093 ^ y*19349663) >>> 0) % 100 < 14
export function addStroke(strokes: Stroke[], stroke: Stroke): Stroke[]; // drops the oldest past 60
export function canStart(target: Element): boolean;
```

How it draws:

1. One `<canvas aria-hidden="true">` fixed over the viewport, sized `ceil(innerWidth / 3)` by `ceil(innerHeight / 3)`, with `image-rendering: pixelated` and `pointer-events: none`.
2. It sits above the land art and under the signs, tags, boards and buttons, so crayon runs behind sticker cards like on paper.
3. Points are stored in page coordinates divided by 3. Each frame draws them shifted by the scroll offset, so strokes move with the page.
4. Each segment is stepped one crayon pixel at a time. Each step fills a 3 by 3 crayon-pixel square unless `grainSkips` says skip.
5. Alpha is 1 until `SCRIBBLE_FADE_START_MS` after the last point, then falls linearly to 0 at `SCRIBBLE_LIFETIME_MS`. With reduced motion it stays 1 and drops to 0 at 14 s.
6. The `requestAnimationFrame` loop runs only while a stroke exists. A scroll event triggers one redraw.

When a stroke starts:

| Input                     | Rule                                                                                                              |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| mouse, pen                | primary button only; `canStart(target)` is true; `preventDefault` stops text selection                            |
| touch, page can scroll    | the Paper_Area has `touch-action: pan-y`, so up and down drags scroll and sideways drags reach the layer and draw |
| touch, page cannot scroll | the Paper_Area has `touch-action: none`; any drag draws                                                           |
| `pointercancel`           | ends the current stroke                                                                                           |

`canStart` is true when the target is inside an element marked `data-paper` and not inside `a, button, input, textarea, select, label, [role], [data-no-scribble], h1, h2, p, li`. The home `main`, the place columns, the sky and ground wrappers and the land SVG carry `data-paper`. The layer re-checks the scroll state on resize, because that decides `touch-action`.

Colours come from five new tokens, used in rotation per stroke:

| Token        | Light     | Dark      |
| ------------ | --------- | --------- |
| `scribble-1` | `#9046FF` | `#FF9A2E` |
| `scribble-2` | `#F48FB1` | `#F48FB1` |
| `scribble-3` | `#1E8FD0` | `#4FC3F7` |
| `scribble-4` | `#4A9A1C` | `#9CCC65` |
| `scribble-5` | `#E0701A` | `#CDB0FF` |

The layer reads the five values with `getComputedStyle` when a stroke starts, so a theme switch applies to the next stroke. It unmounts on navigation away from home, which clears every stroke and cancels the frame loop.

### Village

`src/features/home-hill/components/village.tsx` keeps `Village` (1180 px and up) and `StackedVillage` (under 1180 px). Both take `RoomCard[]` already sorted by `sortRoomCards`. The `MAX_HOUSES` constant and the busiest-five tag cap go.

```ts
export interface PlotLayout {
  index: number; // position in the sorted list
  row: number; // 0 is the front row
  x: number;
  y: number; // house centre-bottom, px from the village top-left
  houseWidth: number;
  label: { left: number; top: number; width: number; height: number };
  style: "string-tag" | "plank";
}
export function villageColumns(widthPx: number): number; // clamp(floor(width / 100), 4, 7)
export function layoutVillage(
  count: number,
  columns: number,
  widthPx: number,
): { height: number; plots: PlotLayout[] };
```

| Rooms   | Rows                         | Label                                                                         |
| ------- | ---------------------------- | ----------------------------------------------------------------------------- |
| 0       | none                         | the fenced plot and the "For sale: Build a room" sign                         |
| 1 to 6  | one row on the front crest   | tags on strings at two levels, the current prototype look, every house tagged |
| 7 to 20 | `ceil(count / columns)` rows | a plank sign in front of each house                                           |

Rows of planks:

- Row 0 is the front row and takes the first rooms in sort order. The last row holds the rest, centred.
- Row `r` house width is `56 × 0.88^r` px, with height `width × 124 / 110`.
- The plank is `min(plotWidth − 8, 120)` px wide and 56 px tall. It overlaps the bottom 12 px of its own house, like a sign by the door.
- Row pitch is house height plus 44 px, so every back-row plank clears the roofs of the row in front. Rows are 107, 99, 92 and 86 px, so four rows take 384 px.
- At 1440 px the Village is 505 px wide, measured in a dev build, which gives 5 columns. At 1180 px it is 364 px wide, which gives 4.
- Each plot gets a seeded jitter of up to 3 px down and a tilt of ±1.2°, from its index, so the street looks hand drawn.
- Each row stands on a crayon grass ledge: `hill-front` for row 0 and `hill-back` with `hill-back-hatch` behind.

Plank content: the Room_Name in bold 14 px on up to two lines with `line-clamp-2`. Under it, the state line in 13 px: "5 of 8 · **Join**", "Playing · **Watch**" or "Full". A full room's plank uses the `muted` fill and no hover lift.

`StackedVillage` lists every room as a tag in a grid: two columns from 360 px, one column below. Tags are at least 48 px tall. Under the list a decorative row shows up to 6 houses, `aria-hidden`. The "See all" plank goes.

| State       | Element        | Accessible name                              |
| ----------- | -------------- | -------------------------------------------- |
| `open`      | link           | "Wheels of Doom, 5 of 8 players, open. Join" |
| `mid_match` | link           | "Bone Zone, 6 of 8 players, playing. Watch"  |
| `full`      | list item text | "Moon Pie Club, 8 of 8 players, full"        |

Hover and focus lift a house and its label by 3 px; reduced motion removes the lift transition.

### Notice_Board

`NoticeBoard` moves into its own file under `src/features/home-hill/components/` and takes a `HomeRequest`:

```ts
export interface HomeRequest {
  id: string;
  requesterName: string;
  description: string;
  phase: "drawing" | "voting";
  endsAt: string; // ISO; the board shows "Drawing closes in 3d 6h" or "Voting closes in 1d 2h"
  moreOpen: number;
  referenceImage: { url: string; alt: string } | null;
  prizes: { entryPoints: number; topThree: string[] };
  drawHref: string; // from ad-bounties
  voteHref: string; // from ad-bounties
}
export function featuredRequest(requests: readonly OpenRequest[], now: Date): OpenRequest | null;
```

`featuredRequest` is pure: the drawing-phase Request that closes first, else the voting-phase Request that closes first, ties broken by id. The prize line reads "Everyone who takes part earns 50 points. The top 3 win the Espresso Auger, ..." The reference picture keeps its pinned-photo look and takes `alt` from `referenceImage.alt`. The home copy test covers every board string.

### Dark palette

Only the Dark column changes. Purple stays for accents: `ring`, `info`, `brand-purple`, `brand-purple-ink`, `mode-multiplayer`, `tier-6` and the selected theme segment. Strata keep their world colours, including the Gem Pocket indigo: against the new `sky-scene` every Dark stratum is at least ΔE76 28 from the sky (Gem Pocket 34.8), which the daily-dig strata test checks.

| Token                 | Dark now  | Dark new  | OKLCH chroma |
| --------------------- | --------- | --------- | ------------ |
| `background`          | `#15102B` | `#1E1B22` | 0.014        |
| `paper-line`          | `#2A2152` | `#2E2A33` | 0.017        |
| `paper-margin`        | `#5A2F6E` | `#4A3036` | 0.039        |
| `foreground`          | `#F6F0FF` | `#F3EDE4` | 0.014        |
| `card`                | `#221A45` | `#29252E` | 0.017        |
| `secondary`, `accent` | `#2D2357` | `#332E39` | 0.021        |
| `muted-foreground`    | `#CBC1E8` | `#CBC2B6` | 0.019        |
| `border`, `input`     | `#A58CF0` | `#B8AE9F` | 0.024        |
| `shadow`              | `#07040F` | `#0D0B0F` | 0.009        |
| `primary-foreground`  | `#1A1230` | `#1E1B22` | 0.014        |
| `sky-scene`           | `#241A52` | `#262532` | 0.024        |
| `hole`                | `#0B0617` | `#0D0B0F` | 0.009        |
| `hill-far`            | `#2F2A6B` | `#2C3B2B` | 0.034        |
| `hill-far-hatch`      | `#4C42A8` | `#3D5239` | 0.048        |
| `hill-back-dot`       | `#9A7CF0` | `#8FA77C` | 0.066        |
| `hill-front-dot`      | `#CDB0FF` | `#C9D8A6` | 0.069        |
| `river`               | `#6A4EE0` | `#3B6A8A` | 0.073        |
| `river-highlight`     | `#CDB0FF` | `#A8C9DD` | 0.045        |

Template aliases follow: `popover` and `sidebar` take `card`, `muted` and `sidebar-accent` take `secondary`, and the `-foreground` tokens take `foreground`. `destructive-foreground` takes the new `card`.

Dark contrast with the new values, computed from the hex values:

| Pair                           | Ratio | Need |
| ------------------------------ | ----- | ---- |
| Body text on paper             | 14.61 | 4.5  |
| Body text on card              | 12.90 | 4.5  |
| Body text on second panel      | 11.34 | 4.5  |
| Secondary text on paper        | 9.66  | 4.5  |
| Secondary text on card         | 8.53  | 4.5  |
| Secondary text on second panel | 7.50  | 4.5  |
| Primary button text on button  | 8.03  | 4.5  |
| Purple text on card            | 8.05  | 4.5  |
| Fail text on card              | 7.05  | 4.5  |
| Success text on card           | 9.81  | 4.5  |
| Pumpkin text on card           | 8.54  | 4.5  |
| Warning text on paper          | 9.67  | 4.5  |
| Outline on card                | 6.86  | 3    |

`docs/design/DESIGN.md` changes with the tokens:

- The section 1 Dark row becomes "Crayon night: warm charcoal paper, cream ink, pumpkin orange; Kiro purple for accents only".
- The section 2 Dark columns and the Dark contrast column take the values above.
- The Home world row takes the new Dark hill and river values, and the purple crest rim goes. Its village text follows the Village section.
- A new "Scribble crayons" table lists the five scribble tokens.
- The section 4 phone row says the theme switch lives in the account menu under 1180 px.

The tokens test gains two checks: the Dark surface chroma ceiling of 0.03 (Requirement 12.3) and the 12:1 to 16:1 band for Dark body text on paper.

### Site_URL

```ts
// src/shared/config/site.ts
export function resolveSiteUrl(input: { siteUrl?: string; vercelHost?: string }): string;
```

| `NEXT_PUBLIC_SITE_URL` | `NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL` | Result                  |
| ---------------------- | ------------------------------------------- | ----------------------- |
| `https://a.example/`   | any                                         | `https://a.example`     |
| unset                  | `b.example`                                 | `https://b.example`     |
| unset                  | unset                                       | `http://localhost:3000` |

Vercel sets `NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL` at build and runtime for Next.js, without a scheme, and sets it on preview deployments too ([Vercel framework environment variables](https://vercel.com/docs/environment-variables/framework-environment-variables)). The client bundle reads it for the share card (decision S65).

- `src/shared/config/env.js` adds `NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL` to the client schema as a host string, with its `runtimeEnv` line. The `NEXT_PUBLIC_SITE_URL` comment drops the "placeholder" wording.
- The server boot block in `env.js` throws "Set NEXT_PUBLIC_SITE_URL or deploy on Vercel" when the production runtime has neither variable. A build that is never deployed, such as CI, gets `http://localhost:3000`.
- `site.ts` drops `SITE_URL_FALLBACK` and exports `site.url` and `site.host`.
- `src/features/daily-dig/share.ts` drops `SHARE_URL`. `buildShareText` defaults its third line to `site.host`, and `share-card.ts` prints `site.host`. The daily-dig barrel stops exporting `SHARE_URL`.
- A unit test reads every file under `src/` and `packages/` and fails on the product domain written as a literal.

### Legal copy

`site.legal` keeps its shape (`privacy`, `terms`, `refund` as `LegalSection[]`). `effectiveDate` becomes the merge date. The drafts use `{company}`, `{contactEmail}` and `{supportEmail}` for the values already in `site.legal`.

**Terms**

- The game: "OddSketch is a free doodle game run by {company}. You can play as a guest, or sign in with Google or Discord to keep your progress."
- Your drawings: "You keep the rights to what you draw. When you send a drawing to a Doodle Request, you let us show it in the game and in posts about the game."
- Fair play: "Do not draw or write anything hateful, sexual or violent. Do not cheat, spam or attack the service. We remove drawings that break these rules and may block accounts that keep breaking them."
- Points and cosmetics: "Points come from playing. You redeem them for power-ups and cosmetics in the game. Points and cosmetics have no cash value, are never sold on their own and never turn into money. There are no real prizes."
- Sponsor purchases: "A sponsor purchase is a one-off payment that gives an exclusive cosmetic and bonus points. Nothing renews. Our payment provider takes the payment and sends your receipt."
- Age: "You need to be 13 or older to play. If you are under 18, a parent or guardian must agree before you make a sponsor purchase."
- Changes: "The game may change or stop at any time. When these terms change, we update this page and its date."

**Privacy**

- What we collect: "A guest id for your device. If you sign in: your name, email address and profile picture from Google or Discord. Your handle, cosmetics, points, daily results, Request drawings, votes and feedback notes."
- What we do not keep: "Room drawings and room chat are not stored after a match. We never see your card details."
- Why: "To run your account, show scores and the billboard, keep the game fair and learn what to fix."
- Google sign-in: "Sign in with Google shares your name, email address and profile picture. We use them only to run your account, and we never sell or share them."
- Who helps us: "Hosting, the database and sign-in, the room servers, usage counts, error reports, payments, and an image safety check on Request drawings and pictures. Each service sees only what its job needs."
- Analytics: "We count page views and a short list of game events with an anonymous id. We use no advertising trackers."
- How long: "Daily drawings, room results and votes for 30 days. Request drawings for 90 days. Your account until you ask us to delete it. Payment records as long as tax law requires."
- Your choices: "Write to {contactEmail} for a copy of your data or to delete your account. We reply within 30 days."

**Refunds**

- One-off: "Sponsor purchases are one-off payments. Nothing renews."
- How: "To ask for a refund, write to {supportEmail} within 14 days of the purchase. The payment provider returns the money the way you paid."
- What it removes: "A refund removes the supporter item and the bonus points from that purchase that you have not spent yet."
- Points: "Points and anything bought with points cannot be refunded, because they have no cash value."

## Data Models

The `players` table gains `merged_into uuid null` and `merged_at timestamptz null` for the Guest_Merge. The ledger gains the reason `guest_merge` (platform). The feedback table already stores `kind`, `score` and `body`.

Client storage keys:

| Key                                 | Store          | Value                    | Written by                                             |
| ----------------------------------- | -------------- | ------------------------ | ------------------------------------------------------ |
| `oddsketch-link-attempt`            | sessionStorage | `google` or `discord`    | `linkProvider`, `signInWithProvider`                   |
| `oddsketch-guest-merge`             | sessionStorage | the Guest's access token | `signInWithProvider`; removed by `takeGuestMergeToken` |
| `oddsketch-rating-asked:<userId>`   | localStorage   | UTC day, `YYYY-MM-DD`    | `RatingAsk`                                            |
| `oddsketch-house-card-hidden-until` | localStorage   | epoch ms                 | House_Card hide                                        |

## Correctness Properties

Each property is a `fast-check` test over the public function.

- P1 Village fit: take every count from 0 to 20 and every column count from 4 to 7. `layoutVillage` places each room once and keeps every label inside the width. No two labels overlap, and no house of a nearer row covers a label.
- P2 Village determinism: the same count, columns and width always return equal layouts.
- P3 Stroke life: `strokeAlpha` is 1 before 12 s, between 0 and 1 until 14 s, and 0 after. With reduced motion it is only ever 1 or 0.
- P4 Stroke cap: `addStroke` never returns more than 60 strokes and always keeps the newest.
- P5 Slot views: for every event sequence, `nextSlotView` ends in `drawing`, `house` or `board`, and never in `house` when the page's House_Card is claimed.
- P6 Site_URL: for every input, `resolveSiteUrl` returns an origin with no trailing slash, and an explicit `NEXT_PUBLIC_SITE_URL` always wins.
- P7 Ask rule: `askDue` is false for the same UTC day and true for any other.
- P8 Auth return: `readAuthReturn` with no stored attempt is always `null`.
- P9 Merge conservation: for any Guest and player balances, a merge leaves the sum of both balances unchanged and the Guest at 0, and a second merge changes nothing.

## Error Handling

| Case                                        | Handling                                                                                             |
| ------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `linkProvider` rejects before the redirect  | The sign-in body shows the message with `role="alert"`; buttons enable again                         |
| Return with Identity_Conflict               | The conflict step; nothing changes until the player picks                                            |
| `account.mergeGuest` fails or moves nothing | Toast "Signed in as <handle>. Your guest points stayed behind."; the kept token is removed           |
| Return with another error                   | Toast "Sign-in did not finish. Try again."; parameters cleared                                       |
| `signOut` fails                             | Toast "We could not sign you out. Try again."; the menu stays open                                   |
| `profile.me` fails                          | The Account_Button shows the guest look with "Sign in"; a retry runs on the next focus               |
| `feedback.submit` fails                     | The existing dialog messages; the Rating_Ask shows "Could not send. Try again." and keeps the choice |
| `onImpression` rejects                      | Treated as not accepted; the 10 s rule decides                                                       |
| Room list fails to load                     | The Village shows the ghost-rooms error line with a "Try again" button                               |
| No Featured_Request                         | The empty Notice_Board line                                                                          |

## Testing Strategy

- Unit tests (`*.test.ts`, Node environment) cover the pure rules: `readAuthReturn`, `resolveSiteUrl`, `askDue`, `nextSlotView`, `strokeAlpha`, `rasterize`, `addStroke`, `canStart`, `layoutVillage` and `featuredRequest`. They also cover the home copy word check, the legal copy check, the no-domain scan and the tokens checks.
- Static markup tests (`renderToStaticMarkup`) for the presentational views: `LinkCtaView` states, `AccountPanelView` states, `AdSlot` server frame, the Village accessible names.
- Stories show every state. They cover the Account_Button and Account_Panel (loading, guest, linked, conflict, error), the Feedback_Dock and the Rating_Ask. They also cover each AdSlot view and shape, the Village at 0, 1, 6, 7, 12, 15 and 20 rooms, and the Notice_Board phases.
- Playwright specs: a planned `e2e/shell.spec.ts` covers the header, feedback and rating flows on fixture scenarios. A planned `e2e/home.spec.ts` covers the scribble, the village and the board. Both run axe at 375 by 812 and 1440 by 900 in Light and Dark.
- Manual click-through checks are listed per ticket in `tasks.md`.
