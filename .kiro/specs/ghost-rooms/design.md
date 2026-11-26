# Design: ghost-rooms

Read `requirements.md` first. Requirement numbers (R1.2) and assumptions (A1) refer to it. Spec authoring: drafted in Kiro Crew with the Superpowers-derived skills (TRACKER T15).

## Approaches

| Approach                                                                                                                                                                                                      | Trades off                                                                                                                                                           |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **A. Host browser as authority, pure reducer in every browser (chosen).** The host decides turn order, the fuse and results; every client folds the host's events into the same state with one pure function. | No server to build or host (decisions A8). A new host already has the state, so takeover needs no hand-off. Cost: a modified host browser can cheat, accepted by S8. |
| B. Small game server (Node websocket or Supabase Edge Function) as authority.                                                                                                                                 | Real cheat resistance and one clock. Adds hosting and a deploy that T12 has parked; rejected by `tech-stack.md` ("no game server to host").                          |
| C. Database as the source of truth (rows per turn, clients subscribe to changes).                                                                                                                             | Survives everyone leaving. Too slow and chatty for strokes and a 15-second fuse, and room play is meant to go over Realtime, not tRPC (T3c).                         |

The owner agreed A in TRACKER T7 and T8; this design only fills in the mechanics.

## Module layout

All under `src/features/ghost-rooms/` (planned). Files in `lib/` and `schemas/` are pure TypeScript (no React, DOM or Supabase imports) so they run in the Node unit project.

| Path                                      | Responsibility                                                                                                            |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `schemas/messages.ts` (planned)           | zod schemas and inferred types for every payload below.                                                                   |
| `schemas/settings.ts` (planned)           | `RoomSettings` schema, ranges and defaults (R1.2).                                                                        |
| `lib/fuse.ts` (planned)                   | `fuseMs(settings, lap)` (R5.2).                                                                                           |
| `lib/turn-order.ts` (planned)             | `nextHolder(order, players, currentId)` and lap counting (R5.4).                                                          |
| `lib/match-state.ts` (planned)            | `applyEvent(state, event)` reducer: tombstones, points, lives, outs (R7).                                                 |
| `lib/match-end.ts` (planned)              | `evaluateEnd(state)` (R8).                                                                                                |
| `lib/election.ts` (planned)               | `electHost(presence, leftId)` (R10.3).                                                                                    |
| `lib/grace.ts` (planned)                  | `GraceTracker`: disconnect timers on an injected clock (R9).                                                              |
| `lib/themes.ts` (planned)                 | `eligibleThemes` (wraps daily-dig's `roomEligible`), `pickTheme(seed, ...)` (R14). Catalogue from `~/features/daily-dig`. |
| `lib/rarity-bonus.ts` (planned)           | `rarityBonus(share)` (A10).                                                                                               |
| `lib/throttle.ts` (planned)               | `createRateGate(minGapMs, now)` for chat and sends (R12, R13).                                                            |
| `lib/profanity.ts` (planned)              | `filterText(text)` (R12.3).                                                                                               |
| `lib/slots.ts` (planned)                  | `rankInRoom(presence, selfId)` for the full-room rule (R2.4).                                                             |
| `realtime/room-channel.ts` (planned)      | Thin typed wrapper over a Supabase channel: send, subscribe, presence. Takes an injected channel so tests use a fake.     |
| `realtime/lobby-channel.ts` (planned)     | Publishes and reads room cards.                                                                                           |
| `realtime/host-controller.ts` (planned)   | The host's turn loop on an injected clock and channel.                                                                    |
| `realtime/player-controller.ts` (planned) | Every browser: applies events, validates senders, drives sync.                                                            |
| `realtime/drawer-controller.ts` (planned) | Holder only: stroke batches, guesses, auto-answer (A7).                                                                   |
| `server/router.ts` (planned)              | `rooms` tRPC router: `create`, `lookup`, `recordMatch`.                                                                   |
| `hooks/use-ghost-room.ts` (planned)       | Client hook the screens use.                                                                                              |
| `index.ts` (planned)                      | Public exports.                                                                                                           |

Imported, not defined here: `~/features/canvas-engine` (planned, `.kiro/specs/canvas-engine/`) for the stroke payload and receiver; `recognizeDoodle` and `preloadRecognizer`, fed by canvas-engine's `strokesToImageData(strokes)`; `~/features/daily-dig` for `THEMES`, `roomEligible` and the `daily.labelRarity` read; `~/features/points` for `earnPoints` and `pointsEarnedOn`.

Recogniser: `~/features/doodle-recognition` does not exist until spike S1. Ghost-rooms ships its own fake, `recogniser.ts` (frontend task F3), behind the same `recognizeDoodle(pixels)` and `preloadRecognizer()` signatures (the daily-dig F1 pattern), and the fake is the shipped default until S1; swapping in the real module changes only that file.

The plans add files this table does not list (`realtime/channel.ts`, `realtime/clock.ts`, `realtime/room-session.ts`, `lib/standings.ts`, `lib/start-rules.ts`, `lib/card.ts`, `lib/handle.ts`, `lib/sync-strokes.ts`, `testing/*`, `server/code.ts`, `server/credit.ts`, `recogniser.ts`); each has one job named in its task, and none changes behaviour described here.

## Channel protocol

Channel `room:<CODE>` is joined private (`config: { private: true }`), as allowed by `supabase/migrations/20261126094711_ghost_room_realtime_channels.sql`. Broadcast uses `channel.send({ type: "broadcast", event, payload })`. Presence key is the user id. `lobby` carries presence only for room cards (no new RLS needed: the migration already allows both extensions on `lobby`).

| Event          | Sender            | Rate              | Notes                                             |
| -------------- | ----------------- | ----------------- | ------------------------------------------------- |
| `stroke`       | holder            | up to 20 a second | Carries canvas-engine's payload untouched.        |
| `guesses`      | holder            | up to 4 a second  | Top 3.                                            |
| `answer`       | holder to host    | once per turn     | Host decides.                                     |
| `turn_start`   | host              | per turn          | Includes the full match snapshot.                 |
| `turn_result`  | host              | per turn          | Includes new points, lives, tombstone, standings. |
| `match_end`    | host              | once              | Standings, winner, reason.                        |
| `chat`         | anyone            | 1 a second each   | Not stored.                                       |
| `sync_request` | joiner            | on join or gap    | At most one every 2 s.                            |
| `sync_reply`   | holder, else host | per request       | Strokes, state, elapsed fuse. Cap 140 KB.         |

### Payload types

```ts
import type { CanvasOp } from "~/features/canvas-engine"; // planned; canvas-engine owns the name

export type RoomCode = string; // /^[A-Z]{4}$/
export type UserId = string; // Supabase user id
export type ThemeId = string;
export type Label = string; // raw DoodleNet class label, e.g. "hot_dog"

/** Added to every broadcast payload (A15). `from` is not authenticated. */
export interface Envelope {
  v: 1;
  from: UserId;
  matchId: string | null; // null only for chat and sync in the lobby
}

export interface RoomSettings {
  category: { mode: "fixed"; themeId: ThemeId } | { mode: "rotating" };
  startFuseS: number; // 8..30, default 15
  fuseShrinkS: number; // 0..3 per full lap, default 1; floor 6 s
  lives: number; // 1..5, default 2
  regainLifeAt: number | null; // null (off) or 100..1000, default 300
  maxPoints: number | null; // null (off) or 500..5000, default null
  visibility: "public" | "private";
  maxPlayers: number; // 2..8, default 8
}

export interface ThemeRef {
  id: ThemeId;
  prompt: string; // "Down on the farm"
  classes: Label[]; // 5..12 raw labels
}

export interface Guess {
  label: Label;
  confidence: number;
} // 0..1

export interface PlayerState {
  id: UserId;
  lives: number;
  points: number;
  answers: number;
  out: boolean;
  outReason?: "lives" | "left";
}

/** The state every browser keeps. Built only from host events and sync replies. */
export interface MatchState {
  matchId: string;
  settings: RoomSettings;
  hostId: UserId;
  order: UserId[]; // turn order, fixed at start
  players: Record<UserId, PlayerState>;
  lap: number; // completed full laps
  turnNo: number;
  turnId: string;
  holderId: UserId;
  theme: ThemeRef;
  themeSeed: number; // rotating draws are a pure function of this and turnNo (A1)
  tombstones: Label[]; // accepted answers this match, across themes
  phase: "playing" | "ended";
}

export interface StrokeMsg extends Envelope {
  turnId: string;
  op: CanvasOp;
}

export interface GuessesMsg extends Envelope {
  turnId: string;
  top: Guess[];
} // max 3

export interface AnswerMsg extends Envelope {
  turnId: string;
  label: Label;
  confidence: number;
}

export interface TurnStartMsg extends Envelope {
  turnId: string;
  turnNo: number;
  lap: number;
  holderId: UserId;
  theme: ThemeRef;
  fuseMs: number; // duration, never a clock time (T7)
  reason: "start" | "next" | "takeover";
  snapshot: MatchState; // full state so a new host or late joiner is current
}

export type TurnOutcome =
  | { kind: "accepted"; label: Label; confidence: number; basePoints: 100; bonus: number }
  | { kind: "burnt" };

export interface TurnResultMsg extends Envelope {
  turnId: string;
  holderId: UserId;
  outcome: TurnOutcome;
  tombstone: Label | null;
  points: Record<UserId, number>; // new totals for changed players
  lives: Record<UserId, number>; // new lives for changed players
  out: UserId[]; // players newly out (lives 0 or left)
}

export interface Standing {
  id: UserId;
  points: number;
  answers: number;
  placement: number;
}

export interface MatchEndMsg extends Envelope {
  winnerId: UserId | null;
  // pool_exhausted: whole theme pool tombstoned (A17); winnerId is the top of standings (A18), never null
  reason: "last_standing" | "max_points" | "nobody_left" | "pool_exhausted";
  standings: Standing[];
}

export interface ChatMsg extends Envelope {
  id: string;
  handle: string;
  text: string;
} // text <= 140

export interface SyncRequestMsg extends Envelope {
  requestId: string;
}

export interface SyncReplyMsg extends Envelope {
  requestId: string;
  state: MatchState;
  turnId: string;
  fuseElapsedMs: number; // on the replier's performance.now
  strokes?: { strokes: unknown; nextSeq: number }; // the holder's full stroke list and the next op seq it will send; absent when the host (not the holder) replies
}

/** Presence meta per user (A2). */
export interface RoomPresence {
  handle: string;
  character: string;
  lives: number;
  ready: boolean;
  joinedAt: number; // epoch ms, ordering hint only, kept on rejoin
  host?: {
    settings: RoomSettings;
    phase: "lobby" | "playing" | "results";
    matchId: string | null;
    credited?: Record<UserId, number>; // set by the host once rooms.recordMatch returns, so every browser's match-end screen shows real credits (R15.10)
  };
}

/** `lobby` presence meta, key = room code. */
export interface RoomCard {
  code: RoomCode;
  hostHandle: string;
  players: number;
  maxPlayers: number;
  category: string; // theme prompt or "Rotating"
  status: "lobby" | "playing";
}
```

### Rules the types do not show

- Host-only events (`turn_start`, `turn_result`, `match_end`) are applied only when `from === state.hostId`. Holder events apply only when `from === state.holderId` and `turnId === state.turnId`.
- `turn_start` always carries the snapshot, so `turn_result` only needs the changes. A browser that missed a message is made current by the next `turn_start`.
- Rotating theme: `pickTheme(seed, turnNo, eligible, previousId, tombstones)` (tombstones so a fully tombstoned theme is skipped and `pool_exhausted` is detected, R7.10, A17) is a pure function (seeded integer hash, no `Math.random`) so any browser can check the host's choice (A1).
- Fuse: `fuseMs = max(6, startFuseS - fuseShrinkS * lap) * 1000`.
- Lap: `lap` rises by 1 when `nextHolder` wraps past the first living player in `order`.
- Turn end on the host: on `answer` the host checks turn id, holder, label in `theme.classes`, confidence at least 0.5, label not in `tombstones`, and elapsed (host `performance.now`) at most `fuseMs + 500`. First valid answer wins; a timer at `fuseMs + 500` otherwise burns the turn. The 500 ms is A8.
- Grace: `GraceTracker` stores `performance.now()` at presence leave per player; a tick asks for players past 20 000 ms. Every browser tracks this locally for display. Only the host broadcasts the result, in the next `turn_result.out` or at once through `match_end` if it ends the match.
- Takeover: on presence leave of `hostId`, every browser runs `electHost(presence)`. The browser that elects itself becomes host, reads its state copy, and sends `turn_start` with `reason: "takeover"`, same holder and theme, new `turnId`, fresh `fuseMs`. Others reset their canvas receivers at seq 0.
- End check: `evaluateEnd(state)` runs after each `turn_result` and each out. Remaining = players with `!out`. Result: remaining at most 1 gives `last_standing` (winner when 1, `nobody_left` when 0); any `points >= maxPoints` when set gives `max_points`. If both apply in the same step, `max_points` wins, since reaching points caused it. When the pool is exhausted (A17) the result is `pool_exhausted` and the winner is the first in the standings order: points desc, answers desc, earliest `joinedAt`, user id (A18). `standings` and `placement` use this same order, and `pool_exhausted` is recorded like any match with a winner.
- Recording: when the host broadcasts `match_end` with a winner it calls `rooms.recordMatch` with retry (3, backoff 1 s, 2 s, 4 s). A browser that takes over as host while its state copy has `phase` ended with a winner calls `rooms.recordMatch` once more (`retryRecord`): it cannot know whether the old host succeeded, and the server's idempotency on `matchId` makes the second call safe. `MatchState` has no `recorded` field.
- Late-joiner sync: the drawer controller sees every op in `onOp`, so it tracks `nextSeq` itself (the last forwarded op's `seq + 1`, 0 after `turn_start`) and the stroke list from the drawing controller's `snapshot()`; it answers `sync_request` with `strokes: { strokes, nextSeq }`. No canvas-engine change is needed. The receiver runs `parseSyncStrokes` (canvas-engine `validateDrawing`, `nextSeq` an integer at least 0) before `resetTo(strokes, nextSeq)` and drops a reply that fails (canvas-engine R9.8, R9.9).
- Out by grace: a non-holder whose grace expires is out on the host at once; other browsers learn it from the next `turn_result.out` or `turn_start` snapshot, so for up to one turn the `out` flags may differ between host and clients. Only the host's copy decides the next holder (R16.2), so the difference is display-only.

### Throttling

| What         | Where                                                 | Limit                                                                                                                                              |
| ------------ | ----------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Strokes      | sender: `createRateGate` over canvas-engine's batcher | at least 50 ms between sends (20 a second); the batcher already sends every 50 ms, so the gate is a safety net that queues ops and never drops one |
| Guesses      | sender                                                | at least 250 ms between sends                                                                                                                      |
| Chat         | sender and receiver                                   | 1 a second, 140 characters; receiver tolerance 800 ms (A12)                                                                                        |
| Room card    | host                                                  | at least 2 s between updates                                                                                                                       |
| Sync request | any                                                   | one per 2 s                                                                                                                                        |
| Message size | receiver                                              | drop above 8 KB, except `sync_reply` above 140 KB (128 KB drawing plus state); both checked against the self-hosted 256 KB payload limit (Q5)      |

Supabase Realtime limits (R13.4, from backend task 20, `docs/product/realtime-limits.md`): production is self-hosted, where the limits are per-tenant settings in `_realtime.tenants` (defaults: 100 events per second, 100 000 bytes per second, 200 concurrent users, 100 joins per second). A full 8-player room at the current stroke rate needs about 160 messages a second, so the deploy raises `max_events_per_second` and `max_bytes_per_second` after seeding the tenant; a re-seed resets them. With the limit raised to 10 000 per second, a 300 s local run delivered 40 999 of 40 999 messages (median 3 ms, p95 5 ms). The self-hosted payload limit defaults to 256 KB, above the 140 KB `sync_reply` cap, so `sync_reply` needs no split. Hosted plan limits are listed for reference only and are not verified.

## Server: `rooms` router

Procedures run at guest level (`protectedProcedure`-style, Supabase user, anonymous allowed). Schemas live in `server/` next to the router, following `src/features/_example/server/router.ts`.

```ts
rooms.create:      input RoomSettings -> { code: RoomCode; settings: RoomSettings }
rooms.lookup:      input { code: RoomCode } -> { code; hostId; visibility; settings; expiresAt: string }  // NOT_FOUND when absent or expired
rooms.recordMatch: input {
                     matchId: string; code: RoomCode;
                     standings: { id: UserId; points: number; answers: number; placement: number }[];
                     winnerId: UserId;
                   } -> { recorded: boolean; credited: Record<UserId, number> }
                   // recorded false and credited {} when matchId already stored; credited is what the ledger took per player after the cap
```

Handles in `standings` are filled on the server from `players.handle` (fallback `Player`); the input carries none.

- Limits come from the platform's `limits.<class>` middleware in `src/server/api/rate-limit.ts`: `create` uses `.use(limits.roomCreate)` (10 per 10 minutes, T4), `lookup` uses `limits.read`, `recordMatch` uses `limits.write`. This router never calls `createMemoryRateLimiter`. The router lives in `src/features/ghost-rooms/server/router.ts`, a stub platform creates; replace its body.
- Code generation: four random upper-case letters, up to 5 tries against unexpired rows, then an error.
- `recordMatch` caller must appear in `standings`; points are bounded by A11; one transaction writes `match_results` and the ledger credits (platform requirement 4).
- Daily cap (R15.8, R15.9): the transaction first locks every standing player's row (`select id from players where id in (...) order by id for update`), so two matches ending at once for one player serialise and cannot pass the cap; then for each player the router calls platform's `pointsEarnedOn(tx, playerId, ["room_answer", "room_win"], utcDate)`, credits `min(wanted, 3000 - earned)` (never below 0) with `earnPoints` under reason `room_answer` (answer points) and `room_win` (+250), and stores `match_results` regardless. It returns `{ recorded: true, credited }` even when part or all of the credit was dropped; the match-end screen shows `credited[selfId]`, never the match points as if they were all paid. `utcDate` is the UTC date of the server clock at the call.
- Everything else about tables is the platform spec's. This design only needs the columns listed in "Requirements on the platform spec".

## Failure handling

| Failure                                              | Behaviour                                                                                                                                                                |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Channel refused (RLS or network)                     | Hook returns an error state; screen shows retry.                                                                                                                         |
| Message fails schema                                 | Ignored, counted in a dev-only counter, never thrown.                                                                                                                    |
| Receiver gap on strokes                              | `sync_request`, max one per 2 s.                                                                                                                                         |
| Holder vanishes                                      | Fuse burns (R9.4); at 20 s grace they are out.                                                                                                                           |
| Host vanishes mid-turn                               | Election, takeover turn with a fresh fuse (R10.4).                                                                                                                       |
| Host vanishes after `match_end` before `recordMatch` | New host retries (R15.4).                                                                                                                                                |
| Two browsers think they are host                     | Each ignores host events from anyone but its own elected host; the one with the earlier `joinedAt` wins on the next presence sync, because `electHost` is deterministic. |
| Room full race                                       | Browsers ranked beyond `maxPlayers` leave (R2.4).                                                                                                                        |

## What is left to the builder

- The look of every screen and the toast wording beyond what `experience.md` gives.
- The profanity word list (Q6), the exact seed hash, the id generator for `matchId` and `turnId` (`crypto.randomUUID()` is fine).
- Whether controllers are classes or closures, as long as clock and channel are injected.
- How `useGhostRoom` exposes state to React (reducer plus context, or an external store).

## Correctness properties

Properties become property-based tests (`.kiro/steering/testing.md`). P1 is the TRACKER T10 property for this spec. The rest are added by this spec.

- **P1. No repeat answer in a match.** For any sequence of answer messages (including repeats, other themes, late arrivals and forged duplicates) applied to the reducer from any start state, the labels in `tombstones` are pairwise distinct, every accepted label was in that turn's theme, and an answer whose label is already a tombstone is never accepted. Validates: 7.2, 7.4, 7.9.
- **P2. Fuse schedule.** For any starting fuse 8 to 30, shrink 0 to 3 and lap at least 0, `fuseMs / 1000` is at most the starting fuse, at least 6 when the starting fuse is at least 6, and never rises as the lap rises. Validates: 5.2.
- **P3. Turn order.** For any turn order and set of living players with at least one living, `nextHolder` returns a living player, every living player is returned within one lap, and the lap count rises exactly when the order wraps. Validates: 5.4.
- **P4. Host election agrees.** For any presence list, any permutation of it gives the same elected host, that host is a member of the list, and it has the minimum `(joinedAt, userId)` among them. Validates: 10.3.
- **P5. End condition.** For any match state, `evaluateEnd` reports an end if and only if remaining players are at most 1, or max points is set and some player's points are at least it; the winner is the single remaining player or the max-points player, and `nobody_left` has no winner. When the pool is exhausted the reason is `pool_exhausted` and the winner is the first player by points desc, answers desc, earliest `joinedAt`, user id, never null, and permuting the players gives the same winner. Validates: 8.1, 8.2, 8.3, 8.8, 8.9.
- **P6. Grace.** For any disconnect time and rejoin time, the player is restored if `rejoin - leave < 20000` and out otherwise, and a restored player's lives and points are unchanged. Validates: 9.2, 9.3.
- **P7. State converges.** For any valid host event sequence and any split point, a client that applies all events and a client that starts from the snapshot at the split and applies the rest hold equal state. Validates: 10.2, 11.4.
- **P8. Rate gate.** For any sequence of attempts with non-decreasing times, a gate with min gap G never admits two sends less than G apart. Validates: 12.2, 13.1.
- **P9. Points.** For any accepted answer, points awarded equal 100 plus a bonus in 0 to 200, and `rarityBonus` is non-increasing in share. Validates: 7.3.
- **P10. Daily room-points cap.** For any sequence of `recordMatch` calls for one player in one UTC day, with any standings and any order, the sum of that player's credited `room_answer` and `room_win` deltas that day is at most 3000, a call's `match_results` row is still stored, and the call returns success. Validates: 15.8, 15.9.

## Tests that are not property tests

Unit tests per module (see tasks), router tests in `server/router.db.test.ts` against the db project, a controller test with a fake channel and fake clock for a full 3-player match with a host drop, and one Playwright spec for two browsers (`experience.md` line 132), postponed: the owner ruled on 2026-11-26 that no Playwright test is written while there is no frontend. Spike S2 is run with the existing smoke script plus an extension (task 18).
