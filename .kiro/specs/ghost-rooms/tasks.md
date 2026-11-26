# Implementation Plan: Ghost Rooms (backend)

**Goal:** Build everything in Ghost Rooms that is not a React component: the `rooms` router with the daily room-points cap, every message schema, all pure match logic, the host, player and drawer controllers over an injected channel and clock, and one `createRoomSession` that composes them for the browser.

**Architecture:** The host's browser is the single authority. Pure functions in `lib/` fold host events into one `MatchState` that every browser keeps. Controllers in `realtime/` take an injected `ChannelLike` and `Clock`, so a fake pair plays a whole match in Node. The router is the only server code. Nothing here imports React, the DOM, `window` or the Supabase browser client.

**Tech Stack:** TypeScript strict, zod 4, tRPC 11, Drizzle, Vitest (unit and db projects, Node only), `fast-check` (installed by platform task 1).

**Spec:** `.kiro/specs/ghost-rooms/requirements.md` and `design.md`. The plan argues from the spec, so executors read both.

**Split:** this file is the backend plan (WeiShen). The frontend plan is `.kiro/specs/ghost-rooms/tasks-frontend.md` (Zhong Yan): the Supabase channel adapter, the React hook over `createRoomSession`, components, stories and the `/rooms` pages. The file keeps the name `tasks.md` because Kiro's task runner reads it. The two plans together cover every requirement number (table in the evidence file, `scratch/plan-ghost-rooms.txt`).

**Where the controller test lives:** the controllers and `createRoomSession` import no React and no DOM, so their tests (`*.test.ts` with a fake channel pair and a fake clock, tasks 14 to 19) are backend. The frontend hook is a thin `useSyncExternalStore` wrapper over `createRoomSession` and has no test (no jsdom in this repo).

## Global Constraints

- Test commands. Unit project (no database): `make test-unit`. One database test file: `bun run test --project=db <file>` (needs `docker-compose up -d postgres` and `make db-migrate` first, `DATABASE_URL=postgresql://postgres:password@localhost:5432/OddSketch`). Everything with coverage: `make test`. Gates: `make lint`, `make typecheck`, `make policy`, `make anti-slop`, `make knip`.
- `*.test.ts` is the unit project and `*.db.test.ts` the db project (`vitest.config.ts`). No Playwright, no `*.test.tsx`, no jsdom. The two-browser Playwright spec is postponed (owner, 2026-11-26).
- Files under `schemas/`, `lib/`, `realtime/`, `testing/` and `server/credit.ts` import no React, DOM, `window`, `document` or `@supabase/*`. Task 21 pins this with a test.
- Channel names `lobby` and `room:<CODE>`, code `^[A-Z]{4}$`, joined with `config: { private: true }` (R2.5). Event names exactly: `stroke`, `guesses`, `answer`, `turn_start`, `turn_result`, `match_end`, `chat`, `sync_request`, `sync_reply` (T7). Every payload carries `v: 1`, `from`, `matchId` (A15).
- Numbers: answer 100 points plus bonus 0 to 200 (`round(200 * (1 - share))`, `null` share gives 0); answer valid at confidence 0.5 or more; host accepts an answer up to `fuseMs + 500` ms (A8); fuse `max(6, startFuseS - fuseShrinkS * lap) * 1000` ms; pause between turns 3000 ms (A13); grace 20000 ms; win bonus 250; daily room-points cap 3000 per UTC day; plausible standing `points <= 300 * answers + 250`; chat 140 characters, 1 a second, receiver tolerance 800 ms; strokes at least 50 ms apart, guesses at least 250 ms, room card at least 2000 ms, sync request at least 2000 ms; message cap 8 KB (8192 bytes), `sync_reply` cap 140 KB (143360 bytes); `recordMatch` retries 3 times after 1 s, 2 s, 4 s.
- Standings order everywhere (A18): points descending, answers descending, earliest `joinedAt`, user id.
- Host events apply only from the receiver's `hostId`; holder events only from the holder with the current `turnId` (design "Rules the types do not show").
- Rate limits come only from `limits.roomCreate`, `limits.read`, `limits.write` (platform task 9). This feature never calls `createMemoryRateLimiter`.
- Depends on, by name: platform `callerAs`, `limits`, `earnPoints`, `pointsEarnedOn` (both from the barrel `~/features/points`; the `feature-no-deep-imports` anti-slop rule rejects `~/features/points/server/ledger`), `releaseExpiredRoomCode`, the `rooms` and `match_results` tables, the `roomsRouter` stub and the `unbuilt` list in `src/server/api/routes.test.ts`, `fast-check` (platform tasks 1, 4, 9, 10, 11, 13, 17); canvas-engine `canvasOpSchema`, `CanvasOp`, `drawingSchema`, `validateDrawing`, `LIMITS`, `createRemoteState`, `applyOp` (canvas-engine tasks 1, 2, 9, 10, 13); daily-dig `THEMES`, `themeById`, `roomEligible`, `Theme` (built in daily-dig task 1, exported by its barrel in task 12; tasks 5, 8, 12 and 13 here wait for both).
- Server code (`server/`) imports only pure names from feature barrels (`~/features/points`, `~/features/daily-dig`, `~/features/canvas-engine`), never a hook or component that a frontend plan adds under `// UI exports`. This plan never edits `src/server/api/root.ts`. Tests use a small `Theme` fixture (Q1), never the full catalogue, except task 5's pool test.
- Commits: Conventional Commits, no AI trailers. Stage explicit paths and `git commit -m "..." -- <paths>`; never `git add -A`, `git add .` or `git commit -a`. On `index.lock` wait 10 seconds and retry. Never write `.env` files.
- Paths marked (planned) do not exist yet; the task that lists them under `create` makes them. Everything is under `src/features/ghost-rooms/` unless a full path is given.

## Review Focus

Input classes the spec implies and the owning task's tests pin, most likely first:

- A second, late or forged `answer` (turn already decided, another theme's label, a tombstoned label, a wrong holder, an old turn id) changes nothing and gives no error (tasks 7, 16).
- An answer exactly 500 ms after the fuse is accepted and one at 501 ms is not; the same answer twice scores once (task 16).
- Everyone leaves, or the last other player's grace expires: the match ends `nobody_left`, `recordMatch` is not called, and no timer keeps running (tasks 6, 16).
- The host leaves during the 3-second pause, or right after `match_end` before `recordMatch` succeeds: the new host continues or retries once from its own copy (task 19).
- Payloads that are `null`, an array, a string, have extra fields, or sit exactly at 8192 bytes and 8193 bytes (and 143360 and 143361 for `sync_reply`): bad ones are dropped without a throw, the boundary ones behave as stated (tasks 1, 15).

## Tasks

- [x] 1. Settings and message schemas, size caps, channel helpers
  - Files: create `schemas/settings.ts`, `schemas/messages.ts`, `lib/handle.ts`, `realtime/topics.ts` (all planned); test `schemas/settings.test.ts`, `schemas/messages.test.ts`, `lib/handle.test.ts`, `realtime/topics.test.ts`
  - Consumes: canvas-engine `canvasOpSchema`, `CanvasOp`; zod 4
  - Produces: `roomSettingsSchema` (`z.strictObject`, ranges of R1.2) with `type RoomSettings` and `defaultSettings(): RoomSettings` (rotating, 15, 1, 2, 300, null, public, 8); `SETTING_LIMITS` (the ranges as numbers, for the frontend form); `type RoomCode`, `UserId`, `Label`; `roomCodeSchema` (`/^[A-Z]{4}$/`); in `messages.ts`: `EVENT_NAMES`, `type EventName`, one schema and inferred type per payload exactly as design.md "Payload types" (`StrokeMsg`, `GuessesMsg` with `top` at most 3, `AnswerMsg`, `TurnStartMsg`, `TurnResultMsg`, `MatchEndMsg`, `ChatMsg` with `text` at most 140, `SyncRequestMsg`, `SyncReplyMsg` (its `strokes` is optional and, when present, exactly `{ strokes: unknown; nextSeq: number }`: the one wire shape both the drawer, task 17, and the receiver, task 14.1, use; the drawing itself is checked later by `parseSyncStrokes`), `RoomPresence` with the optional `host.credited` map (design "Payload types"), plus `MatchState`, `PlayerState`, `ThemeRef` with 5 to 12 classes, `Guess`, `Standing`, `RoomPresence`, `RoomCard`), `MAX_MESSAGE_BYTES = 8192`, `MAX_SYNC_REPLY_BYTES = 143360`, `parseMessage<E extends EventName>(event: E, raw: unknown): Payload<E> | null` (never throws; null when over the cap for that event, not an object, or failing its schema), `parsePresence(raw: unknown): RoomPresence | null`, `parseRoomCard(raw: unknown): RoomCard | null`; `clampHandle(raw: string): string` (trim, strip control characters, cut to 40, fallback `Player` when under 3 characters; platform handle rules 3 to 40); `roomTopic(code: RoomCode): string` (`room:${code}`), `LOBBY_TOPIC = "lobby"`, `roomChannelOptions(selfId: UserId): { config: { private: true; presence: { key: UserId }; broadcast: { self: false } } }`.
  - Step 1: write the failing tests:

    ```ts
    it("accepts the defaults", () => expect(roomSettingsSchema.parse(defaultSettings())).toEqual(defaultSettings()));
    it.each([{ startFuseS: 7 }, { startFuseS: 31 }, { fuseShrinkS: 4 }, { lives: 0 }, { lives: 6 }, { regainLifeAt: 99 }, { regainLifeAt: 1001 }, { maxPoints: 499 }, { maxPoints: 5001 }, { maxPlayers: 1 }, { maxPlayers: 9 }, { visibility: "hidden" }])("rejects %j", (bad) => expect(roomSettingsSchema.safeParse({ ...defaultSettings(), ...bad }).success).toBe(false));
    it("accepts the range edges", ...); // 8 and 30, 0 and 3, 1 and 5, null and 100 and 1000, null and 500 and 5000, 2 and 8
    it.each([null, [], "x", 3, {}, { v: 2 }])("parseMessage drops %j without throwing", (raw) => expect(parseMessage("chat", raw)).toBeNull());
    it("a chat of 141 characters fails and 140 passes", ...);
    it("guesses with 4 entries fails", ...);
    it("a payload of exactly 8192 bytes parses and 8193 bytes is dropped", ...); // pad ChatMsg.id; build with TextEncoder
    it("sync_reply is allowed up to 143360 bytes and dropped above", ...);
    it("sync_reply accepts strokes { strokes, nextSeq } or no strokes, and drops strokes { strokes, seq }", ...);
    it("a non-sync event of 9 KB is dropped even though sync_reply allows more", ...);
    it("clampHandle trims, strips control characters, caps at 40 and falls back under 3", ...);
    it("roomChannelOptions is private with presence key = selfId", () => expect(roomChannelOptions("u1").config).toEqual({ private: true, presence: { key: "u1" }, broadcast: { self: false } }));
    it("roomTopic matches the RLS pattern", () => expect(roomTopic("ABCD")).toMatch(/^room:[A-Z]{4}$/));
    ```

  - Step 2: run `make test-unit`; expected FAIL, modules not found
  - Step 3: implement. Size is measured as UTF-8 bytes of `JSON.stringify(raw)`. The schemas are strict about types and tolerate no extra keys on settings; message schemas ignore unknown extra keys (zod default) so a newer sender does not break an older receiver.
  - Step 4: run `make test-unit`; expected PASS
  - Step 5: commit `feat(ghost-rooms): add settings and message schemas` with the eight paths above
  - _Requirements: 1.2, 2.5, 13.3, 16.1, 16.5_

- [x] 2. Fuse schedule and countdown
  - Files: create `lib/fuse.ts` (planned); test `lib/fuse.test.ts`
  - Consumes: `RoomSettings` (task 1)
  - Produces: `fuseMs(settings: Pick<RoomSettings, "startFuseS" | "fuseShrinkS">, lap: number): number`; `createFuseTimer(now: () => number): { start(durationMs: number, elapsedMs?: number): void; remainingMs(): number; stop(): void }` (counts with the injected `now`, which the browser sets to `performance.now`; `remainingMs` is 0 when stopped or past zero, never negative; `elapsedMs` starts it part-way for a sync reply, R11.4)
  - Step 1: write the failing tests: `fuseMs({ startFuseS: 15, fuseShrinkS: 1 }, 0)` is 15000; lap 3 is 12000; lap 20 is 6000 (floor); `{ startFuseS: 8, fuseShrinkS: 3 }` lap 1 is 6000 (8 - 3 = 5 floors to 6); timer: `it("counts down on the injected clock only")` with `now` returning 1000 then 4000 gives 12000 remaining for a 15000 start, `it("start with elapsed 5000 leaves 10000")`, `it("never goes below 0")`, `it("never reads Date.now")` (`vi.spyOn(Date, "now")` not called)
  - Step 2: run `make test-unit`; expected FAIL
  - Step 3: implement
  - Step 4: run `make test-unit`; expected PASS
  - Step 5: commit `feat(ghost-rooms): add fuse schedule and countdown`
  - _Requirements: 5.2, 5.3, 11.4_

- [x] 2.1 Property test: P2 fuse schedule
  - For any `startFuseS` 8 to 30, `fuseShrinkS` 0 to 3 and `lap` 0 to 1000, `fuseMs / 1000` is at most `startFuseS` when `startFuseS >= 6`, at least 6, and `fuseMs(lap + 1) <= fuseMs(lap)`; in `lib/fuse.test.ts` with `fc.assert`; run `make test-unit`
  - _Validates: 5.2_

- [x] 3. Turn order and laps
  - Files: create `lib/turn-order.ts` (planned); test `lib/turn-order.test.ts`
  - Consumes: nothing
  - Produces: `nextHolder(order: readonly UserId[], living: ReadonlySet<UserId>, currentId: UserId): { holderId: UserId; wrapped: boolean }`. It scans forward from `currentId`'s position (wrapping), returns the first living id, and `wrapped` is true when the scan crossed the end of `order` or landed on the first living player of `order`. Precondition: `living` is non-empty and a subset of `order`; `currentId` may no longer be living.
  - Step 1: write the failing tests: `it("returns the next living player")` (order `a b c`, living all, current `a` gives `b`, not wrapped); `it("skips out players")`; `it("wraps from the last to the first living player and reports wrapped")`; `it("works when the current holder just went out")`; `it("one living player gets the ghost back and wrapped is true")`
  - Step 2: run `make test-unit`; expected FAIL
  - Step 3: implement
  - Step 4: run `make test-unit`; expected PASS
  - Step 5: commit `feat(ghost-rooms): add turn order`
  - _Requirements: 5.4_

- [x] 3.1 Property test: P3 turn order
  - For any `order` of 1 to 8 distinct ids, any non-empty `living` subset and any `currentId` in `order`, `nextHolder` returns a living id; starting from any living id and calling it `living.size` times visits every living id exactly once, with exactly one `wrapped === true` in that cycle; in `lib/turn-order.test.ts`; run `make test-unit`
  - _Validates: 5.4_

- [ ] 4. Rarity bonus
  - Files: create `lib/rarity-bonus.ts` (planned); test `lib/rarity-bonus.test.ts`
  - Consumes: nothing
  - Produces: `rarityBonus(share: number | null): number` (`null` gives 0; otherwise `round(200 * (1 - clamp(share, 0, 1)))`); `withTimeout<T>(p: Promise<T>, ms: number, clock: Clock): Promise<T | null>` is in task 14, not here; `rarityOrNull(read: () => Promise<number | null>, ms: number, clock: Clock): Promise<number | null>` lives in task 16.
  - Step 1: write the failing tests: `rarityBonus(null)` is 0, `rarityBonus(0)` 200, `rarityBonus(1)` 0, `rarityBonus(0.5)` 100, `rarityBonus(0.123)` is `round(200 * 0.877)` = 175, `rarityBonus(-1)` 200 and `rarityBonus(2)` 0 (clamped)
  - Step 2: run `make test-unit`; expected FAIL
  - Step 3: implement
  - Step 4: run `make test-unit`; expected PASS
  - Step 5: commit `feat(ghost-rooms): add rarity bonus`
  - _Requirements: 7.3_

- [ ] 4.1 Property test: P9 points
  - For any share in `[0, 1]` or null, `rarityBonus` is an integer from 0 to 200, and for `a <= b` in `[0, 1]`, `rarityBonus(a) >= rarityBonus(b)`; in `lib/rarity-bonus.test.ts`; run `make test-unit`. The "100 plus bonus" half of P9 is asserted in task 7.
  - _Validates: 7.3_

- [ ] 5. Themes for rooms
  - Files: create `lib/themes.ts` (planned); test `lib/themes.test.ts`
  - Consumes: daily-dig `Theme`, `THEMES`, `roomEligible(theme, playerCount)`; `ThemeRef` (task 1). Tests build themes with a local `fixtureTheme(id, classes)` helper, except one test that imports the real `THEMES`.
  - Produces: `toThemeRef(t: Theme): ThemeRef`; `eligibleThemes(themes: readonly Theme[], playerCount: number): Theme[]` (wraps `roomEligible`); `pickSeed(random: () => number): number` (integer from 0 to 2^31 - 1); `pickTheme(args: { seed: number; turnNo: number; eligible: readonly Theme[]; previousId: ThemeId | null; tombstones: readonly Label[] }): Theme | null`; `poolExhausted(eligible: readonly Theme[], tombstones: readonly Label[]): boolean`; `themeForTurn(args: { settings: RoomSettings; seed: number; turnNo: number; themes: readonly Theme[]; playerCount: number; previousId: ThemeId | null; tombstones: readonly Label[] }): Theme | null` (null only when the pool is exhausted).
  - Step 1: write the failing tests: `it("eligibleThemes drops themes under 8 classes at 3 players and keeps them at 2")`; `it("pickTheme is a pure function of seed and turnNo")` (same inputs, same id, 50 calls); `it("never repeats the previous theme when more than one is eligible")`; `it("skips a theme whose classes are all tombstoned")`; `it("returns null when every eligible theme is fully tombstoned")` and `poolExhausted` true; `it("a fixed theme is used until exhausted, then themeForTurn draws from the rotating pool")` (R14.3, R7.10, A17); `it("a label tombstoned under one theme counts under another")` (a class in two fixture themes; R14.5); `it("the real catalogue keeps spk-storm, spk-witch and spk-trick eligible at 8 players")` (R14.6); `it("pickTheme uses no Math.random")` (`vi.spyOn(Math, "random")` not called)
  - Step 2: run `make test-unit`; expected FAIL
  - Step 3: implement. Index = seeded integer hash of `(seed, turnNo)` (for example `mulberry32(seed ^ turnNo * 2654435761)`) modulo the candidate count; candidates are eligible themes that are not `previousId` (unless it is the only one) and not fully tombstoned. design.md lists `pickTheme(seed, turnNo, eligible, previousId)`; the added `tombstones` field is a spec gap recorded in the evidence file.
  - Step 4: run `make test-unit`; expected PASS
  - Step 5: commit `feat(ghost-rooms): add room theme selection`
  - _Requirements: 7.10, 14.1, 14.2, 14.3, 14.4, 14.5, 14.6_

- [ ] 6. Standings order and end check
  - Files: create `lib/standings.ts`, `lib/match-end.ts` (planned); test `lib/standings.test.ts`, `lib/match-end.test.ts`
  - Consumes: `MatchState`, `Standing` (task 1); `joinedAt` per player from presence, passed in as `joinedAt: Readonly<Record<UserId, number>>`
  - Produces: `rankStandings(players: readonly PlayerState[], joinedAt: Readonly<Record<UserId, number>>): Standing[]` (order of A18; `placement` is 1-based and unique, ties are broken, never shared); `evaluateEnd(state: MatchState, ctx: { joinedAt: Readonly<Record<UserId, number>>; poolExhausted: boolean }): { ended: false } | { ended: true; reason: MatchEndMsg["reason"]; winnerId: UserId | null; standings: Standing[] }`. "Remaining" is players with `!out`; a player inside the grace is not out (R9.5). `max_points` wins over `last_standing` when both apply; `nobody_left` has `winnerId: null`; `pool_exhausted` winner is `standings[0]`.
  - Step 1: write the failing tests (`standings.test.ts`): `it("sorts by points, then answers, then earliest joinedAt, then user id")` with four players tied step by step; `it("placement is 1..n with no ties")`. (`match-end.test.ts`): `it("two remaining and no max points is not ended")`; `it("one remaining is last_standing with that winner")`; `it("zero remaining is nobody_left with winnerId null")`; `it("a player at maxPoints ends the match as max_points")`; `it("max points wins when it and last standing both apply")`; `it("maxPoints null never ends on points")`; `it("poolExhausted gives pool_exhausted with the top of the standings as winner, never null")`; `it("a player who is disconnected but not out still counts as remaining")`
  - Step 2: run `make test-unit`; expected FAIL
  - Step 3: implement
  - Step 4: run `make test-unit`; expected PASS
  - Step 5: commit `feat(ghost-rooms): add standings order and end check`
  - _Requirements: 8.1, 8.2, 8.3, 8.8, 8.9, 9.5_

- [ ] 6.1 Property test: P5 end condition
  - For any state with 2 to 8 players (random `out`, points, answers), any `maxPoints` in `{null} | 500..5000` and `poolExhausted` false, `evaluateEnd(...).ended` is true if and only if remaining is at most 1 or some points are at least `maxPoints`; the winner is the single remaining player or the max-points player (the one first in standings order when several reach it), and `nobody_left` has no winner. With `poolExhausted` true the reason is `pool_exhausted` and `winnerId` equals the first of `rankStandings`, never null, and permuting the `players` array gives the same winner. In `lib/match-end.test.ts`; run `make test-unit`
  - _Validates: 8.1, 8.2, 8.3, 8.8, 8.9_

- [ ] 7. Match state: answer decision, turn result, reducer
  - Files: create `lib/match-state.ts` (planned); test `lib/match-state.test.ts`
  - Consumes: `MatchState`, `AnswerMsg`, `TurnStartMsg`, `TurnResultMsg`, `MatchEndMsg`, `Guess` (task 1); `fuseMs` (task 2); `nextHolder` (task 3); `rarityBonus` (task 4); `evaluateEnd` (task 6)
  - Produces:
    - `decideAnswer(state: MatchState, msg: AnswerMsg, elapsedMs: number, decided: boolean): "accept" | "reject"`: accept only when `!decided`, `msg.from === state.holderId`, `msg.turnId === state.turnId`, `msg.label` is in `state.theme.classes`, `msg.confidence >= 0.5`, the label is not in `state.tombstones`, and `elapsedMs <= fuseMs(state.settings, state.lap) + 500`.
    - `buildTurnResult(state: MatchState, args: { outcome: TurnOutcome; from: UserId }): TurnResultMsg`: accepted gives the holder `100 + bonus` points, the tombstone, and one extra life for every further multiple of `regainLifeAt` crossed, capped at `settings.lives` (A9); burnt takes one life from the holder; the holder is in `out` when lives reach 0; `points`, `lives` hold only changed players.
    - `applyEvent(state: MatchState | null, event: { type: "turn_start"; msg: TurnStartMsg } | { type: "turn_result"; msg: TurnResultMsg } | { type: "match_end"; msg: MatchEndMsg }): MatchState | null`: pure; `turn_start` replaces the state with `msg.snapshot`; `turn_result` merges points, lives, `out`, and adds `tombstone` only when it is in `theme.classes` and not already present; `match_end` sets `phase: "ended"`. It does not check senders (the controller does, task 15).
    - `validateTurnStart(state: MatchState, msg: TurnStartMsg): boolean` (R16.2: the holder is `nextHolder` from the receiver's copy, unless `msg.reason === "takeover"` and the holder is the current holder, or the match is new and `msg.snapshot.hostId === msg.from`).
    - `markGuesses(top: readonly Guess[], state: MatchState): { label: Label; confidence: number; mark: "ok" | "tombstone" | "off_category" }[]` (R6.5).
    - `startMatchState(args: { matchId: string; hostId: UserId; order: readonly UserId[]; settings: RoomSettings; theme: ThemeRef; themeSeed: number; turnId: string }): MatchState` (lives and points from the settings, lap 0, turn 1, holder `order[0]`, no tombstones, `phase: "playing"`).
  - Step 1: write the failing tests, using a fixture state with three players and theme classes `["cat","dog","owl","bat","hat"]`:

    ```ts
    it("accepts a valid answer", () => expect(decideAnswer(s, ans("cat", 0.5), 1000, false)).toBe("accept"));
    it.each([["off-theme label", ans("tree", 0.9), 1000, false], ["confidence 0.49", ans("cat", 0.49), 1000, false], ["not the holder", { ...ans("cat", 0.9), from: "p3" }, 1000, false], ["old turn id", { ...ans("cat", 0.9), turnId: "old" }, 1000, false], ["already decided", ans("cat", 0.9), 1000, true]])("rejects %s", ...);
    it("rejects a tombstoned label", ...);
    it("accepts at fuseMs + 500 and rejects at fuseMs + 501", ...);
    it("an accepted turn adds 100 plus the bonus and one tombstone", ...);
    it("a burnt turn takes one life and puts the holder in out at 0 lives", ...);
    it("points crossing 300 give one life, capped at settings.lives", ...); // 280 + 100 with regainLifeAt 300; and at max lives no gain
    it("regainLifeAt null never gives a life", ...);
    it("applyEvent ignores a tombstone that is already present or not in the theme", ...);
    it("turn_start replaces the state with the snapshot", ...);
    it("validateTurnStart rejects a holder that is not the next living player and accepts a takeover for the same holder", ...);
    it("markGuesses marks tombstoned and off-category labels", ...);
    ```

  - Step 2: run `make test-unit`; expected FAIL
  - Step 3: implement. Keep the host and the clients on this one code path: the host builds a `TurnResultMsg` with `buildTurnResult` and applies it to its own state with `applyEvent` like everyone else.
  - Step 4: run `make test-unit`; expected PASS
  - Step 5: commit `feat(ghost-rooms): add match state reducer`
  - _Requirements: 6.5, 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 7.7, 7.8, 7.9, 10.2, 16.2_

- [ ] 7.1 Property test: P1 no repeat answer in a match
  - For any start state and any sequence of up to 60 `AnswerMsg` (labels from 3 themes including repeats, off-theme labels, confidence 0 to 1, wrong holders, old turn ids, elapsed 0 to 20000 ms), processed by a loop that calls `decideAnswer`, then `buildTurnResult` and `applyEvent` on accept and a burnt result on timeout: `tombstones` has no duplicates, every tombstone was in the theme of the turn it was accepted in, and an answer whose label is already in `tombstones` is never accepted. In `lib/match-state.test.ts`; run `make test-unit`
  - _Validates: 7.2, 7.4, 7.9_

- [ ] 7.2 Property test: P7 state converges
  - For any valid host event sequence (built by the same loop, 2 to 8 players, up to 30 turns) and any split index: a client that applies all events from the first `turn_start` and a client that starts from the `snapshot` of the first `turn_start` after the split and applies the rest hold equal `MatchState`; in `lib/match-state.test.ts`; run `make test-unit`. The generator is `hostEventsArb` in `testing/arbitraries.ts` (planned), reused by task 19.
  - _Validates: 10.2, 11.4_

- [ ] 8. Election, slots, start rules, room card
  - Files: create `lib/election.ts`, `lib/slots.ts`, `lib/start-rules.ts`, `lib/card.ts` (planned); test the same names with `.test.ts`
  - Consumes: `RoomPresence`, `RoomCard`, `RoomSettings` (task 1); daily-dig `roomEligible`
  - Produces: `electHost(presence: Readonly<Record<UserId, Pick<RoomPresence, "joinedAt">>>): UserId | null` (minimum `(joinedAt, userId)`; null for an empty list; independent of key order); `rankInRoom(presence: Readonly<Record<UserId, Pick<RoomPresence, "joinedAt">>>, selfId: UserId): number` (0-based, same order); `shouldLeaveFullRoom(presence, selfId, maxPlayers: number): boolean` (rank at or above `maxPlayers`); `type StartBlocker = "need_two" | "not_ready" | "theme_too_small"`; `startBlocker(args: { presence: Readonly<Record<UserId, RoomPresence>>; hostId: UserId; settings: RoomSettings; themes: readonly Theme[] }): StartBlocker | null` (A6, A1: fewer than 2 players, a non-host not ready, or a fixed theme with under 8 classes while 3 or more players are present; spectators of a match in progress are not in the lobby check); `buildRoomCard(args: { code: RoomCode; hostPresence: RoomPresence; playerCount: number; settings: RoomSettings; themes: readonly Theme[] }): RoomCard` (`category` is the fixed theme's prompt or `"Rotating"`; `status` from `hostPresence.host.phase`, `playing` unless `lobby`).
  - Step 1: write the failing tests: `it("elects the earliest joinedAt, ties by user id")`; `it("does not depend on key order")`; `it("returns null for an empty list")`; `it("rank 0 is the earliest joiner")`; `it("the 9th joiner in an 8-player room must leave and the first 8 stay")`; `startBlocker`: `it("one player is need_two")`, `it("a non-ready non-host is not_ready")`, `it("host not ready is fine")` (A6 says every non-host), `it("fixed theme with 7 classes at 3 players is theme_too_small and at 2 players is allowed")`, `it("null when ready")`; `buildRoomCard`: `it("rotating shows 'Rotating'")`, `it("fixed shows the prompt")`, `it("playing phase shows status playing")`
  - Step 2: run `make test-unit`; expected FAIL
  - Step 3: implement
  - Step 4: run `make test-unit`; expected PASS
  - Step 5: commit `feat(ghost-rooms): add host election, room slots, start rules and room card`
  - _Requirements: 2.4, 3.1, 4.4, 4.6, 10.3, 10.5_

- [ ] 8.1 Property test: P4 election agrees
  - For any presence record of 1 to 8 users with any `joinedAt` (ties allowed) and any permutation of its keys, `electHost` returns the same id, a key of the record, with the minimum `(joinedAt, id)`; in `lib/election.test.ts`; run `make test-unit`
  - _Validates: 10.3_

- [ ] 9. Disconnect grace
  - Files: create `lib/grace.ts` (planned); test `lib/grace.test.ts`
  - Consumes: nothing
  - Produces: `GRACE_MS = 20000`; `createGraceTracker(now: () => number): { left(id: UserId): void; returned(id: UserId): boolean; expired(): UserId[]; pending(): UserId[] }`. `left` records `now()` once (a second `left` keeps the first time); `returned` clears the entry and returns true when it was inside the grace (`now() - leftAt < 20000`); `expired()` returns, and removes, ids at or past 20000 ms.
  - Step 1: write the failing tests with a manual clock: `it("19999 ms later the player is restored")`, `it("20000 ms later the player is expired")`, `it("returning clears the timer")`, `it("a second leave does not restart the timer")`, `it("expired() returns each id once")`, `it("a returned player after expiry is not restored")` (`returned` false)
  - Step 2: run `make test-unit`; expected FAIL
  - Step 3: implement
  - Step 4: run `make test-unit`; expected PASS
  - Step 5: commit `feat(ghost-rooms): add disconnect grace tracker`
  - _Requirements: 9.1, 9.2, 9.3_

- [ ] 9.1 Property test: P6 grace
  - For any leave time and rejoin time with `rejoin >= leave`, `returned` is true if and only if `rejoin - leave < 20000`, and for any player state, a restored player's `lives` and `points` objects are untouched by the tracker (it holds ids and times only); in `lib/grace.test.ts`; run `make test-unit`
  - _Validates: 9.2, 9.3_

- [ ] 10. Rate gate, receive gate, profanity filter
  - Files: create `lib/throttle.ts`, `lib/profanity.ts` (planned); test `lib/throttle.test.ts`, `lib/profanity.test.ts`
  - Consumes: nothing
  - Produces: `createRateGate(minGapMs: number, now: () => number): { tryPass(): boolean; msUntilReady(): number }` (first call passes; a pass records `now()`); `createReceiveGate(minGapMs: number, now: () => number): { accept(senderId: UserId): boolean }` (per sender; with `minGapMs = 800` for chat, R12.4, A12); `GATES = { stroke: 50, guesses: 250, chat: 1000, chatReceive: 800, roomCard: 2000, syncRequest: 2000 }`; `filterText(text: string): string` (masks each word of a small in-repo list with `*` of the same length, case-insensitive, matching whole words and common leetspeak digits; no dependency, Q6); `prepareChat(text: string): string | null` (trim, null when empty, cut at 140 characters).
  - Step 1: write the failing tests: `it("passes the first call and blocks inside the gap")`; `it("passes again at exactly the gap")`; `it("msUntilReady reports the remainder")`; receive gate `it("drops a second chat from the same sender 700 ms later and accepts at 800 ms")`; `it("tracks senders separately")`; `it("filterText masks a listed word in any case")`; `it("filterText leaves a clean sentence unchanged")`; `it("masks inside a sentence but not inside a longer innocent word")` (the Scunthorpe case); `it("prepareChat cuts 141 characters to 140 and returns null for whitespace")`; `it("GATES holds the spec values")`
  - Step 2: run `make test-unit`; expected FAIL
  - Step 3: implement. The word list is the builder's choice (Q6); keep it under 50 entries and one `const` array at the top of the file.
  - Step 4: run `make test-unit`; expected PASS
  - Step 5: commit `feat(ghost-rooms): add rate gates and profanity filter`
  - _Requirements: 12.2, 12.3, 12.4, 13.1, 13.2_

- [ ] 10.1 Property test: P8 rate gate
  - For any gap G from 1 to 5000 and any non-decreasing sequence of attempt times, the times at which `tryPass` returned true are pairwise at least G apart; in `lib/throttle.test.ts`; run `make test-unit`
  - _Validates: 12.2, 13.1_

- [ ] 11. Credit plan and plausibility check
  - Files: create `server/credit.ts` (planned); test `server/credit.test.ts`
  - Consumes: daily-dig `THEMES` shape (`classes`) for the class count
  - Produces: `DAILY_ROOM_CAP = 3000`, `WIN_BONUS = 250`; `planCredit(args: { points: number; isWinner: boolean; earnedToday: number }): { answer: number; win: number }` (`remaining = max(0, 3000 - earnedToday)`; `answer = min(points, remaining)`; `win = isWinner ? min(250, remaining - answer) : 0`); `catalogueClassCount(themes: readonly { classes: readonly string[] }[]): number` (distinct labels); `isPlausibleStanding(s: { points: number; answers: number }, maxAnswers: number): boolean` (`points <= 300 * answers + 250` and `answers <= maxAnswers`, both non-negative integers).
  - Step 1: write the failing tests: `planCredit({ points: 400, isWinner: true, earnedToday: 0 })` gives `{ answer: 400, win: 250 }`; earned 2800 gives `{ answer: 200, win: 0 }`; earned 3000 gives `{ answer: 0, win: 0 }`; earned 2900 with points 50 and winner gives `{ answer: 50, win: 50 }`; earned 3500 (over already) gives zeros, never negative; `isPlausibleStanding({ points: 850, answers: 2 }, 300)` is true (300 * 2 + 250) and 851 false; answers 301 with `maxAnswers` 300 false; negative and 1.5 values false; `catalogueClassCount` counts a label shared by two themes once
  - Step 2: run `make test-unit`; expected FAIL
  - Step 3: implement
  - Step 4: run `make test-unit`; expected PASS
  - Step 5: commit `feat(ghost-rooms): add daily credit plan and plausibility check`
  - _Requirements: 15.5, 15.8, 15.9_

- [ ] 12. `rooms` router: create and lookup
  - Files: modify `server/router.ts` (platform's stub exporting `roomsRouter`; replace its body, keep the name, never add a second router), `src/server/api/routes.test.ts` (remove `rooms.create` and `rooms.lookup` from its `unbuilt` list, platform task 13); create `server/code.ts` (planned); test `server/code.test.ts`, `server/router.db.test.ts` (planned). Never edit `src/server/api/root.ts`: platform task 13 registers `rooms: roomsRouter`.
  - Consumes: `roomSettingsSchema`, `roomCodeSchema` (task 1); `protectedProcedure` (platform task 8); `limits.roomCreate`, `limits.read` (platform task 9; a refusal carries `data.retryAfterSeconds`); `releaseExpiredRoomCode(tx, code, now)` (platform task 17); tables `rooms`; daily-dig `themeById` from `~/features/daily-dig` (daily-dig tasks 1 and 12); `callerAs(session, router)` (platform task 1)
  - Produces: `roomsRouter` with `create: protectedProcedure.use(limits.roomCreate).input(roomSettingsSchema).mutation` returning `{ code: RoomCode; settings: RoomSettings }` and `lookup: protectedProcedure.use(limits.read).input(z.object({ code: roomCodeSchema })).query` returning `{ code: RoomCode; hostId: string; visibility: "public" | "private"; settings: RoomSettings; expiresAt: string }`; `pickFreeCode(isFree: (code: RoomCode) => Promise<boolean>, random: () => number, tries?: number): Promise<RoomCode | null>` in `code.ts` (four letters A-Z from `random`, default 5 tries, null when all taken). `recordMatch` is added in task 13 in the same file.
  - Step 1: write the failing tests. `code.test.ts`: `it("returns a 4-letter upper-case code")`, `it("retries up to 5 times then returns null")`, `it("returns the first free code")`. `router.db.test.ts` with `callerAs`:

    ```ts
    it("create returns a code and the stored settings, host is the caller, expiry is 24 h", ...);
    it("create rejects fuse 7 and a fixed theme id that does not exist and writes no row", ...);
    it("11th create in 10 minutes is TOO_MANY_REQUESTS whose cause carries retryAfterSeconds, and the 10th passes", ...); // R1.5; a caller skips the error formatter, so read error.cause (platform task 9 tests the formatter)
    it("create reuses the code of an expired row", ...); // row 24 h + 1 min old with that code; the injected random yields that code
    it("create does not delete a row 23 h 59 min old and picks another code", ...);
    it("create fails with INTERNAL_SERVER_ERROR after 5 collisions", ...);
    it("lookup returns the room with expiresAt = last_activity_at + 24 h", ...);
    it("lookup is NOT_FOUND for an absent code and for an expired row", ...);
    it("a guest can create and look up", ...);
    ```

    The collision tests need a random source: export `createRoomsRouter(deps?: { random?: () => number })` from `router.ts`, with `roomsRouter = createRoomsRouter()`; the db tests build callers with `callerAs(session, createRoomsRouter({ random }))` (platform task 1 takes an optional router), so the context is never rebuilt by hand.
  - Step 2: run `make test-unit` and `bun run test --project=db src/features/ghost-rooms/server/router.db.test.ts`; expected FAIL
  - Step 3: implement. `create` runs in one `db.transaction`: for each candidate code call `releaseExpiredRoomCode(tx, code, now)`, then `insert ... on conflict (code) do nothing returning`; a conflict means taken. Settings are stored as the parsed object. Fixed theme: reject with `BAD_REQUEST` when `themeById(id)` is undefined. `lookup` treats `last_activity_at < now - 24 h` as expired.
  - Step 4: run both commands again (`make test-unit` includes `routes.test.ts`); expected PASS. Run `make typecheck` and `make knip`.
  - Step 5: commit `feat(ghost-rooms): add rooms.create and rooms.lookup` with the paths above
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 2.1_

- [ ] 13. `rooms.recordMatch` with the daily cap
  - Files: modify `server/router.ts`, `src/server/api/routes.test.ts` (remove `rooms.recordMatch` from `unbuilt`); test `server/router.db.test.ts`
  - Consumes: `roomsRouter` (task 12); `planCredit`, `isPlausibleStanding`, `catalogueClassCount` (task 11); `limits.write`; `earnPoints`, `pointsEarnedOn` from `~/features/points` (platform tasks 10, 11); tables `match_results`, `rooms`, `players`; daily-dig `THEMES` from `~/features/daily-dig`
  - Produces: `rooms.recordMatch: protectedProcedure.use(limits.write).input(recordMatchInput).mutation` returning `{ recorded: boolean; credited: Record<UserId, number> }` (`credited` holds what the ledger took per standing player, 0 when the cap left nothing; `{}` on a repeat; R15.10), where `recordMatchInput = z.object({ matchId: z.string().min(1), code: roomCodeSchema, standings: z.array(z.object({ id: z.string(), points: z.number().int().min(0), answers: z.number().int().min(0), placement: z.number().int().min(1) })).min(2).max(8), winnerId: z.string() })`. Errors: `FORBIDDEN` when the caller is not in `standings`; `BAD_REQUEST` when `winnerId` is not in `standings` or a standing fails `isPlausibleStanding`; nothing is written in either case.
  - Step 1: write the failing db tests (each uses fresh `crypto.randomUUID()` player ids; the ledger is append-only):

    ```ts
    it("writes a match_results row and credits each player's points under room_answer and the winner 250 under room_win", ...);
    it("a repeat with the same matchId returns recorded false, credited {}, and credits nothing more", ...);
    it("credited holds each player's credit after the cap", ...); // earned 2800, wanted 400 -> credited[id] 200
    it("two matches for one player recorded at once never pass 3000", ...); // earned 2700; Promise.all of two recordMatch calls (separate transactions) each wanting 400; final day total 3000, credited sums to 300 (R15.8)
    it("rejects a caller who is not in standings with FORBIDDEN and writes nothing", ...);
    it("rejects the whole call when one standing is above 300 * answers + 250", ...);
    it("rejects a winnerId that is not in standings", ...);
    it("stores standings with each player's handle from players, 'Player' when no row", ...);
    it("a guest in standings can record", ...);
    it("a standing with 0 points credits nothing and does not throw", ...);
    it("credits only up to 3000 for the UTC day: earned 2800 then 400 wanted gives 200, row stored, recorded true", ...);
    it("a match at 23:59 UTC and one at 00:01 UTC the next day use separate caps", ...); // vi.setSystemTime
    it("a player already at the cap gets no credit, the result row is stored, recorded true", ...);
    it("a successful call sets rooms.last_activity_at to now; a repeat does not", ...);
    it("a call for a code with no room row still records", ...);
    ```

  - Step 2: run `bun run test --project=db src/features/ghost-rooms/server/router.db.test.ts`; expected FAIL
  - Step 3: implement in one transaction. First lock the standing players' rows: `select id from players where id in (...) order by id for update` (id order, so two transactions never deadlock; a standing id with no `players` row has nothing to lock and is credited as usual, since `protectedProcedure` creates the caller's row and the others were created when they played). Then `insert into match_results ... on conflict (match_id) do nothing returning`; no row means `{ recorded: false, credited: {} }` with no credits. For each standing call `pointsEarnedOn(tx, id, ["room_answer", "room_win"], utcDate)` (`utcDate = new Date().toISOString().slice(0, 10)`), `planCredit`, then `earnPoints(tx, { playerId, amount, reason, refKey: "match:" + matchId + ":" + id })` only for amounts above 0 (reason `room_answer` for `answer`, `room_win` for `win`). Collect each player's credited total into `credited`. Then update the room's `last_activity_at`. Handles come from one `select` on `players` for the standing ids (the lock query can return them).
  - Step 4: run the db test file; expected PASS. Run `make typecheck`.
  - Step 5: commit `feat(ghost-rooms): add rooms.recordMatch with daily room-points cap`
  - Step 4b: run `make test-unit` (`routes.test.ts` with `rooms.recordMatch` no longer in `unbuilt`); expected PASS
  - _Requirements: 15.1, 15.2, 15.3, 15.5, 15.7, 15.8, 15.9, 15.10, 15.11, platform requirements 1 to 4 and 6_

- [ ] 13.1 Property test: P10 daily room-points cap
  - For any sequence of 1 to 6 `recordMatch` calls for one player (fresh uuid per run) inside one UTC day, with standings for 2 to 4 players, points from 0 to 3000 within the plausible bound, answers from 0 to 30, and the player winning or not in each, the sum of that player's `room_answer` and `room_win` ledger deltas that day is at most 3000, every call's `match_results` row exists, and every call returns without throwing; `fc.asyncProperty` with `numRuns: 20` in `server/router.db.test.ts`; run `bun run test --project=db src/features/ghost-rooms/server/router.db.test.ts`. A pure half (`planCredit` never exceeds the cap for any earned and wanted) goes in `server/credit.test.ts` with the default run count.
  - _Validates: 15.8, 15.9_

- [ ] 14. Channel interface, fake channel, clock, room channel wrapper
  - Files: create `realtime/channel.ts`, `realtime/clock.ts`, `realtime/room-channel.ts`, `testing/fake-channel.ts`, `testing/fake-clock.ts` (planned); test `realtime/room-channel.test.ts`, `testing/fake-channel.test.ts`
  - Consumes: `parseMessage`, `EventName`, `Payload`, `RoomPresence`, `parsePresence` (task 1)
  - Produces: in `channel.ts`: `type ChannelStatus = "SUBSCRIBED" | "CHANNEL_ERROR" | "TIMED_OUT" | "CLOSED"` and `interface ChannelLike { send(event: string, payload: unknown): void; onBroadcast(event: string, cb: (payload: unknown) => void): void; onPresence(cb: (state: Record<string, unknown[]>) => void): void; track(meta: unknown): void; subscribe(cb: (status: ChannelStatus) => void): void; unsubscribe(): void }` (the frontend adapter implements it on Supabase's `RealtimeChannel`; `onPresence` receives the full presence state on every sync). In `clock.ts`: `interface Clock { now(): number; setTimeout(cb: () => void, ms: number): () => void }` and `realClock: Clock` over `performance.now` and `setTimeout`. In `room-channel.ts`: `interface RoomChannel { send<E extends EventName>(event: E, payload: Omit<Payload<E>, "v" | "from">): void; on<E extends EventName>(event: E, cb: (p: Payload<E>) => void): void; onPresence(cb: (state: Record<UserId, RoomPresence>) => void): void; track(meta: RoomPresence): void; subscribe(cb: (s: ChannelStatus) => void): void; leave(): void }` and `createRoomChannel(channel: ChannelLike, opts: { selfId: UserId }): RoomChannel` (adds `v: 1` and `from`; callbacks only get payloads that pass `parseMessage`; presence entries failing `parsePresence` are left out, and with several metas for one key the last wins; no callback throws into the channel). In `testing/`: `createFakeChannelPair(): ChannelLike[]` and `createFakeRoom(n: number): ChannelLike[]` (a broadcast reaches every other channel, not the sender; presence state is the union of every `track`ed meta keyed by the id given at creation; `drop(i)` removes channel `i` from presence and fires every presence callback; `rejoin(i)` re-adds it; delivery is synchronous), `createFakeClock(): Clock & { advance(ms: number): void }` (timers fire in order during `advance`).
  - Step 1: write the failing tests: `it("send adds v 1 and from")`; `it("a payload that fails its schema never reaches the callback and nothing throws")`; `it("a 9 KB chat is dropped and a sync_reply of 100 KB gets through")`; `it("presence entries that fail the schema are left out")`; fake room: `it("a broadcast reaches the others and not the sender")`, `it("drop fires presence callbacks with the dropped id missing")`, `it("rejoin restores presence")`; fake clock: `it("fires timers in order and not before their time")`, `it("a cancelled timer never fires")`
  - Step 2: run `make test-unit`; expected FAIL
  - Step 3: implement
  - Step 4: run `make test-unit`; expected PASS
  - Step 5: commit `feat(ghost-rooms): add channel interface, fake channel and clock`
  - _Requirements: 13.3, 16.1_

- [ ] 14.1 Validate sync strokes before they reach the receiver
  - Files: create `lib/sync-strokes.ts` (planned); test `lib/sync-strokes.test.ts`
  - Consumes: canvas-engine `validateDrawing(input: unknown)` and `Drawing` (canvas-engine tasks 2, 13); canvas-engine R9.8 and R9.9: `createRemoteState` and `resetTo` do not validate, the caller must
  - Produces: `parseSyncStrokes(raw: unknown): { strokes: Drawing; nextSeq: number } | null`. `raw` is `SyncReplyMsg.strokes` and must be an object `{ strokes: unknown; nextSeq: unknown }`, the one wire shape fixed in task 1 and design "Payload types" (its two fields are the two arguments of canvas-engine's `resetTo(strokes, nextSeq)`); returns null unless `validateDrawing(strokes).success` and `nextSeq` is an integer at least 0. A host reply carries no strokes: `undefined` gives `{ strokes: [], nextSeq: 0 }`, which is a valid empty reset, while `null` and every other non-object give null. Never throws.
  - Step 1: write the failing tests: `it("accepts a valid drawing with nextSeq 0 and nextSeq 17")`; `it.each([-1, 1.5, "3", null, undefined, NaN, Infinity])("drops nextSeq %j")`; `it("drops the old field name: { strokes: [], seq: 0 } is null")`; `it("drops a stroke with a point outside the canvas, a colour index of 16 and a drawing over LIMITS.maxBytes")`; `it.each([null, 3, "x", [], { strokes: "x", nextSeq: 0 }])("drops %j without throwing")`; `it("undefined (a host reply) is an empty drawing at seq 0")`
  - Step 2: run `make test-unit`; expected FAIL
  - Step 3: implement over `validateDrawing`; do not re-implement its rules
  - Step 4: run `make test-unit`; expected PASS
  - Step 5: commit `feat(ghost-rooms): validate sync strokes before the receiver reset`
  - _Requirements: 11.4, 16.1_

- [ ] 15. Player controller (every browser)
  - Files: create `realtime/player-controller.ts` (planned); test `realtime/player-controller.test.ts`
  - Consumes: `RoomChannel`, `Clock`, fakes (task 14); `applyEvent`, `validateTurnStart`, `markGuesses` (task 7); `electHost`, `shouldLeaveFullRoom` (task 8); `createGraceTracker` (task 9); `createRateGate`, `createReceiveGate`, `filterText`, `prepareChat`, `GATES` (task 10); `createFuseTimer` (task 2); `parseSyncStrokes` (task 14.1, called before every `receiver.reset`), canvas-engine `applyOp` behind the `StrokeReceiver` interface below
  - Produces: `interface StrokeReceiver { apply(op: unknown): "applied" | "gap" | "stale" | "rejected"; reset(strokes: unknown, nextSeq: number): void }` (the frontend builds it from `useRemoteCanvas`; tests use a fake); `interface PlayerControllerDeps { channel: RoomChannel; selfId: UserId; clock: Clock; receiver: StrokeReceiver; fuse: ReturnType<typeof createFuseTimer>; emit: (e: PlayerEvent) => void }`; `type PlayerEvent = { type: "state"; state: MatchState | null } | { type: "presence"; presence: Record<UserId, RoomPresence>; hostId: UserId | null } | { type: "chat"; id: string; handle: string; text: string } | { type: "guesses"; top: ReturnType<typeof markGuesses> } | { type: "turn_result"; msg: TurnResultMsg } | { type: "match_end"; msg: MatchEndMsg } | { type: "toast"; key: "host_changed" } | { type: "room_full" } | { type: "became_host" } | { type: "player_out"; id: UserId } | { type: "sync_applied" } | { type: "dropped"; count: number }`; `createPlayerController(deps): { state(): MatchState | null; hostId(): UserId | null; sendChat(text: string, handle: string): boolean; requestSync(): void; setPresenceMeta(meta: RoomPresence): void; resolveHostFromPresence(): void; dispose(): void }`. Behaviour: validates sender and ids per design "Rules the types do not show"; on `turn_start` applies it and resets the receiver at seq 0 and restarts the fuse with `fuseMs`; sends `sync_request` on a receiver gap, at most one per 2000 ms, and on first join mid-turn; applies a `sync_reply` only when its `requestId` is its own pending one; chat goes through `createReceiveGate(800)` and `filterText` on receipt; presence leave of the host computes `electHost` of the remaining presence, emits `toast host_changed`, and emits `became_host` when it is self; presence leave of anyone else starts grace and the expiry emits `player_out`; presence return inside grace restores; a returning or new joiner during a match is a spectator and a returning former host does not get the role back (A4); self ranked at or above `maxPlayers` emits `room_full`. Counts dropped payloads and emits `dropped`.
  - Step 1: write the failing tests with `createFakeRoom(3)` and `createFakeClock`:

    ```ts
    it("ignores turn_start, turn_result and match_end from a non-host", ...); // forged turn_start changes nothing
    it("ignores a message with another matchId, except turn_start for a new match from the current host", ...);
    it("ignores stroke, guesses and answer from a non-holder or an old turnId", ...);
    it("ignores a malformed payload and counts it", ...);
    it("a turn_start whose holder is not the next living player is ignored unless reason is takeover", ...);
    it("turn_start resets the receiver at seq 0 and restarts the fuse", ...);
    it("a receiver gap sends one sync_request and not another within 2000 ms, then one after 2000 ms", ...);
    it("applies a sync_reply only for its own requestId and resets receiver, state and fuse from the remaining time", ...);
    it("a sync_reply whose strokes fail parseSyncStrokes is dropped: receiver, state and fuse stay as they were", ...);
    it("chat is filtered on receipt even when the sender sent a bad word", ...);
    it("a second chat from one sender 700 ms later is dropped", ...);
    it("host presence leave elects the earliest joinedAt, emits host_changed, and became_host only on that browser", ...);
    it("a returning former host does not get the host role back", ...);
    it("a player who leaves and returns at 19 s keeps lives and points; at 21 s is out and returns as a spectator", ...);
    it("a joiner during a match is a spectator and still receives chat", ...);
    it("the 9th person in an 8-player room emits room_full", ...);
    ```

  - Step 2: run `make test-unit`; expected FAIL
  - Step 3: implement as a closure over the deps; one `handle(event, payload)` function per event name.
  - Step 4: run `make test-unit`; expected PASS
  - Step 5: commit `feat(ghost-rooms): add player controller`
  - _Requirements: 2.3, 2.4, 5.3, 5.5, 6.2, 6.6, 9.1, 9.2, 9.3, 9.6, 10.1, 10.2, 10.3, 10.5, 11.1, 11.4, 11.5, 11.6, 12.1, 12.3, 12.4, 13.3, 16.1, 16.2, 16.3, 16.4_

- [ ] 16. Host controller (turn loop and results)
  - Files: create `realtime/host-controller.ts` (planned); test `realtime/host-controller.test.ts`
  - Consumes: `RoomChannel`, `Clock`, fakes (task 14); `startMatchState`, `decideAnswer`, `buildTurnResult`, `applyEvent` (task 7); `nextHolder` (task 3); `fuseMs` (task 2); `rarityBonus` (task 4); `themeForTurn`, `pickSeed`, `poolExhausted`, `toThemeRef` (task 5); `evaluateEnd`, `rankStandings` (task 6); `createGraceTracker` (task 9); `GATES` (task 10)
  - Produces: `rarityOrNull(read: () => Promise<number | null>, ms: number, clock: Clock): Promise<number | null>` (null on rejection or when `ms` passes first; a real `null` passes through unchanged, no `?? 0`); `interface HostDeps { channel: RoomChannel; clock: Clock; random: () => number; newId: () => string; themes: readonly Theme[]; getRarity: (label: Label) => Promise<number | null>; recordMatch: (input: RecordMatchInput) => Promise<{ recorded: boolean; credited: Record<UserId, number> }>; emit: (e: HostEvent) => void }`; `type HostEvent = { type: "state"; state: MatchState } | { type: "turn_result"; msg: TurnResultMsg } | { type: "match_end"; msg: MatchEndMsg } | { type: "recorded"; credited: Record<UserId, number> } | { type: "record_failed" }`; `createHostController(deps): { startMatch(args: { hostId: UserId; players: UserId[]; settings: RoomSettings; joinedAt: Record<UserId, number> }): void; onAnswer(msg: AnswerMsg): void; onPlayerOut(id: UserId): void; takeOver(state: MatchState, joinedAt: Record<UserId, number>): void; returnToLobby(): void; retryRecord(): void; dispose(): void }` (`RecordMatchInput` is the router input of task 13). Behaviour: `startMatch` fixes the order (players sorted by `joinedAt`), picks the seed and first theme, sends `turn_start` (reason `start`, with snapshot) and starts the timer at `fuseMs + 500`; a valid answer (via `decideAnswer` with host-measured elapsed ms) cancels the timer, awaits `rarityOrNull(..., 1000)`, builds and sends `turn_result`, applies it to its own state; a timer expiry sends a burnt `turn_result`; after each result and each `onPlayerOut` it runs `evaluateEnd` and either sends `match_end` or waits 3000 ms and sends the next `turn_start` (reason `next`, lap raised when `nextHolder` wrapped, fuse from `fuseMs`); at a decided turn later answers are ignored; on `match_end` with a winner it calls `recordMatch` with retry after 1000, 2000, 4000 ms, emits `recorded` or `record_failed`, and with no winner never calls it; `takeOver` sends `turn_start` reason `takeover`, same holder and theme, new turn id, fresh fuse and the same lap; `returnToLobby` clears the match so the room can rematch (R8.6); `retryRecord` calls `recordMatch` once again from the state copy when the match ended with a winner and this controller has not emitted `recorded` (a host that took over cannot know whether the old host succeeded; the server is idempotent on `matchId`, and a repeat returns `recorded: false`, `credited: {}`, which is still emitted as `recorded` without overwriting a non-empty `credited` already in the host meta).
  - Step 1: write the failing tests with a fake room of three players and a fake clock:

    ```ts
    it("startMatch sends turn_start with fuseMs 15000, reason start, a fresh turnId and a snapshot", ...);
    it("accepts an answer 500 ms after the fuse and rejects one at 501 ms", ...);
    it("a valid answer sends turn_result accepted with 100 plus the rarity bonus and a tombstone", ...);
    it("the same answer twice scores once", ...);
    it("a second answer for a decided turn is ignored", ...);
    it("a burnt fuse takes a life, and the next turn_start follows after 3000 ms", ...);
    it("the fuse shrinks by 1 s after a full lap", ...);
    it("a null rarity, a rejected read and a read slower than 1000 ms all give bonus 0 and the answer still counts", ...);
    it("max points ends the match with winner, reason max_points, and calls recordMatch once", ...);
    it("one remaining player ends last_standing and calls recordMatch with the winner first in standings", ...);
    it("nobody left ends nobody_left and recordMatch is never called, and no timer is left pending", ...);
    it("onPlayerOut mid-turn re-checks the end at once, not at the turn boundary", ...);
    it("a disconnected holder's fuse burns out normally", ...);
    it("takeOver sends turn_start reason takeover, same holder, same theme, new turnId, fresh fuse", ...);
    it("recordMatch failing twice then succeeding is called 3 times at 1 s and 2 s", ...);
    it("recordMatch failing 4 times emits record_failed and retryRecord calls it once more", ...);
    it("an exhausted fixed theme draws the next turn from the rotating pool; a fully tombstoned pool ends pool_exhausted with the top of the standings as winner and records it", ...);
    it("returnToLobby clears timers and the match", ...);
    ```

  - Step 2: run `make test-unit`; expected FAIL
  - Step 3: implement as a small state machine `idle -> turn -> pause -> turn ... -> ended`; keep one pending timer at a time and cancel it in `dispose`.
  - Step 4: run `make test-unit`; expected PASS
  - Step 5: commit `feat(ghost-rooms): add host controller`
  - _Requirements: 4.5, 5.1, 5.2, 5.4, 5.6, 5.7, 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 7.7, 7.8, 7.9, 7.10, 8.1, 8.2, 8.3, 8.4, 8.5, 8.6, 8.7, 8.9, 9.3, 9.4, 10.4, 10.7, 11.3, 14.3, 14.4, 15.1, 15.4, 15.6_

- [ ] 17. Drawer controller (holder)
  - Files: create `realtime/drawer-controller.ts` (planned); test `realtime/drawer-controller.test.ts`
  - Consumes: `RoomChannel`, `Clock` (task 14); `createRateGate`, `GATES` (task 10); `MatchState`, `Guess`, `SyncReplyMsg` (task 1); `parseSyncStrokes` (task 14.1, test only); canvas-engine `CanvasOp`, `Drawing`
  - Produces: `interface DrawerDeps { channel: RoomChannel; clock: Clock; selfId: UserId; recognize: () => Promise<Guess[]>; getState: () => MatchState | null; getDrawing: () => Drawing }` (`getDrawing` is the drawing controller's `snapshot()`; the drawer tracks `nextSeq` itself: 0 when a turn starts, then the last forwarded op's `seq + 1`, since it sees every op in `onOp`; no canvas-engine change); `createDrawerController(deps): { onOp(op: CanvasOp): void; tick(): Promise<void>; onSyncRequest(requestId: string): void; stop(): void }`. `onOp` forwards the op unchanged as `stroke` (matching the current `turnId`) through a 50 ms gate (ops that arrive inside the gap are kept and sent on the next pass, none lost; the canvas-engine batcher already batches every 50 ms so normally nothing waits); `tick` (the hook calls it every 250 ms while the player is the holder) runs `recognize`, sends the top 3 as `guesses` through the 250 ms gate, and sends one `answer` when the same label is top-1 at confidence 0.5 or more, in the theme and not a tombstone, on 2 consecutive ticks (A7), and only once per turn; `onSyncRequest` replies with `sync_reply` carrying state, `fuseElapsedMs` and `strokes: { strokes: getDrawing(), nextSeq }`.
  - Step 1: write the failing tests: `it("forwards an op as a stroke event unchanged with the current turnId")`; `it("sends nothing when no op arrives")`; `it("never sends more than one stroke message per 50 ms and loses no op")`; `it("guesses go out at most every 250 ms with at most 3 entries")`; `it("answers after two consecutive reads of the same valid unused label")`; `it("does not answer on one read, nor when the label flips between reads")`; `it("no answer for a tombstoned top-1, confidence 0.49, or a label outside the theme")`; `it("never answers for an unrecognised drawing, so the fuse burns")`; `it("answers once per turn")`; `it("a sync_request gets a sync_reply with strokes, state and elapsed fuse")`; `it("nextSeq is 0 before any op and the last forwarded op's seq + 1 after ops 0..4")`; `it("the sync_reply strokes field passes parseSyncStrokes")` (task 14.1, so sender and receiver agree on the shape); `it("stop clears pending sends")`
  - Step 2: run `make test-unit`; expected FAIL
  - Step 3: implement
  - Step 4: run `make test-unit`; expected PASS
  - Step 5: commit `feat(ghost-rooms): add drawer controller`
  - _Requirements: 6.1, 6.3, 6.4, 6.7, 11.2, 13.1_

- [ ] 18. Lobby room cards
  - Files: create `realtime/lobby-channel.ts` (planned); test `realtime/lobby-channel.test.ts`
  - Consumes: `ChannelLike`, `Clock`, fakes (task 14); `parseRoomCard`, `LOBBY_TOPIC` (task 1); `GATES` (task 10); `buildRoomCard` (task 8)
  - Produces: `createLobbyPublisher(channel: ChannelLike, code: RoomCode, clock: Clock): { publish(card: RoomCard): void; clear(): void }` (tracks presence with key `code` through the `track` meta; updates inside 2000 ms are coalesced to the latest and sent when the gap ends); `createLobbyReader(channel: ChannelLike, onCards: (cards: RoomCard[]) => void): void` (calls `onCards` with every valid card on each presence sync, sorted by code; an empty list gives `[]`; cards that fail the schema are skipped)
  - Step 1: write the failing tests: `it("publish tracks the card as presence meta")`; `it("two updates inside 2 s send only the latest, once the gap ends")`; `it("the first publish goes out at once")`; `it("clear untracks")`; `it("the reader skips a card that fails the schema")`; `it("a departed host's card disappears when its presence leaves")`; `it("an empty lobby yields an empty array")`; `it("the reader never publishes")` (no `track` call on a reader channel)
  - Step 2: run `make test-unit`; expected FAIL
  - Step 3: implement. The `ChannelLike` has no `untrack`; `clear` calls `unsubscribe()`. Whether a private room publishes is the session's decision (task 19).
  - Step 4: run `make test-unit`; expected PASS
  - Step 5: commit `feat(ghost-rooms): add lobby room cards`
  - _Requirements: 3.1, 3.2, 3.3, 3.6_

- [ ] 19. Room session and the full-match test
  - Files: create `realtime/room-session.ts`, `testing/fixtures.ts`, `testing/arbitraries.ts` (planned); test `realtime/room-session.test.ts`
  - Consumes: every controller (tasks 15 to 18), `createRoomChannel` (task 14), `startBlocker`, `buildRoomCard` (task 8), `rankStandings`, `createFuseTimer`, `defaultSettings`, `Clock`, fake room and clock
  - Produces: `type RoomStatus = "connecting" | "lobby" | "playing" | "results" | "error" | "full"`; `type ChatLine = { id: string; handle: string; text: string }`; `interface RoomView { status: RoomStatus; error: string | null; code: RoomCode; selfId: UserId; hostId: UserId | null; isHost: boolean; isHolder: boolean; isSpectator: boolean; presence: Record<UserId, RoomPresence>; settings: RoomSettings | null; match: MatchState | null; guesses: ReturnType<typeof markGuesses>; lastResult: TurnResultMsg | null; end: MatchEndMsg | null; credited: Record<UserId, number> | null; chat: ChatLine[]; toasts: { id: number; key: "host_changed" }[]; startBlocker: StartBlocker | null; chatReadyInMs: number; droppedCount: number }`; `interface RoomSessionDeps { code: RoomCode; selfId: UserId; handle: string; character: string; roomChannel: ChannelLike; lobbyChannel: ChannelLike | null; clock: Clock; random: () => number; newId: () => string; themes: readonly Theme[]; receiver: StrokeReceiver; recognize: () => Promise<Guess[]>; getDrawing: DrawerDeps["getDrawing"]; getRarity: HostDeps["getRarity"]; recordMatch: HostDeps["recordMatch"] }`; `acquireSession(map: Map<RoomCode, { session: RoomSession; users: number }>, code: RoomCode, make: () => RoomSession): { session: RoomSession; release(): void }` (returns the existing session for `code` and counts one more user, or makes one; `release` counts down and calls `dispose()` and deletes the entry when the last user releases; a second `release` from the same handle does nothing; R2.6, one channel per code per browser); `createRoomSession(deps): RoomSession` where `RoomSession = { subscribe(listener: () => void): () => void; getSnapshot(): RoomView; fuseRemainingMs(): number; tick(): void; actions: { setReady(ready: boolean): void; updateSettings(patch: Partial<RoomSettings>): void; start(): void; sendChat(text: string): boolean; onDrawOp(op: CanvasOp): void; rematch(): void; leave(): void }; dispose(): void }` (`getSnapshot` returns the same object until something changes, as `useSyncExternalStore` needs); `makeRoomView(over?: Partial<RoomView>): RoomView` and `makeMatchState(over?: Partial<MatchState>): MatchState` in `testing/fixtures.ts` (fixed, deterministic, for stories); `hostEventsArb` in `testing/arbitraries.ts` (task 7.2). Behaviour: on subscribe `track`s presence with `joinedAt` set once; the host adds `host: { settings, phase, matchId }` to its meta and updates it on each change; `status` follows the host meta and the match; `start` is a no-op unless `startBlocker` is null and self is host; the elected new host calls `takeOver`; a browser that becomes host while its state copy shows the match ended with a winner calls `retryRecord` once; on the host's `recorded` event the host writes `credited` into its `host` presence meta, and every browser's `view.credited` follows that meta (null until it arrives; R15.10); a public room's host publishes the card through the lobby publisher, on every host change too, a private room never; `rematch` calls `returnToLobby`, sets phase `lobby` and every player's `ready` false; `tick` drives `drawer.tick` when self is the holder and refreshes the guess marks; `status: "error"` when the channel reports `CHANNEL_ERROR`, `TIMED_OUT` or `CLOSED` before it was subscribed; `status: "full"` on `room_full`.
  - Step 1: write the failing tests in `room-session.test.ts` with `createFakeRoom(3)`, `createFakeClock()` and a fake `recognize`:

    ```ts
    it("three sessions reach lobby with the same presence, and the host sees the settings in presence", ...);
    it("start is blocked until both non-host players are ready, then starts and all three see the same match state", ...);
    it("plays a full match: two accepted answers become tombstones in all three views, a burnt fuse costs a life, one player out, match_end, and recordMatch is called once with a winner", ...);
    it("chat from a spectator reaches everyone filtered and in plain text", ...);
    it("the host drops mid-turn: the next player becomes host, sends turn_start reason takeover with a fresh fuse and the same holder, and the other view shows host_changed once", ...);
    it("the host drops during the 3 s pause: the new host continues with the next turn", ...);
    it("the host drops right after match_end before recordMatch succeeds: the new host calls recordMatch once", ...);
    it("a player dropping for 19 s is restored, for 21 s is out and returns as a spectator", ...);
    it("a late joiner gets a sync_reply and shows the strokes so far and the remaining fuse", ...);
    it("a private room never publishes a card; a public room's new host does", ...);
    it("rematch returns to lobby with everyone not ready and the same code", ...);
    it("a refused channel gives status error and no throw", ...);
    it("getSnapshot returns the same object when nothing changed", ...);
    it("after recordMatch, every view's credited shows what the server credited, not the match points", ...); // fake recordMatch returns credited { u1: 200, u2: 0, u3: 150 }
    it("acquireSession returns one session for two users of a code and disposes it only when the last releases", ...); // R2.6
    it("acquireSession: a double release from one handle does not dispose another user's session", ...);
    ```

  - Step 2: run `make test-unit`; expected FAIL
  - Step 3: implement `createRoomSession` as a plain store (listeners set, immutable snapshot rebuilt on each controller event); no timers of its own besides the clock's. Fixtures use fixed ids (`u1`, `u2`, `u3`) and handles.
  - Step 4: run `make test-unit`; expected PASS
  - Step 5: commit `feat(ghost-rooms): add room session and full-match test`
  - _Requirements: 2.3, 2.6, 3.4, 4.2, 4.3, 4.5, 8.6, 10.4, 10.6, 15.4, 15.10_

- [ ] 20. Verify Realtime limits and run spike S2
  - Order: runs after platform task 19 (which wraps `realtime-smoke.mjs` as `make smoke-realtime`) and after platform task 21 (which leaves the README placeholder "verify Supabase Realtime per-channel and per-second limits"). This task is the only one that fills that placeholder.
  - Files: modify `supabase/smoke/realtime-smoke.mjs`; create `docs/product/realtime-limits.md` (planned); modify `README.md` (replace platform task 21's placeholder line with a link to the new file)
  - Consumes: local `supabase start` (platform task 19 prints the one-line fix when it is not running); a hosted Supabase project only if the owner has one (T12 parked)
  - Produces: the limits table (messages per second per client, payload size, joins per second, concurrent connections, messages per month), each with a source link or the measured run. This task does not edit `design.md` or `requirements.md`; replacing their "to verify" lines (design "Throttling", requirements Q5 and R13.3) with these numbers is a spec edit after this task (R13.4), listed in the commit body.
  - Step 1: extend the smoke script first so a bad run fails: it prints `events/s sent`, `max payload bytes` and `median ms`, exits 1 when median latency is 150 ms or more or delivery is under 100%, and accepts `SMOKE_CLIENTS=8` and `SMOKE_SECONDS=300`
  - Step 2: run `make smoke-realtime` with `SMOKE_CLIENTS=8 SMOKE_SECONDS=300`; expected: median under 150 ms, full delivery
  - Step 3: read the Supabase Realtime limits page and record each number with its URL; write "not verified on hosted" when there is no hosted project. If the verified payload limit is under 140 KB, say so in the first line (the follow-up to split `sync_reply` is a Q5 decision for the owner).
  - Step 4: run `make lint` and `make policy`; expected PASS
  - Step 5: commit `docs(ghost-rooms): record verified Realtime limits and spike S2 result`
  - _Requirements: 13.4, 13.5_

- [ ] 21. Public exports, purity check, final gates
  - Files: create `index.ts` (planned), `purity.test.ts` (planned)
  - Consumes: everything above
  - Produces: `index.ts` re-exporting the pure surface the frontend uses and nothing else: from `schemas/`, `defaultSettings`, `SETTING_LIMITS`, `roomSettingsSchema`, `roomCodeSchema`, `parsePresence`, the types `RoomSettings`, `RoomCode`, `UserId`, `Label`, `ThemeRef`, `MatchState`, `PlayerState`, `Guess`, `Standing`, `RoomPresence`, `RoomCard`, `TurnResultMsg`, `MatchEndMsg`, `ChatMsg`; `clampHandle`, `roomTopic`, `LOBBY_TOPIC`, `roomChannelOptions`, `type ChannelLike`, `type ChannelStatus`, `realClock`, `type Clock`, `createRoomSession`, `type RoomSession`, `type RoomView`, `type RoomStatus`, `type ChatLine`, `type StrokeReceiver`, `createLobbyReader`, `startBlocker`, `type StartBlocker`, `rankInRoom`, `fuseMs`, `eligibleThemes`, `toThemeRef`, `GRACE_MS`, `GATES`, `makeRoomView`, `makeMatchState`, `acquireSession`. When this task commits it, the last line of the file is the comment `// UI exports`; the frontend plan adds its lines under it, so the test checks only that the line exists and that nothing above it re-exports from `components/` or `hooks/`. `roomsRouter` is not exported here (it is reached through `appRouter`).
  - Step 1: write the failing `purity.test.ts`: `it("pure folders import no react, react-dom, window, document or @supabase")` reads every `.ts` file under `schemas/`, `lib/`, `realtime/`, `testing/` and `server/credit.ts` as text and asserts none matches `/from\s+["'](react|react-dom|@supabase\/[^"']+)["']/` or `\b(window|document|localStorage)\b` outside comments; `it("index.ts has the // UI exports line and no line above it re-exports from components/ or hooks/")` (never "ends with": frontend task F8 appends below it); `it("no file under the feature calls Math.random in lib/")`
  - Step 2: run `make test-unit`; expected FAIL, no `index.ts`
  - Step 3: write `index.ts`; fix any import the purity test flags
  - Step 4: run `make test-unit`, `make typecheck`, `make lint`, `make anti-slop`, `make policy`, `make knip`; expected PASS (`knip` may flag exports only the frontend uses; those are listed in the frontend plan's Contract table, so keep them)
  - Step 5: commit `feat(ghost-rooms): add public exports and purity check`
  - _Requirements: 16.1_
