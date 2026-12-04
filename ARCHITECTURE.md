# Architecture

Code map, request flow, stack and decisions for OddSketch. A feature is a vertical slice; shared infrastructure sits in `src/server/` and `src/shared/`.

## Contents

- [Request flow](#request-flow)
- [Code map](#code-map)
- [Invariants](#invariants)
- [Cross-cutting concerns](#cross-cutting-concerns)
- [Stack and design](#stack-and-design)
- [Decisions](#decisions)

## Request flow

```mermaid
flowchart LR
    Browser["Browser<br/>(client + FeedbackDialog + AnalyticsProvider)"] --> Proxy["src/proxy.ts<br/>x-request-id"]
    RSC["Server Component<br/>(src/trpc/server.ts)"] --> Root["src/server/api/root.ts"]
    Proxy --> Api["/api/trpc + /api/analytics + /api/webhooks<br/>limitBody + rateLimit"]
    Api --> Auth["src/server/auth/index.ts<br/>user / admin session"]
    Auth --> Ctx["trpc.ts<br/>timingMiddleware + errorFormatter"]
    Ctx --> Root
    Root --> Router["src/features/<name>/server/router.ts<br/>protectedProcedure / adminProcedure + Zod"]
    Router --> DB[("PostgreSQL / Supabase<br/>pooler-safe + direct migrate")]
    Api --> Obs["log.ts + instrumentation.ts + error-reporter.ts"]
```

## Code map

Reuse these modules before writing new helpers.

| Path                                                | Responsibility                                       | Reuse, don't recreate                                                                                      |
| --------------------------------------------------- | ---------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `src/app/`                                          | Routes, layouts, API handlers, error boundaries      | Fetch through `~/trpc/server` or `~/trpc/react`; route handlers may import `~/server/db`                   |
| `src/app/api/trpc/[trpc]/route.ts`                  | HTTP entry for tRPC                                  | Applies `limitBody`, attaches `x-request-id`, logs errors in all envs                                      |
| `src/app/api/webhooks/payments/[provider]/route.ts` | Provider-agnostic payment webhook route              | Delegates to `handlePaymentWebhook`; `/api/webhooks/stripe` shares the same engine                         |
| `src/proxy.ts`                                      | Sets `x-request-id` on requests and responses        | Read it back via `requestIdFrom`                                                                           |
| `src/instrumentation.ts`                            | Next.js `register` and `onRequestError` hooks        | Logs crashes as JSON and forwards to Sentry when `SENTRY_DSN` is set                                       |
| `src/features/<name>/components/`                   | UI for one feature                                   | Compose primitives from `~/shared/components/ui`                                                           |
| `src/features/<name>/server/router.ts`              | Feature tRPC router                                  | Use `protectedProcedure` (filter by `ctx.ownerId`) or `adminProcedure`                                     |
| `src/features/<name>/schemas/`                      | Zod input schemas                                    | Share one schema between router and client forms                                                           |
| `src/features/<name>/index.ts`                      | Public client-safe exports                           | Other code imports `~/features/<name>`, never deep paths                                                   |
| `src/features/<name>/server/index.ts`               | Server-only exports for other features               | Server code of another feature imports `~/features/<name>/server`, never deeper                            |
| `src/server/auth/index.ts`                          | Isolated session & role resolver                     | Swap `getServerSession` here for Better Auth or Supabase Auth                                              |
| `src/server/api/trpc.ts`                            | Context, timing middleware, procedures               | `publicProcedure`, `protectedProcedure`, `adminProcedure`, `rateLimit`                                     |
| `src/server/api/root.ts`                            | Aggregates feature routers                           | One entry per feature slice                                                                                |
| `src/server/api/rate-limit.ts`                      | Rate-limit classes for tRPC routes                   | `limits`, `clientIpFrom`, `rateLimitResponse`                                                              |
| `src/server/api/memory-limiter.ts`                  | Bounded sliding-window rate limiter                  | `createMemoryRateLimiter`                                                                                  |
| `src/server/api/body-limit.ts`                      | 1 MB request body cap                                | `limitBody`                                                                                                |
| `src/server/api/parse.ts`                           | Validated route-handler body parsing                 | `parseJsonBody` (handles invalid JSON -> 400), `readRawBody` for HMAC webhooks                             |
| `src/server/db/`                                    | Drizzle client, pooler options, and schema           | `options.ts` sets `prepare: false` for port `6543`/PgBouncer; `drizzle.config.ts` uses direct              |
| `src/server/payments/`                              | `PaymentProvider` interface & webhook engine         | Implement `PaymentProvider` under `src/server/payments/providers/`; active provider via `PAYMENT_PROVIDER` |
| `src/server/email.ts`                               | Transactional email via Resend HTTP API              | `sendEmail`; dev console fallback is local-dev only                                                        |
| `src/server/analytics.ts`                           | Server-side analytics & feature flags                | `trackServer` and `getFeatureFlag` (dormant when `POSTHOG_API_KEY` unset)                                  |
| `src/server/error-reporter.ts`                      | Zero-dep Sentry envelope error reporter              | Dormant unless `SENTRY_DSN` is set                                                                         |
| `src/server/cron.ts`                                | Constant-time bearer cron guard                      | `cronAuthorized` with `CRON_SECRET`                                                                        |
| `src/server/log.ts`                                 | JSON request and error logging                       | `logRequest`, `logError`, `requestIdFrom`                                                                  |
| `src/shared/components/ui/`                         | shadcn/Base UI primitives                            | Add with `bunx shadcn add`; keep feature logic out                                                         |
| `src/shared/components/analytics-provider.tsx`      | Opt-in client PostHog replay/heatmaps/flags          | Dormant unless `NEXT_PUBLIC_POSTHOG_KEY` is set; exposes `useFeatureFlag`                                  |
| `src/shared/config/env.js`                          | Validated environment schema                         | Import `{ env }` from here; never read `process.env` elsewhere                                             |
| `src/shared/config/site.ts`                         | Brand, titles, nav, legal copy                       | Read by layout, manifest, OG image, sitemap, legal pages; gated by `make brand-check`                      |
| `src/shared/brand/icon.ts`                          | The crayon icon drawing                              | Source of the favicon, app icons and logo; edit it, then run `make icons`                                  |
| `src/shared/config/dev-guard.ts`                    | Local-dev shortcut guard                             | `devShortcutsEnabled`, `assertLocalDev`                                                                    |
| `src/shared/config/security-headers.js`             | Global HTTP security headers                         | Applied by `next.config.js`                                                                                |
| `src/shared/lib/utils.ts`                           | `cn` Tailwind class merger                           | Use for conditional classes                                                                                |
| `src/trpc/`                                         | tRPC React provider, RSC options proxy, query client | `useTRPC` from `~/trpc/react`; `trpc`/`HydrateClient` from `~/trpc/server`                                 |
| `packages/shared/tokens.ts`                         | Light & dark `oklch()` brand tokens                  | Edit here, then run `make tokens` and `make contrast`                                                      |
| `packages/shared/analytics.ts`                      | Split client vs server analytics taxonomy            | `track` (client-safe only) vs `trackServer` (server events)                                                |
| `e2e/`                                              | Playwright smoke, crawler, axe a11y specs            | Run with `make e2e`, `make crawl`, `make a11y`                                                             |
| `.storybook/`                                       | Mock providers and theme switcher                    | Stories colocate as `*.stories.tsx`                                                                        |
| `drizzle/`                                          | Generated SQL migrations & snapshots                 | Generate via `make db-generate`; gated by `make db-check`                                                  |
| `.ast-grep/rules/`                                  | Import boundary and anti-slop rules                  | Every rule has matching tests in `.ast-grep/tests/`                                                        |

## Invariants

- Read environment variables only via `~/shared/config/env`. [enforced by ast-grep]
- `src/shared/**` never imports `~/features/**`. [enforced by ast-grep]
- Features import other features only via `~/features/<name>`, or `~/features/<name>/server` for server-only code. [enforced by ast-grep]
- `"use client"` files never import `~/server/**` or `server-only`. [enforced by ast-grep]
- Pages and layouts never import `~/server/db`. [enforced by ast-grep]
- Raw hex colors and raw form controls are banned outside UI primitives and generated tokens. [enforced by ast-grep]
- Route bodies go through `parseJsonBody` or `readRawBody`. [enforced by ast-grep]
- Money columns use `d.integer()` minor units; analytics uses taxonomy helpers; console logging lives only in `src/server/log.ts` and `src/server/email.ts`. [enforced by ast-grep]
- User-owned queries filter by `ctx.ownerId`; admin views require `adminProcedure`. [enforced by DB tests & review]
- Unauthenticated requests fail closed with `UNAUTHORIZED`; the Supabase variables are required at boot in production/preview. [enforced by vitest]
- `drizzle/` migrations match `src/server/db/schema.ts` with zero drift. [enforced by `make db-check`]
- Every directory and dependency is declared in `scripts/repo-policy.json`. [enforced by `make policy`]

## Cross-cutting concerns

- **Config.** `src/shared/config/env.js` validates env vars with Zod at boot and skips validation only when `SKIP_ENV_VALIDATION=1`.
- **Errors.** tRPC `errorFormatter` attaches `requestId` (`x-request-id`) and redacts `INTERNAL_SERVER_ERROR` messages in production. Unhandled server/route errors pass through `src/instrumentation.ts` (`onRequestError`) and optional `reportServerError`.
- **Auth.** `src/server/auth/index.ts` provides `getServerSession`, which verifies an `Authorization: Bearer` Supabase token through `src/server/auth/verify.ts`.
- **Database.** `src/server/db/index.ts` auto-disables prepared statements on transaction poolers (`:6543`, `?pgbouncer=true`, `.pooler.supabase.com`) and bounds connection counts; `drizzle.config.ts` prefers `DATABASE_DIRECT_URL` for migrations.
- **Payments.** `src/server/payments/port/webhook.ts` verifies signatures via the active order-port provider adapter, records each event in `webhook_events` (with its order id), applies it in its own transaction, and runs post-commit analytics outside the transaction.
- **Analytics.** `packages/shared/analytics.ts` separates client-safe events from server-only events (`subscription_started`, `signup_completed`) so browsers cannot forge billing or auth telemetry.

## Stack and design

Keep the repo template. Add Supabase for Auth and Postgres, Cloudflare Workers with Durable Objects for rooms, and one in-browser model runtime. Every new direct dependency is justified in its pull request description (see the dependency policy under Decisions).

Production is Vercel (app), hosted Supabase (Auth and Postgres only) and Cloudflare (rooms). There is no VPS, no Docker production stack and no Supabase Realtime (decisions S21, S22).

### Stack

| Layer        | Choice                                                                                                 | Why                                                                                        |
| ------------ | ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------ |
| App          | Next.js 16 App Router, React 19, TypeScript strict, Bun                                                | Already in the template                                                                    |
| API          | tRPC 11 for request/response (submit, vote, shop, admin)                                               | Already in the template                                                                    |
| Database     | Supabase Postgres through Drizzle                                                                      | One hosted Postgres; keeps the template's schema and migrations                            |
| Auth         | Supabase Auth: anonymous sign-in, then link Google; TOTP for admins                                    | Guest play with no friction; upgrade keeps the same user id                                |
| Realtime     | Cloudflare Worker plus one Durable Object per room and one Lobby Durable Object                        | Server authority for turns and the fuse; cost tracks active rooms (below)                  |
| Canvas       | Plain Canvas 2D, pointer events, Bresenham lines on a 320×240 logical buffer scaled up for display     | Aliased pixel strokes; the CNN input is 28×28 so display size is free                      |
| CNN          | Pretrained QuickDraw classifier in a Web Worker on TensorFlow.js (DoodleNet first) or ONNX Runtime Web | $0 inference, no training; spike S1 picks the model                                        |
| Moderation   | Staff review in the admin console; no external AI service                                              | Recognition runs in the browser, so no AI key is needed                                    |
| Vote ranking | OpenSkill rating (MIT, TrueSkill-style) for Request duels                                              | Few votes still give an order, and its uncertainty steers pairing                          |
| Payments     | `PaymentProvider` port with Stripe and Adyen adapters, chosen by `PAYMENT_PROVIDER`                    | Hosted checkout; the provider issues receipts and handles tax                              |
| Flags        | Vercel Global Config for kill switches                                                                 | Server-read, no third-party key; PostHog stays for experiments                             |
| Share image  | Client-side PNG export of a 1080×1350 card (canvas), plus a plain-text strip                           | No server rendering                                                                        |
| Audio        | Short Web Audio SFX generated with a retro sound tool; mute stored locally                             | Tiny assets, no licensing issues                                                           |
| Hosting      | Vercel (Singapore region in the template), hosted Supabase, Cloudflare                                 | Vercel and Supabase on free tiers; Cloudflare Workers Paid at $5 a month is approved (S66) |

### Realtime model for rooms

Spec: `.kiro/specs/room-realtime-do/requirements.md`. Reference project: [doodleflare](https://github.com/fayazara/doodleflare).

- The Worker verifies the Supabase token and forwards each WebSocket to the Durable Object named by the room code.
- The Room Durable Object holds the connection list (presence), turn order, the fuse alarm, hearts, tombstones and standings. The host only owns settings and start.
- The drawer sends stroke batches every `STROKE_BATCH_MS` (100 ms, floor 50) and the top-1 guess every `GUESS_BROADCAST_MS` (500 ms). The browser runs the CNN every `INFERENCE_INTERVAL_MS` (250 ms) and only when the strokes changed.
- A Lobby Durable Object lists public rooms; each room updates it at most every `LOBBY_UPDATE_MS` (2 s).
- A power-up bought during a turn reaches the Durable Object as a short-lived signed purchase proof from the app. The Durable Object verifies the proof before it resets the fuse, and it never reads Postgres (spec `power-ups`).
- At match end the Durable Object calls a server-only app route with a shared secret to store results for linked players. Guests are not recorded.
- The app creates a room through `rooms.create`, which initialises the Durable Object through the Worker with the same secret.

#### Why Durable Objects, and what they cost

Prices from the [Durable Objects pricing page](https://developers.cloudflare.com/durable-objects/platform/pricing/). Content was rephrased for compliance with licensing restrictions.

- Incoming WebSocket messages count at 20 to 1 as billable requests. Outgoing messages are free, so fan-out to 7 watchers costs nothing extra.
- Duration is billed in wall-clock time at 128 MB while an object is active. Idle rooms hibernate and are not billed for duration.
- Free plan: 100,000 requests and 13,000 GB-s a day. Paid plan: $5 a month with 1 million requests and 400,000 GB-s included, then $0.15 per million requests and $12.50 per million GB-s.

| One 10-minute match, 8 players           | Number                                                        |
| ---------------------------------------- | ------------------------------------------------------------- |
| Incoming messages                        | about 7,800 (10 strokes + 2 guesses + about 1 other a second) |
| Billable requests                        | about 420 (plus connects and alarms)                          |
| Duration                                 | 75 GB-s                                                       |
| Matches a day on the Free plan           | about 170                                                     |
| Matches a month included on Paid         | about 5,300                                                   |
| Cost of 1,000 matches over the allowance | about $0.94                                                   |

Spike S2, local run (`bun workers/scripts/load.ts --url ws://127.0.0.1:8787 --minutes 5` against `make workers-dev`, one machine, 8 clients, one drawer at a time sending a stroke batch every `STROKE_BATCH_MS` and a guess every `GUESS_BROADCAST_MS`):

| Measure                        | Result    | Against the table                                        |
| ------------------------------ | --------- | -------------------------------------------------------- |
| Median relay latency           | 1.3 ms    | Pass bar is under 150 ms; `STROKE_BATCH_MS` stays 100    |
| p95 relay latency              | 6.6 ms    |                                                          |
| Incoming messages in 5 minutes | 3,590     | About 12 a second, close to the 13 a second assumed      |
| Billable requests              | about 188 | 3,590 / 20 plus 8 connects; about 375 per 10 min         |
| Duration                       | 37.5 GB-s | 300 s at 0.125 GB, half the 75 GB-s of a 10-minute match |

The local run has no network hop, so it checks the message count and the Room object's own cost, not real latency. The run against a preview deployment is still to do.

Duration sets the bill, not messages. A Worker with a Durable Object is the right shape here because one object per room serialises turns without a game server, alarms give a server clock, and the cost follows active rooms. The rejected options are Supabase Realtime (host browser authority, a 2 million message monthly quota that allows about 20 matches), Ably or Pusher (per-message pricing, no authority) and a VPS game server (dropped by the owner).

### CNN pipeline

Spec: `.kiro/specs/recognition-and-confirm/requirements.md`.

1. Take the drawing's vector strokes and find their bounding box.
2. Scale the doodle into a 256 px square and draw every stroke as a 16 px white line on black, ignoring fills, the way Quick, Draw! made its bitmaps. Then downsample to 28×28 grayscale.
3. Run the pretrained model in a Web Worker so the canvas never stutters, at most every 250 ms and only when strokes changed.
4. Return the top 3 labels over all classes with confidences. The screen shows only the overall top-1 while drawing, and nothing while the canvas is empty.
5. The player submits the current top-1 label with the always-available `Bury it: <top guess>` button (`Pass it: <top guess>` for a room Holder, S59). The button is disabled only on an empty canvas; there is no confidence floor (S60). A daily round takes one submit. In a room the Holder may submit again after a rejected submit until the fuse ends. A round or turn that ends with no submit fails, with no pick list and no pick window.
6. Each theme has a fixed list of QuickDraw classes and each class has a fixed tier (below). A submitted label counts when it is in the theme's list. The confidence is stored for stats and never checked. The tier of the label sets the depth. Nothing is chosen, demoted or promoted at runtime.

The model loads lazily and the browser caches it after first use. No model is trained by the team.

### Prompt data and tier pipeline

Spec: `.kiro/specs/daily-dig/prompt-themes.md`. Prompt data is a committed TypeScript module in the shared contract package. The app, the Worker and tests all import it, and the game never recomputes a tier. The catalogue holds about 120 themes. Each date gets 7 distinct themes from a deterministic shuffle seeded by the date, with no repeat until every eligible theme has been used (S61). An admin can override any date.

The module comes from a one-off offline pipeline that the team runs and reviews before committing. The scripts live under a planned tier script, are not part of the app bundle and are not a runtime dependency.

1. Word-frequency prior: score each class word with the `wordfreq` word list, so that common words rank as more obvious.
2. Language-model pass: one prompt per theme asks which class most people would draw first, and returns a ranking.
3. Team review: the team reads the ranking per theme and may swap neighbours. The reviewed ranking is final.
4. Recognition filter: drop any class whose share of drawings with the QuickDraw `recognized` flag set is below `CLASS_MIN_RECOGNISED_RATE` (default 0.8). A theme left with fewer than 5 classes is reviewed by hand.
5. Tier assignment: a fixed rule turns each class's rank within its theme into one of six tiers (Crumb 4 m, Pebble 8 m, Nugget 15 m, Crystal 28 m, Relic 45 m, Moonstone 70 m).

The live "% of players drew this" in the daily screens is a count query over stored rounds and is shown as social info only.

### Moderation

1. Request drawings and staff-uploaded reference pictures are not sent to an external AI service. `moderateAd` and `moderateImage` in `src/features/ad-bounties/server/moderation.ts` set every drawing to `pending` for staff review and accept a picture after the checks below.
2. Any player can report. Three reports (`REPORT_AUTO_HIDE_THRESHOLD`) auto-hide the drawing until staff rule on it in the admin console.
3. Room chat passes a local profanity filter; drawings in rooms are not stored, so they are not screened.
4. A Request's reference picture is checked for type and size from its own bytes (PNG, JPEG or WebP, 256 KiB, 1024 px a side), kept in Postgres and served from the app's own domain.

### Payments, points, flags and admin

- Payments: `.kiro/specs/payments/requirements.md`. Points are never sold on their own. A sponsor purchase gives an exclusive cosmetic plus bonus points, and points buy power-ups and cosmetics (S17). The sponsor checkout starts only after the player ticks "I am 18 or older, or a parent or guardian agrees to this purchase" (S67).
- Points economy: earning rates, caps and prices are in [GAME_DESIGN.md](GAME_DESIGN.md) "Points economy" (A21, A33 to A36). The numbers live once in the economy module of `packages/shared/contract/` (fe-be-contract task 19.8), and `earnPlayPoints` applies the caps on the server. Every points spend uses the shared `RedeemDialog` (S68).
- Guest merge: a guest who signs in to an existing player sends both tokens to `account.mergeGuest`, which moves the points and items in one transaction (A37). Spec `app-shell-and-comfort`.
- Flags: `.kiro/specs/feature-flags/requirements.md`. The cosmetics shop and the sponsor page are gated.
- Admin: `.kiro/specs/admin/requirements.md` and `.kiro/specs/admin/requirements.md`. An admin signs in with a linked Google account, then a TOTP factor at AAL2. Super-admins come from `SUPER_ADMIN_USER_IDS` and grant staff roles in an allowlist table with an append-only audit log. Sessions last 8 h. Others see a plain 404 (S33).

### Day-1 spikes

| Spike            | Pass bar                                                                                                                         | Owner     |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------- | --------- |
| S1 CNN fit       | DoodleNet top-3 ≥ 80% on 200 team doodles from our palette canvas; model under 10 MB; inference under 50 ms on a mid-range phone | Zhong Yan |
| S2 Realtime load | 8 clients, 5-minute room on the Worker, median stroke latency under 150 ms, request and duration numbers match the table above   | Zhong Yan |
| S3 Auth link     | Anonymous user plays, links Google, keeps the same id and points                                                                 | Weishen   |

## Decisions

One short entry per irreversible choice. A change of mind is a new entry that says what it replaces. A new top-level or `src/` directory needs an entry here and a matching `layout.allow` change in `scripts/repo-policy.json`, in the same pull request.

### Record decisions here (2026-10-27)

- **Context:** structural choices made without a record get reversed by people who do not know why they were made.
- **Decision:** keep a short Context, Decision, Consequence entry in this section for each irreversible technical choice.
- **Consequence:** a reader finds the reason next to the code map. `make policy` fails on a directory that is not allowed, which prompts the entry.

### T3 stack with feature folders (2026-10-27)

- **Context:** the app needs a typed web app and API from one codebase that typechecks from the schema to the component with no code generation.
- **Decision:** Next.js App Router, tRPC, Drizzle over PostgreSQL, Tailwind CSS and shadcn/ui, with Bun. Code is grouped by feature under `src/features/<name>/`; shared infrastructure sits in `src/server/` and `src/shared/`; `src/app/` holds routes only. ast-grep enforces the boundaries. Identity is verified: `getServerSession` reads an `Authorization: Bearer` token and checks it with Supabase `auth.getClaims()`, and no request header sets identity.
- **Consequence:** a feature touches one folder plus one line in `src/server/api/root.ts`, and moving a feature into its own package later is a folder move. Bun and Next.js move quickly, so expect weekly Renovate bumps.

### Frontend dependency policy (2026-10-27)

- **Context:** without a table, each contributor decides alone when a library is justified, and the bundle grows by habit.
- **Decision:** start with the default and add the preferred library only when its trigger is true, with the rationale in the pull request description.
- **Consequence:** a pull request that adds a library cites a trigger or explains why the default was not enough. The repository stays a single package until a second deployable needs the same code; then the shared code moves to a Bun workspace at `packages/<name>` with an explicit `exports` map. shadcn primitives stay in `src/shared/components/ui`.

| Capability                      | Default with no new dependency                                   | Trigger that justifies a library                                                              | Preferred library                            |
| ------------------------------- | ---------------------------------------------------------------- | --------------------------------------------------------------------------------------------- | -------------------------------------------- |
| Server state                    | tRPC with TanStack Query (already installed)                     | None; do not add a second fetching layer                                                      | `@tanstack/react-query`                      |
| Client or global state          | `useState`, `useReducer`, context for one subtree                | Three or more distant components read and write the same state, or updates re-render too much | `zustand`                                    |
| URL state (filters, pagination) | `useSearchParams` and `router.replace`                           | More than three params, or typed parsing is repeated in two places                            | `nuqs`                                       |
| Forms                           | Controlled inputs with the feature's Zod schema                  | Five or more fields, dependent fields, or field arrays                                        | `react-hook-form` with `@hookform/resolvers` |
| Dates and times                 | `Intl.DateTimeFormat`, then `Temporal` when the runtime ships it | Time zone arithmetic that `Intl` cannot do                                                    | `date-fns`                                   |
| Tables                          | A semantic `<table>` with `map`                                  | Sorting, column resizing or virtualised rows above roughly 500 rows                           | `@tanstack/react-table`                      |
| Charts                          | A table or inline SVG                                            | Two or more chart types, or interactive tooltips                                              | `recharts`                                   |
| Animation                       | CSS transitions and `tw-animate-css`                             | Layout or gesture animation CSS cannot express                                                | `motion`                                     |
| Icons                           | `lucide-react` only                                              | None; a second icon set is not allowed                                                        | `lucide-react`                               |
| Toasts                          | An inline status region                                          | Two or more features raise transient messages                                                 | `sonner` through `shadcn add sonner`         |
| Rich text                       | `<textarea>`                                                     | Users need formatting, mentions or embeds                                                     | `@tiptap/react`                              |
| i18n                            | Plain strings in one locale                                      | A second locale is a product requirement                                                      | `next-intl`                                  |
| Validation                      | `zod` only                                                       | None; do not add a second validator                                                           | `zod`                                        |

### Official Adyen API library for Adyen payments (2026-12-02)

- **Context:** Adyen is the second provider behind the order port (`src/server/payments/port`) and needs payment-link creation, notification HMAC verification and a typed Checkout client. The hand-written HTTP client did not track Adyen's API versions.
- **Decision:** use `@adyen/api-library` (MIT, published by Adyen). Payment links go through `CheckoutAPI`'s `PaymentLinksApi` with the injected `fetch`, so tests stay local. The client is built lazily because the library throws at construction in LIVE mode without the live endpoint prefix. HMAC checks use `hmacValidator.validateHMACSignature` for the constant-time comparison only; the signed string is built in `src/server/payments/providers/adyen.ts` because the library's builder does not escape `:` and `\`, which Adyen's algorithm requires.
- **Consequence:** the checkout base path is `v72`, the library default. Upgrading the library can change the API version, so check the checkout path and the HMAC tests in `src/server/payments/providers/adyen.test.ts`.
