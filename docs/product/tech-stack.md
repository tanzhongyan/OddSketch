# Tech Stack

Keep the repo template. Add one backend service (Supabase) and one model runtime. Every new direct dependency still goes in the dependency ledger.

## Stack

| Layer       | Choice                                                                                        | Why                                                                              |
| ----------- | --------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| App         | Next.js 16 App Router, React 19, TypeScript strict, Bun                                       | Already in the template                                                          |
| API         | tRPC 11 for request/response (submit, vote, shop)                                             | Already in the template                                                          |
| Database    | Supabase Postgres through Drizzle                                                             | One hosted Postgres; keeps the template's schema and migrations                  |
| Auth        | Supabase Auth: anonymous sign-in, then link Google or Discord                                 | Guest play with no friction; upgrade keeps the same user id                      |
| Realtime    | Supabase Realtime broadcast (strokes, guesses, chat) and presence (room members, public list) | No game server to host; free tier allows 200 connections and 2M messages a month |
| Canvas      | Plain Canvas 2D, pointer events, Bresenham lines on an offscreen 320×240 buffer               | Aliased pixel strokes; no engine needed                                          |
| CNN         | QuickDraw classifier in the browser on TensorFlow.js (DoodleNet first) or ONNX Runtime Web    | $0 inference, instant guesses                                                    |
| Moderation  | OpenAI omni-moderation endpoint, called from the server on ad submit                          | Free; screens images for sexual, violent and self-harm content                   |
| Share image | Client-side GIF or PNG encoder (gifenc or canvas export)                                      | No server rendering                                                              |
| Audio       | Short Web Audio SFX generated with a retro sound tool; mute stored locally                    | Tiny assets, no licensing issues                                                 |
| Hosting     | Vercel (Singapore region in the template) plus Supabase                                       | Both have free tiers                                                             |

## Realtime model for rooms

- One Supabase channel per room, named by its code.
- Presence carries each member's handle, character, lives and ready state. The lobby reads presence from public rooms.
- The drawer broadcasts stroke batches every 50 ms and the top-3 guesses every 250 ms.
- The host's browser owns turn order and the fuse clock. It broadcasts turn start, turn result and match end.
- When the host leaves, the earliest-joined remaining member takes over the host role.
- The host writes match results to Postgres through tRPC at match end.

### Message budget

At 8 players, one drawer sends about 24 messages a second, and each is delivered to 7 watchers. A 10-minute match then comes to roughly 100k delivered messages, which fits the free quota for a demo and judging. Batch harder if the spike says otherwise.

## CNN pipeline

1. Read the 320×240 buffer and find the bounding box of non-background pixels.
2. Pad it to a square with a margin, flatten every colour to white on black, then downsample to 28×28 grayscale.
3. Run the model in a Web Worker so the canvas never stutters.
4. Return the top 3 labels with confidences.
5. The prompt layer maps labels to categories; the threshold starts at 0.5 and is tuned in the spike.

The model loads lazily and is cached by the service worker after first use.

## Moderation pipeline

1. The server renders the ad strokes to a PNG.
2. It calls omni-moderation. Flagged drawings are rejected; clean ones go into the voting pool.
3. Any player can report. Three reports auto-hide the ad until an admin rules on it.
4. Room chat passes a local profanity filter; drawings in rooms are not stored, so they are not screened.

## Day-1 spikes

| Spike            | Pass bar                                                                                                                         | Owner       |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| S1 CNN fit       | DoodleNet top-3 ≥ 80% on 200 team doodles from our palette canvas; model under 10 MB; inference under 50 ms on a mid-range phone | Daily owner |
| S2 Realtime load | 8 clients, 5-minute room, median stroke latency under 150 ms, message count within budget                                        | Rooms owner |
| S3 Auth link     | Anonymous user plays, links Google, keeps the same id and points                                                                 | Ads owner   |

## Environment

New variables go through the template's env validation and the README: Supabase URL, anon key, service role key, OpenAI API key. The service role and OpenAI keys stay server-only.
