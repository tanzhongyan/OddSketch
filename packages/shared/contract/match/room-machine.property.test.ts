import fc from "fast-check";
import { describe, expect, it } from "vitest";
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
  | { kind: "wait"; ms: number };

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
  check: (state: RoomState, effects: RoomEffect[], now: number) => void,
) {
  let state = initialRoomState("ABCD", roomSettings, USERS[0], null, 0);
  let now = 1;
  const conns = new Map<number, string>();
  let connNo = 0;
  const deps = { random: () => 0.5, themes: ROOM_THEMES };
  const step = (input: RoomInput) => {
    const result = stepRoom(state, input, deps);
    state = result.state;
    for (const e of result.effects)
      if (e.kind === "close") for (const [u, c] of conns) if (c === e.conn) conns.delete(u);
    check(state, result.effects, now);
  };
  for (const a of actions) {
    const conn = "user" in a ? conns.get(a.user) : undefined;
    switch (a.kind) {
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
