# Implementation Plan: ghost-rooms

**Goal:** Build Ghost Rooms: create or join a room, then play a lives-based drawing match over Supabase Realtime with a host authority, takeover, sync for late joiners, chat, and a recorded result.

**Architecture:** Pure game logic (fuse, turn order, reducer, end check, election, grace, themes, throttles) in `src/features/ghost-rooms/lib/`, tested first and property-tested. Thin controllers on an injected channel and clock wire the logic to Supabase Realtime. A `rooms` tRPC router handles create, lookup and result recording. The stroke payload is canvas-engine's and passes through unchanged.

**Tech Stack:** TypeScript, zod 4, Vitest (unit and db projects), fast-check (owner approved; added by the platform spec's task 1), `@supabase/supabase-js` (installed), tRPC 11, Drizzle (platform spec), Playwright.

**Spec:** `.kiro/specs/ghost-rooms/requirements.md` and `design.md`. The plan argues from the spec, so executors read both.

Paths marked (planned) do not exist yet; the task that creates them says "create".

## Global Constraints

- Event names are exactly `stroke`, `guesses`, `answer`, `turn_start`, `turn_result`, `match_end`, `chat`, `sync_request`, `sync_reply` (TRACKER T7).
- Channels are `lobby` and `room:<CODE>` where CODE matches `^[A-Z]{4}$`, joined with `config: { private: true }`.
- The fuse is a duration in milliseconds and is counted with `performance.now`, never `Date.now` (T7). `joinedAt` is the only device-clock value and is an ordering hint (A2).
- Fuse for lap L is `max(6, startFuseS - fuseShrinkS * L)` seconds. Settings ranges: fuse 8 to 30, shrink 0 to 3, lives 1 to 5, regain life off or 100 to 1000, max points off or 500 to 5000, max players 2 to 8, defaults 15, 1, 2, 300, off, 8, rotating, public.
- Disconnect grace is 20 000 ms (T8). Answer threshold is confidence 0.5. Room answer is 100 points plus a bonus of 0 to 200; the winner gets +250.
- Chat: 1 message per second, 140 characters, filtered at sender and receiver. Stroke sends at most 20 a second, guesses at most 4 a second.
- Room create is limited to 10 per 10 minutes per user (T4).
- Logic modules in `lib/` and `schemas/` import no React, DOM or Supabase code.
- Tests sit next to their code as `*.test.ts`; database tests are `*.db.test.ts` (`.kiro/steering/testing.md`). Run unit tests with `make test-unit`.
- A new direct dependency needs a row in `docs/dependencies.md` (`AGENTS.md`).
- No Conventional Commit trailers from AI tools; one commit per task unless the owner batches them.

## Review Focus

Input classes the spec implies but a happy-path test would miss. Each line has a test in the task named in brackets.

- Two answers for the same label arrive in the same turn, or one in a later theme: only the first counts, the second is silently ignored. [task 7, test `rejects a tombstoned label even from another theme`]
- The holder's answer arrives 400 ms after the host's fuse ended, and another at 600 ms: the first counts, the second does not. [task 15, test `accepts an answer inside the 500 ms allowance only`]
- The host disconnects while the holder is mid-stroke, then comes back 5 s later: one new host, no flapping, the old host is a normal player. [task 15, test `does not give the host role back on return`]
- The last remaining player disconnects: match ends with no winner and `recordMatch` is not called. [task 15, test `nobody left saves no result`]
- A message from a stranger or a malformed payload: ignored with no crash and no state change, including a `turn_start` forged by a non-host. [task 14, test `ignores host events from a non-host`]

## Tasks

- [ ] 1. Confirm the property-test library is available
  - Files: create `src/features/ghost-rooms/lib/pbt-smoke.test.ts` (planned)
  - Consumes: the platform spec's task 1, which adds `fast-check` as a dev dependency and logs it in `docs/dependencies.md`. This task runs after it and installs nothing.
  - Produces: `fast-check` confirmed importable from ghost-rooms tests.
  - Step 1: write the test `fast-check is available`: `import fc from "fast-check"; it("runs a property", () => fc.assert(fc.property(fc.integer(), (n) => n + 0 === n)));`
  - Step 2: run `make test-unit`; expected PASS once platform task 1 has landed (if it fails with "Cannot find package 'fast-check'", stop: platform task 1 is not merged).
  - Step 3: delete `pbt-smoke.test.ts` once task 3 has a real property test.
  - _Requirements: Q7 (decided), `.kiro/steering/testing.md`_

- [ ] 2. Message and settings schemas
  - Files: create `src/features/ghost-rooms/schemas/settings.ts` (planned), `src/features/ghost-rooms/schemas/messages.ts` (planned); test `src/features/ghost-rooms/schemas/settings.test.ts`, `src/features/ghost-rooms/schemas/messages.test.ts`
  - Consumes: zod; canvas-engine's `CanvasOp` schema from `~/features/canvas-engine` (planned). If canvas-engine has not landed, use `z.unknown()` for `op` behind a `// TODO` that task 14 removes (not a shipped state; check first).
  - Produces: `roomSettingsSchema`, `DEFAULT_SETTINGS: RoomSettings`, `roomCodeSchema`, one zod schema per message in `design.md` (`strokeMsgSchema`, `guessesMsgSchema`, `answerMsgSchema`, `turnStartMsgSchema`, `turnResultMsgSchema`, `matchEndMsgSchema`, `chatMsgSchema`, `syncRequestMsgSchema`, `syncReplyMsgSchema`, `presenceSchema`, `roomCardSchema`), and the inferred types exactly as named in `design.md`.
  - Step 1: write failing tests: `rejects fuse 7 and 31`, `rejects regainLifeAt 99 and 1001 but accepts null`, `rejects maxPlayers 1 and 9`, `rejects maxPoints 499 and 5001 but accepts null`, `DEFAULT_SETTINGS parses`, `roomCodeSchema rejects "abc1", "ABCDE", "abcd"`, `chat text over 140 chars fails`, `guesses with 4 entries fails`, `turn_start without fuseMs fails`.
  - Step 2: run `make test-unit`; expected FAIL, modules missing.
  - Step 3: implement the schemas in the two files; every message schema extends `envelopeSchema = z.object({ v: z.literal(1), from: z.string().min(1), matchId: z.string().nullable() })`.
  - Step 4: run `make test-unit`; expected PASS.
  - _Requirements: 1.2, 1.3, 12.2, 16.1_

- [ ] 3. Fuse schedule
  - Files: create `src/features/ghost-rooms/lib/fuse.ts` (planned); test `src/features/ghost-rooms/lib/fuse.test.ts`
  - Consumes: `RoomSettings` (task 2).
  - Produces: `fuseMs(settings: Pick<RoomSettings, "startFuseS" | "fuseShrinkS">, lap: number): number`.
  - Step 1: write failing tests: `lap 0 equals the starting fuse` (`fuseMs({startFuseS:15,fuseShrinkS:1},0) === 15000`), `lap 3 shrinks by 3 s` (12000), `never below 6 s` (`{startFuseS:8,fuseShrinkS:3}`, lap 5 gives 6000), `shrink 0 stays flat`.
  - Step 2: run `make test-unit`; expected FAIL.
  - Step 3: implement `fuseMs`.
  - Step 4: run `make test-unit`; expected PASS.
  - _Requirements: 5.2_

- [ ] 3.1 Property test: P2 fuse schedule
  - For any `startFuseS` in 8..30, `fuseShrinkS` in 0..3 and laps `a <= b`, `fuseMs(s,b) <= fuseMs(s,a) <= startFuseS * 1000` and `fuseMs(s,b) >= 6000`, as a property-based test in `src/features/ghost-rooms/lib/fuse.test.ts`.
  - _Validates: 5.2_

- [ ] 4. Turn order and laps
  - Files: create `src/features/ghost-rooms/lib/turn-order.ts` (planned); test `src/features/ghost-rooms/lib/turn-order.test.ts`
  - Consumes: `PlayerState` (task 2).
  - Produces: `nextHolder(order: UserId[], players: Record<UserId, PlayerState>, currentId: UserId): { holderId: UserId; wrapped: boolean } | null` (null when no living player).
  - Step 1: write failing tests: `skips players who are out`, `wraps and reports wrapped when passing the end`, `a lone living player gets the ghost back with wrapped true`, `returns null when everyone is out`, `works when currentId is out themselves` (holder just lost last life).
  - Step 2: run `make test-unit`; expected FAIL.
  - Step 3: implement `nextHolder`: scan forward from the index after `currentId`, wrapping; `wrapped` is true when the scan crossed the end of `order`.
  - Step 4: run `make test-unit`; expected PASS.
  - _Requirements: 5.4_

- [ ] 4.1 Property test: P3 turn order
  - For any order and any living subset with at least one member, repeated `nextHolder` calls return only living players, visit each living player once per lap, and `wrapped` is true exactly once per lap, as a property-based test in `src/features/ghost-rooms/lib/turn-order.test.ts`.
  - _Validates: 5.4_

- [ ] 5. Rarity bonus
  - Files: create `src/features/ghost-rooms/lib/rarity-bonus.ts` (planned); test `src/features/ghost-rooms/lib/rarity-bonus.test.ts`
  - Consumes: nothing.
  - Produces: `rarityBonus(share: number | null): number`.
  - Step 1: write failing tests: `share 0 gives 200`, `share 1 gives 0`, `share 0.25 gives 150`, `null gives 0`, `clamps share outside 0..1`.
  - Step 2: run `make test-unit`; expected FAIL.
  - Step 3: implement `Math.round(200 * (1 - clamp(share)))`, `null` returns 0 (A10, Q3).
  - Step 4: run `make test-unit`; expected PASS.
  - _Requirements: 7.3_

- [ ] 5.1 Property test: P9 bonus bounds
  - For any share in 0..1 (and values outside), `rarityBonus` is an integer in 0..200 and is non-increasing as share rises, as a property-based test in `src/features/ghost-rooms/lib/rarity-bonus.test.ts`.
  - _Validates: 7.3_

- [ ] 6. Theme eligibility and rotating pick
  - Files: create `src/features/ghost-rooms/lib/themes.ts` (planned); test `src/features/ghost-rooms/lib/themes.test.ts`
  - Consumes: `ThemeRef` (task 2). The catalogue (`THEMES`, `roomEligible`) comes from `~/features/daily-dig`; functions here take it as an argument so tests use a small fixture (Q1, decided).
  - Produces: `eligibleThemes(all: ThemeRef[], playerCount: number): ThemeRef[]`; `pickTheme(args: { seed: number; turnNo: number; eligible: ThemeRef[]; tombstones: Label[]; previousId: ThemeId | null }): ThemeRef | null`; `canStartFixed(theme: ThemeRef, playerCount: number): boolean`.
  - Step 1: write failing tests: `7-class theme is dropped at 3 players but kept at 2`, `8-class theme is kept at 8 players`, `pickTheme is deterministic for the same inputs`, `never repeats previousId when more than one theme remains`, `skips a theme whose classes are all tombstoned`, `returns null when every class in the pool is tombstoned`, `canStartFixed false for 5 classes with 3 players`.
  - Step 2: run `make test-unit`; expected FAIL.
  - Step 3: implement with a small integer hash of `seed` and `turnNo` (for example mulberry32-style) indexing the filtered list; no `Math.random`.
  - Step 4: run `make test-unit`; expected PASS.
  - _Requirements: 4.6, 7.10, 14.2, 14.3, 14.4_

- [ ] 7. Match state reducer
  - Files: create `src/features/ghost-rooms/lib/match-state.ts` (planned); test `src/features/ghost-rooms/lib/match-state.test.ts`
  - Consumes: message types (task 2), `rarityBonus` (task 5), `nextHolder` (task 4), `fuseMs` (task 3).
  - Produces: `createMatch(args: { matchId; hostId; settings; players: UserId[]; theme: ThemeRef; themeSeed: number }): MatchState`; `judgeAnswer(state: MatchState, msg: AnswerMsg, elapsedMs: number, bonus: number): { accepted: true; points: number } | { accepted: false; why: "stale" | "not_holder" | "off_theme" | "low_confidence" | "tombstone" | "late" }`; `applyEvent(state: MatchState, event: TurnStartMsg | TurnResultMsg | MatchEndMsg): MatchState` (pure, returns a new object); `applyOut(state, ids: UserId[]): MatchState`.
  - Step 1: write failing tests: `accepted answer adds 100 plus bonus and a tombstone`, `rejects a tombstoned label even from another theme` (Review Focus 1), `rejects label outside theme classes`, `rejects confidence 0.49 and accepts 0.5`, `rejects a second answer for a decided turn`, `burnt turn takes one life and a player at 0 lives is out`, `regain life each time points cross a multiple of regainLifeAt, capped at starting lives` (A9), `regain life off does nothing`, `match_end sets phase ended`, `applyEvent never mutates its input`.
  - Step 2: run `make test-unit`; expected FAIL.
  - Step 3: implement the three functions; `turn_start` replaces `state` with its snapshot after checking `matchId`; `turn_result` applies the diffs it carries (points, lives, tombstone, out). `judgeAnswer` compares `elapsedMs` with `fuseMs + 500` (A8).
  - Step 4: run `make test-unit`; expected PASS.
  - _Requirements: 7.1 to 7.9, 10.2, 16.4_

- [ ] 7.1 Property test: P1 no repeat answer in a match
  - For any sequence of answer messages (random labels from several themes, repeated labels, random holders and turn ids) judged and applied from a fresh match, the tombstones are pairwise distinct, every tombstone is in the theme of the turn that accepted it, and no answer with an already-tombstoned label is accepted, as a property-based test in `src/features/ghost-rooms/lib/match-state.test.ts`.
  - _Validates: 7.2, 7.4, 7.9_

- [ ] 7.2 Property test: P7 state converges
  - For any valid generated event sequence and any split index, folding all events from the start equals folding the remainder from the snapshot taken at the split, as a property-based test in `src/features/ghost-rooms/lib/match-state.test.ts`. Build a small event generator from `createMatch`, `judgeAnswer` and `nextHolder`.
  - _Validates: 10.2, 11.4_

- [ ] 8. Match end check
  - Files: create `src/features/ghost-rooms/lib/match-end.ts` (planned); test `src/features/ghost-rooms/lib/match-end.test.ts`
  - Consumes: `MatchState` (task 2).
  - Produces: `evaluateEnd(state: MatchState): { ended: false } | { ended: true; reason: MatchEndMsg["reason"]; winnerId: UserId | null; standings: Standing[] }`.
  - Step 1: write failing tests: `two alive does not end`, `one alive wins as last_standing`, `zero alive is nobody_left with no winner`, `max points reached wins even with 3 alive`, `max points off never ends on points`, `max_points wins when both apply`, `standings sorted by points then lives then answers`, `a disconnected player inside grace still counts as remaining` (they are not `out` yet).
  - Step 2: run `make test-unit`; expected FAIL.
  - Step 3: implement `evaluateEnd`; placement is 1 for the winner, others by points descending.
  - Step 4: run `make test-unit`; expected PASS.
  - _Requirements: 8.1 to 8.4, 9.5_

- [ ] 8.1 Property test: P5 end condition
  - For any generated state, `evaluateEnd(state).ended` is true iff `remaining <= 1` or `(maxPoints !== null && some points >= maxPoints)`; the winner is the sole survivor or the max-points player, and `nobody_left` has `winnerId === null`, as a property-based test in `src/features/ghost-rooms/lib/match-end.test.ts`.
  - _Validates: 8.1, 8.2, 8.3_

- [ ] 9. Host election and room slots
  - Files: create `src/features/ghost-rooms/lib/election.ts` (planned), `src/features/ghost-rooms/lib/slots.ts` (planned); test `src/features/ghost-rooms/lib/election.test.ts`, `src/features/ghost-rooms/lib/slots.test.ts`
  - Consumes: `RoomPresence` (task 2).
  - Produces: `electHost(presence: Record<UserId, Pick<RoomPresence, "joinedAt">>): UserId | null`; `rankInRoom(presence: Record<UserId, Pick<RoomPresence, "joinedAt">>, selfId: UserId): number` (0-based).
  - Step 1: write failing tests: `earliest joinedAt wins`, `ties broken by user id`, `empty presence gives null`, `a rejoining user keeps their old joinedAt and ranks the same`, `rankInRoom 8 means the ninth joiner and must leave when maxPlayers is 8`.
  - Step 2: run `make test-unit`; expected FAIL.
  - Step 3: implement both with one shared comparator `(joinedAt, userId)`.
  - Step 4: run `make test-unit`; expected PASS.
  - _Requirements: 2.4, 10.3_

- [ ] 9.1 Property test: P4 election agrees
  - For any presence map and any permutation of its entries, `electHost` returns the same member, and it has the minimum `(joinedAt, userId)`, as a property-based test in `src/features/ghost-rooms/lib/election.test.ts`.
  - _Validates: 10.3_

- [ ] 10. Disconnect grace
  - Files: create `src/features/ghost-rooms/lib/grace.ts` (planned); test `src/features/ghost-rooms/lib/grace.test.ts`
  - Consumes: nothing; clock is injected as `now: () => number` (a `performance.now` stand-in).
  - Produces: `createGraceTracker(now: () => number, graceMs = 20_000): { left(id: UserId): void; returned(id: UserId): boolean; expired(): UserId[]; pending(): UserId[] }`.
  - Step 1: write failing tests: `returned inside 19 999 ms restores the player`, `returned at 20 000 ms is too late`, `expired lists a player once, then not again`, `left twice does not restart the timer`.
  - Step 2: run `make test-unit`; expected FAIL.
  - Step 3: implement with a `Map<UserId, number>` of leave times.
  - Step 4: run `make test-unit`; expected PASS.
  - _Requirements: 9.1 to 9.3_

- [ ] 10.1 Property test: P6 grace
  - For any leave time and rejoin delay, `returned` is true iff the delay is under 20 000 ms, and `expired()` contains the player iff the delay reached 20 000 ms and they have not returned, as a property-based test in `src/features/ghost-rooms/lib/grace.test.ts`.
  - _Validates: 9.2, 9.3_

- [ ] 11. Throttles and profanity filter
  - Files: create `src/features/ghost-rooms/lib/throttle.ts` (planned), `src/features/ghost-rooms/lib/profanity.ts` (planned); test `src/features/ghost-rooms/lib/throttle.test.ts`, `src/features/ghost-rooms/lib/profanity.test.ts`
  - Consumes: nothing.
  - Produces: `createRateGate(minGapMs: number, now: () => number): { tryPass(key?: string): boolean }`; `filterText(text: string): string` (masks listed words with `*`, case and simple-leetspeak insensitive); `clampChat(text: string): string` (trims, 140 chars).
  - Step 1: write failing tests: `second chat inside 1000 ms is blocked`, `a different sender key is independent`, `stroke gate 50 ms passes at 50`, `filterText masks a listed word in any case`, `filterText leaves clean text`, `clampChat cuts at 140`, `filterText output is never longer than input`.
  - Step 2: run `make test-unit`; expected FAIL.
  - Step 3: implement; the word list is a small constant in `profanity.ts` (Q6), no dependency.
  - Step 4: run `make test-unit`; expected PASS.
  - _Requirements: 12.2 to 12.4, 13.1, 13.2_

- [ ] 11.1 Property test: P8 rate gate
  - For any non-decreasing attempt times and gap G, the times at which `tryPass` returned true are at least G apart, as a property-based test in `src/features/ghost-rooms/lib/throttle.test.ts`.
  - _Validates: 12.2, 13.1_

- [ ] 12. `rooms` router (create, lookup, recordMatch)
  - Files: modify `src/features/ghost-rooms/server/router.ts` (platform creates the stub: replace its body, never add a second router); test `src/features/ghost-rooms/server/router.db.test.ts`; modify `src/server/api/root.ts` to mount `rooms`.
  - Consumes: the platform spec's `rooms` and `match_results` tables, points ledger credit, guest procedure in `src/server/api/trpc.ts`, and the platform's `limits.roomCreate`, `limits.read`, `limits.write` middleware from `src/server/api/rate-limit.ts` (never `createMemoryRateLimiter` directly), `roomSettingsSchema` (task 2). If the platform schema is not merged yet, stop and report: this task cannot start.
  - Produces: `roomsRouter` with `create` (`.use(limits.roomCreate)`), `lookup` (`.use(limits.read)`), `recordMatch` (`.use(limits.write)`) and the types in `design.md` "Server: `rooms` router".
  - Step 1: write failing db tests: `create returns a 4-letter code and stores the host and settings`, `11th create in 10 minutes is rate limited`, `create rejects fuse 7`, `lookup returns NOT_FOUND for an expired room`, `an expired row's code can be reused by create`, `recordMatch writes a result and credits each player once`, `recordMatch twice with the same matchId returns recorded false and credits nothing more`, `recordMatch rejects a caller not in standings`, `recordMatch rejects points above 300 * answers + 250`, `recordMatch extends the room expiry`.
  - Step 2: run `make test`; expected FAIL, router missing.
  - Step 3: implement the router. Code generation: four random letters from `crypto.getRandomValues`, up to 5 tries against unexpired rows. One transaction for result plus ledger credits keyed `match:<matchId>:<playerId>`.
  - Step 4: run `make test`; expected PASS.
  - _Requirements: 1.1 to 1.6, 2.1, 15.1 to 15.3, 15.5, 15.7, platform requirements 1 to 5_

- [ ] 13. Room channel wrapper and fake channel
  - Files: create `src/features/ghost-rooms/realtime/room-channel.ts` (planned), `src/features/ghost-rooms/realtime/fake-channel.ts` (planned, test helper); test `src/features/ghost-rooms/realtime/room-channel.test.ts`
  - Consumes: all message schemas (task 2); a `ChannelLike` interface `{ send(msg): void; on(event, cb): void; track(meta): void; presenceState(): Record<string, unknown[]>; subscribe(cb): void; unsubscribe(): void }` defined in this file and satisfied by Supabase's `RealtimeChannel`.
  - Produces: `createRoomChannel(channel: ChannelLike, opts: { selfId: UserId }): RoomChannel` with `send<K extends EventName>(event: K, payload: Payload<K>): void` (adds `v`, `from`) and `onEvent<K>(event: K, cb: (p: Payload<K>) => void): void` (drops payloads that fail the schema); `createFakeChannelPair(): [ChannelLike, ChannelLike]` for tests; `joinRoom(client: SupabaseClient, code: RoomCode): ChannelLike` using `client.channel(\`room:${code}\`, { config: { private: true, presence: { key: userId } } })`.
  - Step 1: write failing tests: `send adds v 1 and from`, `a payload that fails its schema never reaches the callback and does not throw`, `fake pair delivers to the other side but not to self`, `joinRoom uses private true and the room:CODE topic` (assert on a stub client).
  - Step 2: run `make test-unit`; expected FAIL.
  - Step 3: implement the wrapper and the fake.
  - Step 4: run `make test-unit`; expected PASS.
  - _Requirements: 2.5, 16.1_

- [ ] 14. Player controller (every browser)
  - Files: create `src/features/ghost-rooms/realtime/player-controller.ts` (planned); test `src/features/ghost-rooms/realtime/player-controller.test.ts`
  - Consumes: `RoomChannel` and fake (task 13), `applyEvent` (task 7), `electHost` (task 9), `createGraceTracker` (task 10), `createRateGate`, `filterText` (task 11), canvas-engine's receiver (planned; fake it behind an interface `StrokeReceiver { apply(op): "ok" | "gap"; reset(snapshot: unknown): void }`).
  - Produces: `createPlayerController(deps: { channel: RoomChannel; selfId: UserId; now: () => number; receiver: StrokeReceiver; onState: (s: MatchState | null) => void; onChat: (m: { handle: string; text: string }) => void; onToast: (key: "host_changed" | "room_full") => void }): { sendChat(text: string): boolean; requestSync(): void; handlePresence(state: Record<UserId, RoomPresence>): void; state(): MatchState | null }`.
  - Step 1: write failing tests: `ignores host events from a non-host` (Review Focus 5: a forged `turn_start` changes nothing), `ignores a malformed payload`, `ignores stroke from a non-holder or an old turnId`, `a gap from the receiver sends one sync_request and not another within 2 s`, `applies a sync_reply only for its own requestId`, `sync_reply resets receiver and state and starts the fuse from the remaining time`, `chat is filtered on receipt even if the sender did not filter`, `a second chat within 1000 ms is dropped at the receiver below the 800 ms tolerance`, `sendChat returns false inside the gate`, `presence order change does not change the host while the host is present` (A4), `host leaves: the same user is elected on three controllers` (P4 in practice).
  - Step 2: run `make test-unit`; expected FAIL.
  - Step 3: implement the controller; presence handling calls `electHost` on host leave only, and records `hostId` into state.
  - Step 4: run `make test-unit`; expected PASS.
  - _Requirements: 9.1 to 9.6, 10.1 to 10.3, 11.1 to 11.6, 12.3 to 12.5, 16.1 to 16.5_

- [ ] 15. Host controller (turn loop)
  - Files: create `src/features/ghost-rooms/realtime/host-controller.ts` (planned); test `src/features/ghost-rooms/realtime/host-controller.test.ts`
  - Consumes: tasks 3 to 10, `RoomChannel`, an injected `Clock { now(): number; setTimeout(cb, ms): () => void }` (fake in tests), `recordMatch: (input) => Promise<{ recorded: boolean }>`, `getRarity: (label: Label) => Promise<number | null>` (wraps `daily.labelRarity` with a 1 s timeout, `null` on no data or failure, Q3; a stub in tests).
  - Produces: `createHostController(deps): { startMatch(args: { players: UserId[]; settings: RoomSettings; catalogue: ThemeRef[] }): Promise<void>; onAnswer(msg: AnswerMsg): void; onPresence(state): void; takeOver(state: MatchState): void; dispose(): void }`.
  - Step 1: write failing tests with a fake clock and fake channel pair, three players:
    - `startMatch broadcasts turn_start with fuseMs 15000 and a snapshot`
    - `accepts an answer inside the 500 ms allowance only` (400 ms after the fuse accepted, 600 ms rejected; Review Focus 2)
    - `a burnt fuse takes a life and passes the ghost after 3 s` (A13)
    - `fuse shrinks by 1 s after a full lap`
    - `max points reached ends the match with winner and calls recordMatch once`
    - `one remaining player ends the match and calls recordMatch with the 250 win bonus handled by the server`
    - `nobody left saves no result` (the last player's grace expires; `recordMatch` not called; Review Focus 4)
    - `the player out by grace expiry mid-turn re-checks the end`
    - `takeOver sends turn_start with reason takeover, same holder, fresh turnId and fresh fuse` (A14)
    - `does not give the host role back on return` (Review Focus 3)
    - `recordMatch failure retries 3 times with 1 s, 2 s, 4 s backoff`
    - `a second answer for a decided turn is ignored`
    - `a null rarity (no data, or a failed read) gives a bonus of 0 and the answer still counts` (no `?? 0` on the call path)
  - Step 2: run `make test-unit`; expected FAIL.
  - Step 3: implement the controller as a small state machine: `idle -> turn -> pause -> turn ... -> ended`. Use `applyEvent` for its own state so host and clients share one code path.
  - Step 4: run `make test-unit`; expected PASS.
  - _Requirements: 4.5, 5.1 to 5.7, 7.1 to 7.9, 8.1 to 8.6, 9.3, 10.4 to 10.7, 15.1, 15.4, 15.6_

- [ ] 16. Drawer controller (holder)
  - Files: create `src/features/ghost-rooms/realtime/drawer-controller.ts` (planned); test `src/features/ghost-rooms/realtime/drawer-controller.test.ts`
  - Consumes: `RoomChannel`, `createRateGate` (task 11), canvas-engine batcher (planned) behind `{ onBatch(cb: (op: CanvasOp) => void): void }`, `recognizeDoodle` (T1) injected as `recognize: () => Promise<Guess[]>`, wired in the hook as `recognizeDoodle(strokesToImageData(strokes))` with `strokesToImageData` from canvas-engine.
  - Produces: `createDrawerController(deps): { onTurn(turn: TurnStartMsg): void; tick(): Promise<void>; stop(): void }`.
  - Step 1: write failing tests: `forwards a batch as a stroke event unchanged`, `sends nothing in an idle interval`, `guesses are sent at most every 250 ms`, `answer is sent after 2 consecutive reads of the same valid unused label` (A7), `no answer for a tombstoned top-1`, `no answer below 0.5 or outside the theme`, `no answer at all for an unrecognised drawing` (the fuse burns), `stop clears timers`.
  - Step 2: run `make test-unit`; expected FAIL.
  - Step 3: implement; `tick` is driven by an interval of 250 ms owned by the hook, not by this file.
  - Step 4: run `make test-unit`; expected PASS.
  - _Requirements: 6.1 to 6.7, 13.1_

- [ ] 17. Lobby room cards
  - Files: create `src/features/ghost-rooms/realtime/lobby-channel.ts` (planned); test `src/features/ghost-rooms/realtime/lobby-channel.test.ts`
  - Consumes: `ChannelLike` (task 13), `roomCardSchema` (task 2), `createRateGate`.
  - Produces: `createLobbyPublisher(channel, code): { publish(card: RoomCard): void; clear(): void }`; `createLobbyReader(channel, onCards: (cards: RoomCard[]) => void): void`.
  - Step 1: write failing tests: `publish tracks presence with key = code`, `updates inside 2 s are coalesced to the latest`, `a private room never publishes` (the caller passes visibility; the publisher is not created), `reader ignores a card that fails the schema`, `a departed host's card disappears when presence leaves`, `empty list yields an empty array`.
  - Step 2: run `make test-unit`; expected FAIL.
  - Step 3: implement.
  - Step 4: run `make test-unit`; expected PASS.
  - _Requirements: 3.1 to 3.6_

- [ ] 18. Verify Realtime limits and run spike S2
  - Files: modify `supabase/smoke/realtime-smoke.mjs` (add `SMOKE_SECONDS=300` guidance and a payload-size and events-per-second report); create `docs/product/realtime-limits.md` (planned) with the verified numbers and sources; modify `.kiro/specs/ghost-rooms/design.md` to replace the "to verify" paragraph with a pointer to it.
  - Consumes: local `supabase start`; a hosted Supabase project only if the owner has one (T12, Parked).
  - Produces: the limits table (messages per second per client, payload size, joins per second, concurrent connections, messages per month), each with a source link or the measured run.
  - Step 1: write the check into the smoke script first: it prints `events/s sent`, `max payload bytes` and fails when median latency is 150 ms or more, so a bad run fails.
  - Step 2: run `node --env-file=.env supabase/smoke/realtime-smoke.mjs` with `SMOKE_CLIENTS=8 SMOKE_SECONDS=300`; expected: median under 150 ms and 100% delivery locally.
  - Step 3: read the Supabase Realtime limits page and record each number with its URL; record "not verified on hosted" if no hosted project exists.
  - Step 4: run `make lint` and `make policy`; expected PASS.
  - _Requirements: 13.3 to 13.5, Q5_

- [ ] 19. Hook and public exports
  - Files: create `src/features/ghost-rooms/hooks/use-ghost-room.ts` (planned), `src/features/ghost-rooms/index.ts` (planned); test `src/features/ghost-rooms/hooks/use-ghost-room.test.tsx`
  - Consumes: controllers (tasks 14 to 17), the router (task 12) through the tRPC client, `~/features/canvas-engine` and `~/features/doodle-recognition` (planned).
  - Produces: `useGhostRoom(code: RoomCode): { status: "connecting" | "lobby" | "playing" | "results" | "error"; state: MatchState | null; presence: Record<UserId, RoomPresence>; isHost: boolean; isHolder: boolean; fuseRemainingMs: number; guesses: Guess[]; chat: { handle: string; text: string }[]; actions: { setReady(b: boolean): void; updateSettings(s: Partial<RoomSettings>): void; start(): void; sendChat(t: string): boolean } }`; `useRoomList(): RoomCard[]`; `createRoom(settings)` wrapper over `rooms.create`.
  - Step 1: write failing hook tests with the fake channel: `status becomes lobby after join`, `a channel refusal gives status error`, `a second mount of the same code does not open a second channel` (R2.6), `fuseRemainingMs falls with the fake clock`, `isHost flips after takeover`.
  - Step 2: run `make test-unit`; expected FAIL.
  - Step 3: implement the hook; sign-in as guest is the platform's job and must already exist. Export only what screens need from `index.ts`.
  - Step 4: run `make test-unit`, `make lint` and `make knip`; expected PASS.
  - _Requirements: 2.1 to 2.6, 3.5, 4.1 to 4.4_

- [ ] 20. Two-browser end-to-end match
  - Files: create `e2e/ghost-rooms.spec.ts` (planned)
  - Consumes: the screens (frontend developer's work, `ui-brief.md` screens 5 to 7), local Supabase, the fake recogniser from doodle-recognition (T1).
  - Produces: one Playwright spec proving `docs/product/experience.md` line 132.
  - Step 1: write the spec: host creates a public room and a second browser joins from the list; both ready; host starts; the drawer draws and the watcher sees strokes and a guess; one answer becomes a tombstone; a burnt fuse costs a life; chat shows a filtered word masked; match ends; result row exists.
  - Step 2: run `make e2e`; expected FAIL until the screens exist.
  - Step 3: fix gaps in the hook (not the screens) until the spec passes; list screen gaps in the report.
  - Step 4: run `make e2e`; expected PASS.
  - _Requirements: 2.1, 3.5, 4.5, 6.1, 7.4, 8.4, 12.3, 15.3_

## Self-review notes

- Spec coverage: R1 task 12; R2 tasks 9, 12, 13, 19; R3 task 17; R4 tasks 6, 15, 19; R5 tasks 3, 4, 15; R6 tasks 14, 16; R7 tasks 5, 7, 15; R8 tasks 8, 15; R9 tasks 10, 14, 15; R10 tasks 9, 14, 15; R11 task 14; R12 tasks 11, 14; R13 tasks 11, 18; R14 task 6; R15 tasks 12, 15; R16 tasks 2, 13, 14.
- Properties P1 to P9 have sub-tasks 7.1, 3.1, 4.1, 9.1, 8.1, 10.1, 7.2, 11.1, 5.1.
- Not planned here: screens (frontend developer), the theme catalogue (daily-dig, Q1), the points ledger and tables (platform).
