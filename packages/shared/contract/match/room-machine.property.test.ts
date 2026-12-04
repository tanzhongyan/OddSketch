import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { CLOSE_CODES } from "../errors";
import { RECONNECT_GRACE_MS } from "../rates";
import { defaultSettings } from "../room-settings";
import { fuseMs } from "./fuse";
import {
  initialRoomState,
  type RoomEffect,
  type RoomInput,
  type RoomState,
  stepRoom,
  type TimerKind,
} from "./room-machine";
import { ROOM_THEMES } from "./room-themes";

const USERS = [
  "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
  "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
] as const;
const LABELS = ROOM_THEMES.slice(0, 2).flatMap((t) => t.classes.map((c) => c.label));
const NONCES = ["AAECAwQFBgcICQoLDA0ODw", "BBECAwQFBgcICQoLDA0ODw", "CCECAwQFBgcICQoLDA0ODw"];

type Action =
  | { kind: "join"; user: number }
  | { kind: "leave"; user: number }
  | { kind: "ready"; user: number }
  | { kind: "start" }
  | { kind: "submit"; user: number; label: string }
  | { kind: "proof"; user: number; nonce: number }
  | { kind: "leaveMsg"; user: number }
  | { kind: "wait"; ms: number };

const leaveMsgAction = fc.record({ kind: fc.constant("leaveMsg" as const), user: fc.nat(2) });

const action: fc.Arbitrary<Action> = fc.oneof(
  fc.record({ kind: fc.constant("join" as const), user: fc.nat(2) }),
  fc.record({ kind: fc.constant("leave" as const), user: fc.nat(2) }),
  fc.record({ kind: fc.constant("ready" as const), user: fc.nat(2) }),
  fc.constant({ kind: "start" as const }),
  fc.record({
    kind: fc.constant("submit" as const),
    user: fc.nat(2),
    label: fc.constantFrom(...LABELS),
  }),
  fc.record({ kind: fc.constant("proof" as const), user: fc.nat(2), nonce: fc.nat(2) }),
  fc.record({ kind: fc.constant("wait" as const), ms: fc.integer({ min: 0, max: 25_000 }) }),
);

const settings = fc
  .record({
    startingLives: fc.integer({ min: 1, max: 3 }),
    extra: fc.integer({ min: 0, max: 2 }),
    healPoints: fc.option(fc.integer({ min: 100, max: 300 })),
    fuseSeconds: fc.integer({ min: 8, max: 12 }),
    fuseShrinkSeconds: fc.integer({ min: 0, max: 3 }),
  })
  .map(({ extra, ...rest }) => ({
    ...defaultSettings(ROOM_THEMES.slice(0, 2).map((t) => t.id)),
    ...rest,
    maxLives: rest.startingLives + extra,
    visibility: "private" as const,
  }));

/** Runs a script of actions through the machine, checking `check` after every step. */
function run(
  roomSettings: ReturnType<typeof defaultSettings>,
  actions: Action[],
  check: (state: RoomState, effects: RoomEffect[], now: number, action: Action | null) => void,
) {
  let state = initialRoomState("ABCD", roomSettings, USERS[0], null, 0);
  let now = 1;
  let current: Action | null = null;
  const conns = new Map<number, string>();
  let connNo = 0;
  const deps = { random: () => 0.5, themes: ROOM_THEMES };
  const step = (input: RoomInput) => {
    const result = stepRoom(state, input, deps);
    state = result.state;
    for (const e of result.effects)
      if (e.kind === "close") for (const [u, c] of conns) if (c === e.conn) conns.delete(u);
    check(state, result.effects, now, current);
  };
  for (const a of actions) {
    current = a;
    const conn = "user" in a ? conns.get(a.user) : undefined;
    switch (a.kind) {
      case "leaveMsg":
        if (conn) step({ kind: "message", conn, message: { type: "leave" }, now });
        break;
      case "join": {
        if (conn) break;
        const id = `c${connNo++}`;
        conns.set(a.user, id);
        step({
          kind: "join",
          conn: id,
          user: { id: USERS[a.user] ?? "", handle: `P${a.user}`, linked: true },
          now,
        });
        break;
      }
      case "leave":
        if (conn) {
          conns.delete(a.user);
          step({ kind: "leave", conn, now });
        }
        break;
      case "ready":
        if (conn) step({ kind: "message", conn, message: { type: "ready", ready: true }, now });
        break;
      case "start": {
        const host = [...conns].find(([u]) => USERS[u] === state.hostId)?.[1];
        if (host) step({ kind: "message", conn: host, message: { type: "start" }, now });
        break;
      }
      case "submit":
        if (conn && state.turn) {
          step({
            kind: "message",
            conn,
            message: { type: "submit", turnId: state.turn.turnId, label: a.label, confidence: 0.5 },
            now,
          });
        }
        break;
      case "proof":
        if (conn && state.turn) {
          step({
            kind: "proof",
            conn,
            turnId: state.turn.turnId,
            proof: {
              ok: true,
              claims: {
                sub: USERS[a.user] ?? "",
                room: "ABCD",
                turn: state.turn.turnId,
                pu: "hint",
                iat: now,
                exp: now + 30_000,
                nonce: NONCES[a.nonce] ?? "",
              },
            },
            now,
          });
        }
        break;
      case "wait": {
        const until = now + a.ms;
        for (;;) {
          const due = (Object.entries(state.timers) as [TimerKind, number][])
            .filter(([, at]) => at <= until)
            .sort((x, y) => x[1] - y[1])[0];
          if (!due) break;
          now = Math.max(now, due[1]);
          step({ kind: "deadline", timer: due[0], now });
        }
        now = until;
        break;
      }
    }
  }
}

describe("room machine properties", () => {
  it("hearts stay in 0..maxLives for any input sequence", () => {
    fc.assert(
      fc.property(settings, fc.array(action, { maxLength: 80 }), (s, actions) => {
        run(s, actions, (state) => {
          for (const p of state.players) {
            expect(p.hearts).toBeGreaterThanOrEqual(0);
            expect(p.hearts).toBeLessThanOrEqual(s.maxLives);
          }
        });
      }),
      { numRuns: 200 },
    );
  });

  it("accepts at most one power-up per turn and never sets a fuse past the turn's full length", () => {
    fc.assert(
      fc.property(settings, fc.array(action, { maxLength: 80 }), (s, actions) => {
        const applied = new Map<string, number>();
        run(s, actions, (state, effects, now) => {
          for (const e of effects) {
            if (e.kind === "broadcast" && e.message.type === "power_up_applied") {
              applied.set(e.message.turnId, (applied.get(e.message.turnId) ?? 0) + 1);
            }
          }
          for (const count of applied.values()) expect(count).toBeLessThanOrEqual(1);
          const turn = state.turn;
          if (turn && !turn.decided && turn.deadline !== null) {
            const full = fuseMs(s, turn.lap);
            expect(turn.fuseMs).toBe(full);
            expect(turn.deadline - now).toBeLessThanOrEqual(full);
          }
        });
      }),
      { numRuns: 200 },
    );
  });

  it("P6: a player back inside the grace keeps hearts and points; one back after it is out", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 2 * RECONNECT_GRACE_MS }), (away) => {
        let state = initialRoomState(
          "ABCD",
          { ...defaultSettings(["spk-witch"]), visibility: "private", fuseSeconds: 30 },
          USERS[0],
          null,
          0,
        );
        const deps = { random: () => 0, themes: ROOM_THEMES };
        const step = (input: RoomInput) => {
          state = stepRoom(state, input, deps).state;
        };
        for (const [i, id] of USERS.entries()) {
          step({
            kind: "join",
            conn: `c${i}`,
            user: { id, handle: `P${i}`, linked: true },
            now: 0,
          });
        }
        step({ kind: "message", conn: "c1", message: { type: "ready", ready: true }, now: 0 });
        step({ kind: "message", conn: "c2", message: { type: "ready", ready: true }, now: 0 });
        step({ kind: "message", conn: "c0", message: { type: "start" }, now: 0 });
        const before = state.players.find((p) => p.id === USERS[2]);
        step({ kind: "leave", conn: "c2", now: 0 });
        if (away >= RECONNECT_GRACE_MS) {
          step({ kind: "deadline", timer: `grace:${USERS[2]}`, now: RECONNECT_GRACE_MS });
        }
        step({
          kind: "join",
          conn: "c2b",
          user: { id: USERS[2], handle: "P2", linked: true },
          now: away,
        });
        const after = state.players.find((p) => p.id === USERS[2]);
        expect(after?.hearts).toBe(before?.hearts);
        expect(after?.points).toBe(before?.points);
        expect(after?.out).toBe(away >= RECONNECT_GRACE_MS);
      }),
    );
  });
});

/** Seats in use, as the machine counts them: connected now, or inside a reconnect grace. */
const seated = (state: RoomState) =>
  state.players.filter((p) => p.connected || state.timers[`grace:${p.id}`] !== undefined).length;

/** Three players in, two ready, match started: every run after this prefix is mid-match. */
const midMatch: Action[] = [
  { kind: "join", user: 0 },
  { kind: "join", user: 1 },
  { kind: "join", user: 2 },
  { kind: "ready", user: 1 },
  { kind: "ready", user: 2 },
  { kind: "start" },
];

/** Leaves, drops, rejoins and waits that land on fuse, pause and grace deadlines in any order. */
const churn: fc.Arbitrary<Action> = fc.oneof(
  { arbitrary: leaveMsgAction, weight: 2 },
  { arbitrary: fc.record({ kind: fc.constant("leave" as const), user: fc.nat(2) }), weight: 2 },
  { arbitrary: fc.record({ kind: fc.constant("join" as const), user: fc.nat(2) }), weight: 2 },
  {
    arbitrary: fc.record({
      kind: fc.constant("wait" as const),
      ms: fc.constantFrom(0, 1, 2_999, 3_000, 8_000, 12_000, RECONNECT_GRACE_MS, 25_000),
    }),
    weight: 3,
  },
  {
    arbitrary: fc.record({ kind: fc.constant("wait" as const), ms: fc.integer({ max: 25_000 }) }),
    weight: 2,
  },
  {
    arbitrary: fc.record({
      kind: fc.constant("submit" as const),
      user: fc.nat(2),
      label: fc.constantFrom(...LABELS),
    }),
    weight: 1,
  },
);

describe("turn properties under leaves and graces", () => {
  it("each turn gets exactly one result, and only its Holder's hearts change", () => {
    let passed = 0;
    fc.assert(
      fc.property(settings, fc.array(churn, { maxLength: 60 }), (s, actions) => {
        const holders = new Map<string, string>();
        const results = new Map<string, number>();
        const started: string[] = [];
        let before: RoomState | null = null;
        run(s, [...midMatch, ...actions], (state, effects) => {
          const prev = before;
          before = state;
          for (const e of effects) {
            if (e.kind !== "broadcast") continue;
            const m = e.message;
            if (m.type === "turn_start") {
              holders.set(m.turnId, m.holderId);
              started.push(m.turnId);
            }
            if (m.type !== "turn_result") continue;
            results.set(m.turnId, (results.get(m.turnId) ?? 0) + 1);
            const holder = holders.get(m.turnId);
            expect(holder).toBeDefined();
            for (const p of prev?.players ?? []) {
              if (p.id !== holder) expect(m.hearts[p.id]).toBe(p.hearts);
            }
          }
          for (const count of results.values()) expect(count).toBe(1);
          // Outside the Holder, hearts move only by the lap survival points crossing a heal mark.
          if (prev?.phase === "playing" && state.phase === "playing") {
            const holder = prev.turn?.holderId;
            for (const p of state.players) {
              const was = prev.players.find((q) => q.id === p.id);
              if (!was || p.id === holder) continue;
              const heals =
                s.healPoints === null
                  ? 0
                  : Math.floor(p.points / s.healPoints) - Math.floor(was.points / s.healPoints);
              const healed = was.out ? was.hearts : Math.min(s.maxLives, was.hearts + heals);
              expect(p.hearts).toBe(healed);
            }
          }
        });
        for (const turnId of started.slice(0, -1)) expect(results.get(turnId)).toBe(1);
        if (started.length > 1) passed++;
      }),
      { numRuns: 300 },
    );
    expect(passed).toBeGreaterThan(0);
  });
});

describe("leave room properties", () => {
  it("a leave from any player mid-match frees the seat at once, with no grace timer", () => {
    let exercised = 0;
    fc.assert(
      fc.property(
        settings,
        fc.array(fc.oneof(action, leaveMsgAction), { maxLength: 60 }),
        (s, actions) => {
          let before: RoomState | null = null;
          run(s, [...midMatch, ...actions], (state, effects, _now, a) => {
            const prev = before;
            before = state;
            if (!prev || a?.kind !== "leaveMsg" || prev.phase !== "playing") return;
            const leaver = USERS[a.user];
            if (!prev.players.some((p) => p.id === leaver && p.connected)) return;
            // A leave that the rate limit cut short is a drop, not a leave.
            if (effects.some((e) => e.kind === "close" && e.code === CLOSE_CODES.too_many_messages))
              return;
            // A leave that ends the match resets the roster, which also clears other players'
            // graces. That is the end-of-match rule, so only leaves that keep the match count here.
            if (state.phase !== "playing") return;
            exercised++;
            expect(state.timers[`grace:${leaver}`]).toBeUndefined();
            expect(seated(state)).toBe(seated(prev) - 1);
          });
        },
      ),
      { numRuns: 200 },
    );
    expect(exercised).toBeGreaterThan(0);
  });

  it("when the host leaves mid-match, the new host is a connected player, or nobody is left", () => {
    let exercised = 0;
    fc.assert(
      fc.property(
        settings,
        fc.array(fc.oneof(action, leaveMsgAction), { maxLength: 60 }),
        (s, actions) => {
          let before: RoomState | null = null;
          run(s, [...midMatch, ...actions], (state, effects, _now, a) => {
            const prev = before;
            before = state;
            if (!prev || a?.kind !== "leaveMsg" || prev.phase !== "playing") return;
            const leaver = USERS[a.user];
            if (prev.hostId !== leaver) return;
            if (!prev.players.some((p) => p.id === leaver && p.connected)) return;
            if (effects.some((e) => e.kind === "close" && e.code === CLOSE_CODES.too_many_messages))
              return;
            exercised++;
            const left = state.players.some((p) => p.connected && p.id !== leaver);
            const host = state.players.find((p) => p.id === state.hostId);
            if (left) {
              expect(host?.connected).toBe(true);
              expect(state.hostId).not.toBe(leaver);
            } else {
              expect(host?.connected ?? false).toBe(false);
            }
          });
        },
      ),
      { numRuns: 200 },
    );
    expect(exercised).toBeGreaterThan(0);
  });
});
