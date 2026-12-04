import type { ServerMessage } from "@repo/shared/contract";
import { describe, expect, it } from "vitest";
import {
  fixturePlayers,
  helloFor,
  ids,
  makeSettings,
  makeSnapshot,
  makeTurn,
  scriptedMatch,
} from "../testing/room-fixtures";
import {
  fuseShare,
  initialRoomState,
  powerUpNoticeText,
  powerUpRejectedMessage,
  type RoomEvent,
  type RoomState,
  roomReducer,
  selectRole,
} from "./room-state";

const msg = (message: ServerMessage, at = 0): RoomEvent => ({ kind: "message", message, at });
const run = (events: RoomEvent[], from = initialRoomState()): RoomState =>
  events.reduce(roomReducer, from);

const points = (op: { seq: number }) => ({
  op: "points" as const,
  seq: op.seq,
  color: 1,
  size: 2 as const,
  points: [[1, 1, 0] as [number, number, number]],
});

describe("roomReducer", () => {
  it("builds the lobby from hello and snapshot", () => {
    const s = run([msg(helloFor(ids.u2)), msg({ type: "snapshot", ...makeSnapshot() })]);
    expect(s.selfId).toBe(ids.u2);
    expect(s.phase).toBe("lobby");
    expect(s.players).toHaveLength(3);
    expect(selectRole(s).isHost).toBe(false);
  });

  it("keeps the went-private flag from a snapshot until the room is public again", () => {
    const privateNow = makeSnapshot({
      settings: makeSettings({ visibility: "private" }),
      wentPrivateWhenEmpty: true,
    });
    const s = run([msg({ type: "snapshot", ...privateNow })]);
    expect(s.wentPrivateWhenEmpty).toBe(true);
    const settings = privateNow.settings;
    const renamed = roomReducer(
      s,
      msg({ type: "settings", settings: { ...settings, chatEnabled: false } }),
    );
    expect(renamed.wentPrivateWhenEmpty).toBe(true);
    const listed = roomReducer(
      s,
      msg({ type: "settings", settings: { ...settings, visibility: "public" } }),
    );
    expect(listed.wentPrivateWhenEmpty).toBe(false);
  });

  it("derives a fuse start from the remaining time of a snapshot", () => {
    const s = run([
      msg(
        {
          type: "snapshot",
          ...makeSnapshot({ phase: "playing", turn: makeTurn(), fuseRemainingMs: 5000 }),
        },
        20000,
      ),
    ]);
    expect(s.turn?.startedAt).toBe(10000);
    expect(fuseShare(s.turn as NonNullable<typeof s.turn>, 20000)).toBeCloseTo(10 / 15);
  });

  it("ignores a stroke for another turn and applies one for this turn", () => {
    const base = run([msg({ type: "turn_start", ...makeTurn() })]);
    const other = roomReducer(
      base,
      msg({ type: "stroke", turnId: "zzz", seq: 0, ops: [points({ seq: 0 })] }),
    );
    expect(other.remote.strokes).toHaveLength(0);
    const own = roomReducer(
      base,
      msg({ type: "stroke", turnId: "t1", seq: 0, ops: [points({ seq: 0 })] }),
    );
    expect(own.remote.strokes).toHaveLength(1);
  });

  it("flags a gap once and clears it on a snapshot", () => {
    const base = run([msg({ type: "turn_start", ...makeTurn() })]);
    const gap = roomReducer(
      base,
      msg({ type: "stroke", turnId: "t1", seq: 5, ops: [points({ seq: 5 })] }),
    );
    expect(gap.syncPending).toBe(true);
    const healed = roomReducer(gap, msg({ type: "snapshot", ...makeSnapshot() }));
    expect(healed.syncPending).toBe(false);
  });

  it("drops a snapshot drawing that fails validation", () => {
    const s = run([
      msg({ type: "snapshot", ...makeSnapshot({ strokes: [{ nope: 1 } as never], nextSeq: 4 }) }),
    ]);
    expect(s.remote.strokes).toEqual([]);
    expect(s.remote.nextSeq).toBe(0);
  });

  it("clears a guess and ignores a guess for another turn", () => {
    const base = run([msg({ type: "turn_start", ...makeTurn() })]);
    const guessed = roomReducer(
      base,
      msg({ type: "guess", turnId: "t1", label: "cat", confidence: 0.4 }),
    );
    expect(guessed.guess?.label).toBe("cat");
    expect(
      roomReducer(guessed, msg({ type: "guess", turnId: "t1", cleared: true })).guess,
    ).toBeNull();
    expect(
      roomReducer(base, msg({ type: "guess", turnId: "x", label: "cat", confidence: 0.4 })).guess,
    ).toBeNull();
  });

  it("settles a confirmed turn with the gained points and a tombstone", () => {
    const s = run(scriptedMatch.slice(0, 5).map(({ message }) => msg(message, 0)));
    expect(s.result?.outcome).toBe("confirmed");
    expect(s.result?.gained).toBe(140);
    expect(s.tombstones).toEqual(["cat"]);
    expect(s.turn?.endedAt).toBe(0);
    expect(s.players.find((p) => p.id === ids.u1)?.answers).toBe(1);
  });

  it("ignores a second result for the same turn", () => {
    const events = scriptedMatch.slice(0, 5).map(({ message }) => msg(message, 0));
    const once = run(events);
    const again = roomReducer(once, events[4] as RoomEvent);
    expect(again).toBe(once);
  });

  it("burns a turn and marks nobody gained", () => {
    const s = run(scriptedMatch.slice(0, 7).map(({ message }) => msg(message, 0)));
    expect(s.result).toMatchObject({ outcome: "timed_out", gained: 0, heartsAfter: 1 });
  });

  it("counts rejected submits for the current turn only", () => {
    const base = run([msg({ type: "turn_start", ...makeTurn() })]);
    const a = roomReducer(
      base,
      msg({ type: "submit_rejected", turnId: "t1", reason: "off_theme" }),
    );
    const b = roomReducer(a, msg({ type: "submit_rejected", turnId: "old", reason: "off_theme" }));
    expect(b.rejectedCount).toBe(1);
  });

  it("shows a host-change toast once per change and not on first presence", () => {
    const first = run([
      msg(helloFor(ids.u2)),
      msg({ type: "presence", players: fixturePlayers, hostId: ids.u1 }),
    ]);
    expect(first.hostToast).toBeNull();
    const moved = roomReducer(
      first,
      msg({ type: "presence", players: fixturePlayers, hostId: ids.u2 }),
    );
    expect(moved.hostToast).toMatchObject({ handle: "Bix" });
    const same = roomReducer(
      moved,
      msg({ type: "presence", players: fixturePlayers, hostId: ids.u2 }),
    );
    expect(same.hostToast?.id).toBe(moved.hostToast?.id);
  });

  it("ends the match and attaches credit", () => {
    const s = run(scriptedMatch.map(({ message }) => msg(message, 0)));
    expect(s.phase).toBe("ended");
    expect(s.end?.winnerId).toBe(ids.u1);
    expect(s.end?.credited).toEqual({ [ids.u1]: 24, [ids.u2]: 10 });
    expect(s.categoryPrompt).toBe("Draw a wild animal");
  });

  it("marks the room gone when it is closed", () => {
    expect(run([msg({ type: "error", code: "room_closed" })]).phase).toBe("gone");
  });

  it("keeps a refused rename apart from the room errors, with a fresh id each time", () => {
    const s = run([
      msg({ type: "error", code: "name_taken" }),
      msg({ type: "error", code: "rename_too_soon" }),
    ]);
    expect(s.error).toBeNull();
    expect(s.renameRefusal?.code).toBe("rename_too_soon");
    const first = run([msg({ type: "error", code: "name_taken" })]).renameRefusal?.id ?? 0;
    expect(s.renameRefusal?.id).toBeGreaterThan(first);
  });

  it("keeps the last 50 chat lines", () => {
    const events = Array.from({ length: 60 }, (_, i) =>
      msg({ type: "chat", from: ids.u1, handle: "Ada", text: `m${i}`, at: i }),
    );
    const s = run(events);
    expect(s.chat).toHaveLength(50);
    expect(s.chat.at(-1)?.text).toBe("m59");
  });

  it("holder role is false after the turn is decided", () => {
    const s = run([
      msg(helloFor(ids.u1)),
      msg({ type: "snapshot", ...makeSnapshot() }),
      msg({ type: "turn_start", ...makeTurn() }),
    ]);
    expect(selectRole(s).isHolder).toBe(true);
    const done = run(scriptedMatch.slice(0, 5).map(({ message }) => msg(message)));
    expect(selectRole(done).isHolder).toBe(false);
  });

  it("applies power_up_applied, refills fuse, keeps strokes and ignores stale seq or old turn", () => {
    const base = run([
      msg(helloFor(ids.u1)),
      msg({ type: "snapshot", ...makeSnapshot() }),
      msg({ type: "turn_start", ...makeTurn({ seq: 2, fuseMs: 15000 }) }, 1000),
      msg({ type: "stroke", turnId: "t1", seq: 0, ops: [points({ seq: 0 })] }, 2000),
    ]);

    // Stale seq or old turnId changes nothing.
    expect(
      roomReducer(
        base,
        msg(
          {
            type: "power_up_applied",
            turnId: "t1",
            playerId: ids.u1,
            powerUpId: "peek",
            fuseMs: 15000,
            seq: 2,
          },
          5000,
        ),
      ),
    ).toBe(base);
    expect(
      roomReducer(
        base,
        msg(
          {
            type: "power_up_applied",
            turnId: "old",
            playerId: ids.u1,
            powerUpId: "peek",
            fuseMs: 15000,
            seq: 5,
          },
          5000,
        ),
      ),
    ).toBe(base);

    const applied = roomReducer(
      base,
      msg(
        {
          type: "power_up_applied",
          turnId: "t1",
          playerId: ids.u1,
          powerUpId: "peek",
          fuseMs: 15000,
          seq: 3,
        },
        9000,
      ),
    );
    expect(applied.turn).toMatchObject({
      fuseMs: 15000,
      seq: 3,
      powerUpUsed: true,
      startedAt: 9000,
      activePowerUp: "peek",
    });
    expect(applied.remote.strokes).toHaveLength(1);
    expect(applied.powerUpNotice).toMatchObject({ handle: "Ada", powerUpId: "peek" });
    expect(
      powerUpNoticeText(applied.powerUpNotice as NonNullable<typeof applied.powerUpNotice>),
    ).toBe("Ada used Peek");
  });

  it("restores powerUpUsed from a snapshot", () => {
    const s = run([
      msg({
        type: "snapshot",
        ...makeSnapshot({
          phase: "playing",
          turn: makeTurn({ powerUpUsed: true }),
          fuseRemainingMs: 12000,
        }),
      }),
    ]);
    expect(s.turn?.powerUpUsed).toBe(true);
  });

  it("classifies refunded vs non-refunded power_up_rejected reasons", () => {
    const base = run([msg({ type: "turn_start", ...makeTurn() })]);
    const refunded = roomReducer(
      base,
      msg({ type: "power_up_rejected", turnId: "t1", reason: "power_up_limit" }),
    );
    expect(refunded.powerUpRejected?.refunded).toBe(true);
    expect(powerUpRejectedMessage(true)).toBe("That power-up was not used. You get it back.");

    const forged = roomReducer(
      base,
      msg({ type: "power_up_rejected", turnId: "t1", reason: "bad_signature" }),
    );
    expect(forged.powerUpRejected?.refunded).toBe(false);
    expect(powerUpRejectedMessage(false)).toBe("That power-up could not be used.");

    expect(
      roomReducer(base, msg({ type: "power_up_rejected", turnId: "old", reason: "expired" })),
    ).toBe(base);
  });
});
