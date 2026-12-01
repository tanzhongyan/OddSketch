# Tech Stack

Keep the repo template. Add Supabase for Auth and Postgres, Cloudflare Workers with Durable Objects for rooms, and one in-browser model runtime. Every new direct dependency is justified in its pull request description (see `.kiro/specs/repo-cleanup/requirements.md`, Requirement 5).

Production is Vercel (app), hosted Supabase (Auth and Postgres only) and Cloudflare (rooms). There is no VPS, no Docker production stack and no Supabase Realtime (decisions S21, S22).

## Stack

| Layer        | Choice                                                                                                         | Why                                                                                        |
| ------------ | -------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| App          | Next.js 16 App Router, React 19, TypeScript strict, Bun                                                        | Already in the template                                                                    |
| API          | tRPC 11 for request/response (submit, vote, shop, admin)                                                       | Already in the template                                                                    |
| Database     | Supabase Postgres through Drizzle                                                                              | One hosted Postgres; keeps the template's schema and migrations                            |
| Auth         | Supabase Auth: anonymous sign-in, then link Google or Discord; TOTP for admins                                 | Guest play with no friction; upgrade keeps the same user id                                |
| Realtime     | Cloudflare Worker plus one Durable Object per room and one Lobby Durable Object                                | Server authority for turns and the fuse; cost tracks active rooms (below)                  |
| Canvas       | Plain Canvas 2D, pointer events, Bresenham lines on a 320×240 logical buffer scaled up for display             | Aliased pixel strokes; the CNN input is 28×28 so display size is free                      |
| CNN          | Pretrained QuickDraw classifier in a Web Worker on TensorFlow.js (DoodleNet first) or ONNX Runtime Web         | $0 inference, no training; spike S1 picks the model                                        |
| Moderation   | OpenAI omni-moderation endpoint, called from the server on a drawing submit and on a Request reference picture | Free; screens images for sexual, violent and self-harm content                             |
| Vote ranking | OpenSkill rating (MIT, TrueSkill-style) for Request duels                                                      | Few votes still give an order, and its uncertainty steers pairing                          |
| Payments     | `PaymentProvider` port with Stripe and Adyen adapters, chosen by `PAYMENT_PROVIDER`                            | Hosted checkout; the provider issues receipts and handles tax                              |
| Flags        | Vercel Global Config for kill switches                                                                         | Server-read, no third-party key; PostHog stays for experiments                             |
| Share image  | Client-side PNG export of a 1080×1350 card (canvas), plus a plain-text strip                                   | No server rendering                                                                        |
| Audio        | Short Web Audio SFX generated with a retro sound tool; mute stored locally                                     | Tiny assets, no licensing issues                                                           |
| Hosting      | Vercel (Singapore region in the template), hosted Supabase, Cloudflare                                         | Vercel and Supabase on free tiers; Cloudflare Workers Paid at $5 a month is approved (S66) |

## Realtime model for rooms

Spec: `.kiro/specs/room-realtime-do/requirements.md`. Reference project: [doodleflare](https://github.com/fayazara/doodleflare).

- The Worker verifies the Supabase token and forwards each WebSocket to the Durable Object named by the room code.
- The Room Durable Object holds the connection list (presence), turn order, the fuse alarm, hearts, tombstones and standings. The host only owns settings and start.
- The drawer sends stroke batches every `STROKE_BATCH_MS` (100 ms, floor 50) and the top-1 guess every `GUESS_BROADCAST_MS` (500 ms). The browser runs the CNN every `INFERENCE_INTERVAL_MS` (250 ms) and only when the strokes changed.
- A Lobby Durable Object lists public rooms; each room updates it at most every `LOBBY_UPDATE_MS` (2 s).
- A power-up bought during a turn reaches the Durable Object as a short-lived signed purchase proof from the app. The Durable Object verifies the proof before it resets the fuse, and it never reads Postgres (spec `power-ups`).
- At match end the Durable Object calls a server-only app route with a shared secret to store results for linked players. Guests are not recorded.
- The app creates a room through `rooms.create`, which initialises the Durable Object through the Worker with the same secret.

### Why Durable Objects, and what they cost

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

| Measure                              | Result        | Against the table                                         |
| ------------------------------------ | ------------- | --------------------------------------------------------- |
| Median relay latency                 | 1.3 ms        | Pass bar is under 150 ms; `STROKE_BATCH_MS` stays 100     |
| p95 relay latency                    | 6.6 ms        |                                                           |
| Incoming messages in 5 minutes       | 3,590         | About 12 a second, close to the 13 a second assumed       |
| Billable requests                    | about 188     | 3,590 / 20 plus 8 connects; about 375 per 10 min          |
| Duration                             | 37.5 GB-s     | 300 s at 0.125 GB, half the 75 GB-s of a 10-minute match  |

The local run has no network hop, so it checks the message count and the Room object's own cost, not real latency. The run against a preview deployment is still to do.

Duration sets the bill, not messages. A Worker with a Durable Object is the right shape here because one object per room serialises turns without a game server, alarms give a server clock, and the cost follows active rooms. The rejected options are Supabase Realtime (host browser authority, a 2 million message monthly quota that allows about 20 matches), Ably or Pusher (per-message pricing, no authority) and a VPS game server (dropped by the owner).

## CNN pipeline

Spec: `.kiro/specs/recognition-and-confirm/requirements.md`.

1. Take the drawing's vector strokes and find their bounding box.
2. Scale the doodle into a 256 px square and draw every stroke as a 16 px white line on black, ignoring fills, the way Quick, Draw! made its bitmaps. Then downsample to 28×28 grayscale.
3. Run the pretrained model in a Web Worker so the canvas never stutters, at most every 250 ms and only when strokes changed.
4. Return the top 3 labels over all classes with confidences. The screen shows only the overall top-1 while drawing, and nothing while the canvas is empty.
5. The player submits the current top-1 label with the always-available `Bury it: <top guess>` button (`Pass it: <top guess>` for a room Holder, S59). The button is disabled only on an empty canvas; there is no confidence floor (S60). A daily round takes one submit. In a room the Holder may submit again after a rejected submit until the fuse ends. A round or turn that ends with no submit fails, with no pick list and no pick window.
6. Each theme has a fixed list of QuickDraw classes and each class has a fixed tier (below). A submitted label counts when it is in the theme's list. The confidence is stored for stats and never checked. The tier of the label sets the depth. Nothing is chosen, demoted or promoted at runtime.

The model loads lazily and the browser caches it after first use. No model is trained by the team.

## Prompt data and tier pipeline

Spec: `.kiro/specs/daily-dig/prompt-themes.md`. Prompt data is a committed TypeScript module in the shared contract package. The app, the Worker and tests all import it, and the game never recomputes a tier. The catalogue holds about 120 themes. Each date gets 7 distinct themes from a deterministic shuffle seeded by the date, with no repeat until every eligible theme has been used (S61). An admin can override any date.

The module comes from a one-off offline pipeline that the team runs and reviews before committing. The scripts live under a planned tier script, are not part of the app bundle and are not a runtime dependency.

1. Word-frequency prior: score each class word with the `wordfreq` word list, so that common words rank as more obvious.
2. Language-model pass: one prompt per theme asks which class most people would draw first, and returns a ranking.
3. Team review: the team reads the ranking per theme and may swap neighbours. The reviewed ranking is final.
4. Recognition filter: drop any class whose share of drawings with the QuickDraw `recognized` flag set is below `CLASS_MIN_RECOGNISED_RATE` (default 0.8). A theme left with fewer than 5 classes is reviewed by hand.
5. Tier assignment: a fixed rule turns each class's rank within its theme into one of six tiers (Crumb 4 m, Pebble 8 m, Nugget 15 m, Crystal 28 m, Relic 45 m, Moonstone 70 m).

The live "% of players drew this" in the daily screens is a count query over stored rounds and is shown as social info only.

## Moderation pipeline

1. The server renders the strokes of a Request drawing to a PNG. A Request's reference picture, supplied by staff when the Request is created, is sent as it is.
2. It calls omni-moderation. Flagged drawings are rejected; clean ones go into the voting pool.
3. Any player can report. Three reports auto-hide the drawing until staff rule on it in the admin console.
4. Room chat passes a local profanity filter; drawings in rooms are not stored, so they are not screened.
5. A Request's reference picture is checked for type and size from its own bytes (PNG, JPEG or WebP, 256 KiB, 1024 px a side), moderated before anything is stored, kept in Postgres and served from the app's own domain. A flagged picture or a failed moderation call rejects the Request, so staff retry.

## Payments, points, flags and admin

- Payments: `.kiro/specs/payments-provider-port/requirements.md`. Points are never sold on their own. A sponsor purchase gives an exclusive cosmetic plus bonus points, and points buy power-ups and cosmetics (S17). The sponsor checkout starts only after the player ticks "I am 18 or older, or a parent or guardian agrees to this purchase" (S67).
- Points economy: earning rates, caps and prices are in `docs/product/game-design.md` "Points economy" (A21, A33 to A36). The numbers live once in the economy module of `packages/shared/contract/` (fe-be-contract task 19.8), and `earnPlayPoints` applies the caps on the server. Every points spend uses the shared `RedeemDialog` (S68).
- Guest merge: a guest who signs in to an existing player sends both tokens to `account.mergeGuest`, which moves the points and items in one transaction (A37). Spec `app-shell-and-comfort`.
- Flags: `.kiro/specs/feature-flags/requirements.md`. The cosmetics shop and the sponsor page are gated.
- Admin: `.kiro/specs/admin-access/requirements.md` and `.kiro/specs/admin-console/requirements.md`. An admin signs in with a linked Google or Discord account, then a TOTP factor at AAL2. Super-admins come from `SUPER_ADMIN_USER_IDS` and grant staff roles in an allowlist table with an append-only audit log. Sessions last 8 h. Others see a plain 404 (S33).

## Day-1 spikes

| Spike            | Pass bar                                                                                                                         | Owner     |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------- | --------- |
| S1 CNN fit       | DoodleNet top-3 ≥ 80% on 200 team doodles from our palette canvas; model under 10 MB; inference under 50 ms on a mid-range phone | Zhong Yan |
| S2 Realtime load | 8 clients, 5-minute room on the Worker, median stroke latency under 150 ms, request and duration numbers match the table above   | Zhong Yan |
| S3 Auth link     | Anonymous user plays, links Google, keeps the same id and points                                                                 | Weishen   |

## Environment

New variables go through the template's env validation and DEVELOPMENT.md.

| Variable group | Variables                                                                | Side                                                                                                    |
| -------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------- |
| Supabase       | URL, anon key, service role key                                          | Anon key public; service role server-only                                                               |
| Worker link    | `WORKER_URL`, `WORKER_SECRET`                                            | Server-only; the Worker holds the same secret and the Supabase verification key as bindings             |
| Moderation     | OpenAI API key                                                           | Server-only                                                                                             |
| Payments       | `PAYMENT_PROVIDER`, Stripe keys, Adyen keys                              | Server-only                                                                                             |
| Flags          | `EDGE_CONFIG`, `FEATURE_FLAGS_OVERRIDE`                                  | Server-only                                                                                             |
| Power-ups      | `POWERUP_PROOF_SECRET`                                                   | Server-only; the Worker holds the same secret as a binding to verify purchase proofs                    |
| Admin          | `SUPER_ADMIN_USER_IDS`, `ADMIN_SESSION_SECRET`                           | Server-only; the Supabase user ids of the super-admins, and the key that signs the admin session cookie |
| Site           | `NEXT_PUBLIC_SITE_URL`, then `NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL` | Public; the only source of the site URL, with `http://localhost:3000` in development (S65)              |
