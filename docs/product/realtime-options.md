# Realtime Transport Options

How Ghost Rooms moves strokes between players, how other drawing products do it, and why self-hosted Supabase Realtime stays the choice for now. Measured limits and tenant settings are in [realtime-limits.md](realtime-limits.md).

## What a room sends today

All traffic for a room goes over one private Realtime channel (`room:<code>`). Each broadcast is relayed once to every other player in the room, so one send in an 8-player room becomes 7 deliveries.

| Source                                                  | Sender   | Rate                                                        | Deliveries per second, 8 players |
| ------------------------------------------------------- | -------- | ----------------------------------------------------------- | -------------------------------- |
| `stroke` (one canvas op per message, 50 ms gate)        | drawer   | up to 20/s while the pen moves                              | up to 140                        |
| `guesses` (top 3 from the recogniser, 250 ms gate)      | drawer   | 4/s for the whole turn, also when the top 3 has not changed | 28                               |
| `chat`, `turn_start`, `turn_result`, `answer`, presence | everyone | under 1/s in total                                          | under 7                          |
| Lobby room cards (presence on the shared `lobby` topic) | hosts    | at most one update per 2 s per public room                  | one per lobby viewer per update  |

Spike S2 measured a constant 19.5 stroke batches per second with a 177-byte maximum payload. Real players pause between strokes, so typical traffic is lower.

## How other drawing products do it

Publicly described approaches (not verified against their current code):

- Drawing guessing games (skribbl.io, Gartic Phone and similar) run their own WebSocket servers, typically Node with socket.io. The browser sends batched points to the server, which relays them to the room.
- Excalidraw runs a small open-source socket.io relay for its collaboration rooms.
- Figma runs its own multiplayer servers.
- draw.io is a diagram editor; edits are shape-level changes, far fewer than drawing points.

All of them batch points over a short window (roughly 50 to 100 ms) and relay one message per batch, which is what Ghost Rooms already does. The design is the same; only the relay differs.

## Options

|                               | A. Self-hosted Supabase Realtime (current)                                                                                    | B. Own WebSocket server (Bun `WebSocket` topics or socket.io)              |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| Cost model                    | Fixed VPS cost; no per-message charge                                                                                         | Fixed VPS cost; no per-message charge                                      |
| Throughput ceiling            | Tenant settings (`max_events_per_second`, `max_bytes_per_second`, `max_concurrent_users`, `max_joins_per_second`) and VPS CPU | VPS CPU and bandwidth only                                                 |
| Auth on join                  | Built in: Supabase session plus RLS on private channels (verified in Spike S2: `scratch:NOPE` refused)                        | Must be written: verify the Supabase JWT on connect, check room membership |
| Presence (who is in the room) | Built in                                                                                                                      | Must be written                                                            |
| Reconnect and resubscribe     | Built into `supabase-js`                                                                                                      | Must be written (socket.io has reconnect; plain WebSocket does not)        |
| Extra moving parts            | Realtime container next to the other Supabase services                                                                        | One more service to deploy, monitor and scale                              |
| Code change                   | None                                                                                                                          | New server, new client transport behind `ChannelLike`                      |
| Hidden limits                 | Presence has lower limits than broadcast; the Realtime seed resets tenant limits on re-seed                                   | None beyond the server itself                                              |

Bandwidth is small either way: at about 300 bytes per delivered message on the wire, 2,500 deliveries per second is about 6 Mbit/s.

## Decision

Stay on option A. It already avoids per-message charges, since the relay runs on our own VPS, and it gives auth, presence and reconnects without new code. The client talks to Realtime only through `ChannelLike` (`src/features/ghost-rooms/realtime/channel.ts`), so option B stays a contained swap if a load test shows Realtime cannot keep up.

Revisit when a load test on the production VPS shows Realtime CPU or delivery rate failing at the expected number of concurrent rooms.

## Reductions worth doing anyway

These lower bandwidth and phone CPU on any transport. None is required to afford traffic on option A.

1. One combined message every 100 ms: all queued stroke ops plus the latest guesses. Cuts drawer sends from up to 24/s to at most 10/s for about 50 ms of added delay, and makes the pending-op cap rarely matter. Needs a message schema change (`op` to `ops[]`) and stays under the 8 KB cap.
2. Send guesses only when they change (top-3 labels or order, or a confidence move of about 5 points), and skip recognition when nothing new was drawn since the last tick.
3. Move the lobby off presence: the lobby screen lists public rooms through a tRPC query on the `rooms` table, polled every 5 to 10 s, under the existing read rate limit. This removes the presence fan-out to every lobby viewer and the presence-specific limits.

## Before launch

- Set the tenant limits after seeding (see [realtime-limits.md](realtime-limits.md)); the default of 100 events per second fails at one full room.
- Run `make smoke-realtime` against the production VPS with many rooms at once (for example 20 rooms of 8) and record CPU, delivery rate and latency in `docs/product/realtime-limits.md`.
