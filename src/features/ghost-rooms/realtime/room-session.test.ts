import type { RoomCode, UserId } from "@repo/shared/contract";
import { describe, expect, it, vi } from "vitest";
import type { CanvasOp, Drawing } from "~/features/canvas-engine";
import type { Theme } from "~/features/daily-dig";
import type { Guess, RoomCard } from "../schemas/messages";
import { createFakeRoom } from "../testing/fake-channel";
import { createFakeClock } from "../testing/fake-clock";
import { makeMatchState, makeRoomView } from "../testing/fixtures";
import type { ChannelLike, ChannelStatus } from "./channel";
import { createLobbyReader } from "./lobby-channel";
import type { StrokeReceiver } from "./player-controller";
import { acquireSession, createRoomSession, type RoomSession } from "./room-session";

const TEST_THEMES: readonly Theme[] = [
  {
    id: "animals",
    mood: "cosy",
    prompt: "Animals",
    classes: ["cat", "dog", "owl", "bat", "frog", "bear", "cow", "duck"],
    difficulty: "easy",
    use: "DG",
  },
  {
    id: "food",
    mood: "cosy",
    prompt: "Food",
    classes: ["pizza", "cake", "apple", "bread", "taco", "soup", "pie", "pear"],
    difficulty: "easy",
    use: "DG",
  },
];

function createFakeReceiver(): StrokeReceiver & {
  appliedOps: unknown[];
  resetCalls: { strokes: unknown; nextSeq: number }[];
} {
  return {
    appliedOps: [],
    resetCalls: [],
    apply(op: unknown) {
      this.appliedOps.push(op);
      return "applied";
    },
    reset(strokes: unknown, nextSeq: number) {
      this.resetCalls.push({ strokes, nextSeq });
    },
  };
}

async function flushMicrotasks(rounds = 6): Promise<void> {
  for (let i = 0; i < rounds; i++) {
    await Promise.resolve();
  }
}

function makeOp(seq: number): CanvasOp {
  return {
    op: "points",
    seq,
    color: 1,
    size: 2,
    points: [
      [10, 10, 0],
      [20, 20, 50],
    ],
  };
}

function setupThreeSessions(opts?: {
  lobbyChannels?: (ChannelLike | null)[];
  recognizeFor?: (id: UserId) => () => Promise<Guess[]>;
  getDrawingFor?: (id: UserId) => () => Drawing;
  recordMatchFor?: (
    id: UserId,
  ) => (input: {
    matchId: string;
    code?: string;
    standings: { id: string; points: number; answers: number; placement: number }[];
    winnerId: string;
  }) => Promise<{ recorded: boolean; credited: Record<UserId, number> }>;
}) {
  const room = createFakeRoom(3, ["u1", "u2", "u3"]);
  const clock = createFakeClock(1000);
  let idCounter = 1;
  const newId = () => `id-${idCounter++}`;

  const receivers = {
    u1: createFakeReceiver(),
    u2: createFakeReceiver(),
    u3: createFakeReceiver(),
  };

  const sessions = (["u1", "u2", "u3"] as const).map((id, idx) => {
    const ch = room[idx];
    if (!ch) throw new Error(`Missing channel ${idx}`);
    return createRoomSession({
      code: "ABCD",
      selfId: id,
      handle: `Player${idx + 1}`,
      character: `ghost-${idx + 1}`,
      roomChannel: ch,
      lobbyChannel: opts?.lobbyChannels?.[idx] ?? null,
      clock,
      random: () => 0.25,
      newId,
      themes: TEST_THEMES,
      receiver: receivers[id],
      recognize: opts?.recognizeFor ? opts.recognizeFor(id) : async () => [],
      getDrawing: opts?.getDrawingFor ? opts.getDrawingFor(id) : () => [],
      getRarity: async () => 0,
      recordMatch: opts?.recordMatchFor
        ? opts.recordMatchFor(id)
        : async (input) => ({
            recorded: true,
            credited: Object.fromEntries(input.standings.map((s) => [s.id, s.points])),
          }),
    });
  });

  const [s1, s2, s3] = sessions;
  if (!s1 || !s2 || !s3) throw new Error("Missing sessions");

  return { room, clock, newId, receivers, s1, s2, s3 };
}

describe("room-session", () => {
  it("three sessions reach lobby with the same presence, and the host sees the settings in presence", () => {
    const { s1, s2, s3 } = setupThreeSessions();

    expect(s1.getSnapshot().status).toBe("lobby");
    expect(s2.getSnapshot().status).toBe("lobby");
    expect(s3.getSnapshot().status).toBe("lobby");

    expect(Object.keys(s1.getSnapshot().presence).sort()).toEqual(["u1", "u2", "u3"]);
    expect(Object.keys(s2.getSnapshot().presence).sort()).toEqual(["u1", "u2", "u3"]);
    expect(Object.keys(s3.getSnapshot().presence).sort()).toEqual(["u1", "u2", "u3"]);

    expect(s1.getSnapshot().isHost).toBe(true);
    expect(s2.getSnapshot().isHost).toBe(false);
    expect(s3.getSnapshot().isHost).toBe(false);

    expect(s1.getSnapshot().presence.u1?.host?.settings).toEqual(s1.getSnapshot().settings);
    expect(s2.getSnapshot().settings).toEqual(s1.getSnapshot().settings);
    expect(s3.getSnapshot().settings).toEqual(s1.getSnapshot().settings);
  });

  it("start is blocked until both non-host players are ready, then starts and all three see the same match state", () => {
    const { s1, s2, s3 } = setupThreeSessions();

    expect(s1.getSnapshot().startBlocker).toBe("not_ready");
    s1.actions.start();
    expect(s1.getSnapshot().status).toBe("lobby");

    s2.actions.setReady(true);
    expect(s1.getSnapshot().startBlocker).toBe("not_ready");
    s1.actions.start();
    expect(s1.getSnapshot().status).toBe("lobby");

    s3.actions.setReady(true);
    expect(s1.getSnapshot().startBlocker).toBeNull();

    s1.actions.start();

    expect(s1.getSnapshot().status).toBe("playing");
    expect(s2.getSnapshot().status).toBe("playing");
    expect(s3.getSnapshot().status).toBe("playing");

    expect(s1.getSnapshot().match).toEqual(s2.getSnapshot().match);
    expect(s2.getSnapshot().match).toEqual(s3.getSnapshot().match);
  });

  it("plays a full match: two accepted answers become tombstones in all three views, a burnt fuse costs a life, one player out, match_end, and recordMatch is called once with a winner", async () => {
    const guessesByUser: Record<UserId, Guess[]> = {
      u1: [{ label: "cat", confidence: 0.9 }],
      u2: [{ label: "dog", confidence: 0.9 }],
      u3: [],
    };
    const recordMatch = vi.fn(async (input) => ({
      recorded: true,
      credited: Object.fromEntries(
        input.standings.map((s: { id: string; points: number }) => [s.id, s.points]),
      ),
    }));

    const { clock, s1, s2, s3 } = setupThreeSessions({
      recognizeFor: (id) => async () => guessesByUser[id] ?? [],
      recordMatchFor: (id) =>
        id === "u1" ? recordMatch : async () => ({ recorded: true, credited: {} }),
    });

    s1.actions.updateSettings({
      category: { mode: "fixed", themeId: "animals" },
      lives: 1,
      startFuseS: 8,
      fuseShrinkS: 0,
      maxPoints: 500,
    });
    s2.actions.setReady(true);
    s3.actions.setReady(true);
    s1.actions.start();

    // Turn 1: u1 draws "cat" (2 consecutive ticks >= 0.5)
    expect(s1.getSnapshot().isHolder).toBe(true);
    s1.tick();
    await flushMicrotasks();
    s1.tick();
    await flushMicrotasks();

    expect(s1.getSnapshot().match?.tombstones).toEqual(["cat"]);
    expect(s2.getSnapshot().match?.tombstones).toEqual(["cat"]);
    expect(s3.getSnapshot().match?.tombstones).toEqual(["cat"]);

    // 3 s pause -> Turn 2: u2
    clock.advance(3000);
    expect(s2.getSnapshot().isHolder).toBe(true);
    s2.tick();
    await flushMicrotasks();
    s2.tick();
    await flushMicrotasks();

    expect(s1.getSnapshot().match?.tombstones).toEqual(["cat", "dog"]);
    expect(s2.getSnapshot().match?.tombstones).toEqual(["cat", "dog"]);
    expect(s3.getSnapshot().match?.tombstones).toEqual(["cat", "dog"]);

    // 3 s pause -> Turn 3: u3 burns fuse (8000 + 500 ms), lives: 1 -> u3 is out
    clock.advance(3000);
    expect(s3.getSnapshot().isHolder).toBe(true);
    clock.advance(8500);
    await flushMicrotasks();

    expect(s1.getSnapshot().match?.players.u3?.out).toBe(true);
    expect(s2.getSnapshot().match?.players.u3?.out).toBe(true);
    expect(s3.getSnapshot().match?.players.u3?.out).toBe(true);

    // 3 s pause -> Turn 4: u1 draws "owl" -> reaches >= 300 maxPoints -> match_end
    clock.advance(3000);
    guessesByUser.u1 = [{ label: "owl", confidence: 0.95 }];
    s1.tick();
    await flushMicrotasks();
    s1.tick();
    await flushMicrotasks();

    expect(s1.getSnapshot().status).toBe("results");
    expect(s2.getSnapshot().status).toBe("results");
    expect(s3.getSnapshot().status).toBe("results");

    expect(s1.getSnapshot().end?.winnerId).toBe("u1");
    expect(s2.getSnapshot().end?.winnerId).toBe("u1");
    expect(s3.getSnapshot().end?.winnerId).toBe("u1");

    expect(recordMatch).toHaveBeenCalledTimes(1);
    expect(recordMatch.mock.calls[0]?.[0].winnerId).toBe("u1");
  });

  it("chat from a spectator reaches everyone filtered and in plain text", async () => {
    const { clock, s1, s2, s3 } = setupThreeSessions();

    s1.actions.updateSettings({
      category: { mode: "fixed", themeId: "animals" },
      lives: 1,
      startFuseS: 8,
    });
    s2.actions.setReady(true);
    s3.actions.setReady(true);
    s1.actions.start();

    // Burn u1, u2? Let's make u3 out by dropping u3 for 21s? Easier: u1 accepts, u2 accepts, u3 burns
    // Actually let's burn u1 -> u1 out -> u1 is spectator!
    clock.advance(8500);
    await flushMicrotasks();
    expect(s1.getSnapshot().isSpectator).toBe(true);

    const sent = s1.actions.sendChat("hello shit world");
    expect(sent).toBe(true);

    expect(s1.getSnapshot().chat.at(-1)?.text).toBe("hello **** world");
    expect(s2.getSnapshot().chat.at(-1)?.text).toBe("hello **** world");
    expect(s3.getSnapshot().chat.at(-1)?.text).toBe("hello **** world");
  });

  it("the host drops mid-turn: the next player becomes host, sends turn_start reason takeover with a fresh fuse and the same holder, and the other view shows host_changed once", async () => {
    const { room, clock, s1, s2, s3 } = setupThreeSessions();

    s1.actions.updateSettings({ startFuseS: 10, fuseShrinkS: 0 });
    s2.actions.setReady(true);
    s3.actions.setReady(true);
    s1.actions.start();

    // Advance 3s into u1's turn, then u1 drops
    clock.advance(3000);
    const oldTurnId = s2.getSnapshot().match?.turnId;
    const oldHolder = s2.getSnapshot().match?.holderId;

    room.drop(0);

    expect(s2.getSnapshot().isHost).toBe(true);
    expect(s2.getSnapshot().hostId).toBe("u2");
    expect(s3.getSnapshot().hostId).toBe("u2");

    expect(s2.getSnapshot().match?.turnId).not.toBe(oldTurnId);
    expect(s2.getSnapshot().match?.holderId).toBe(oldHolder);
    expect(s3.getSnapshot().match?.turnId).toBe(s2.getSnapshot().match?.turnId);
    expect(s3.getSnapshot().match?.holderId).toBe(oldHolder);

    // Fresh fuse (10000 ms)
    expect(s2.fuseRemainingMs()).toBe(10000);
    expect(s3.fuseRemainingMs()).toBe(10000);

    // host_changed toast shown once
    expect(s2.getSnapshot().toasts).toHaveLength(1);
    expect(s2.getSnapshot().toasts[0]?.key).toBe("host_changed");
    expect(s3.getSnapshot().toasts).toHaveLength(1);
    expect(s3.getSnapshot().toasts[0]?.key).toBe("host_changed");
  });

  it("the host drops during the 3 s pause: the new host continues with the next turn", async () => {
    const { room, clock, s1, s2, s3 } = setupThreeSessions({
      recognizeFor: () => async () => [{ label: "cat", confidence: 0.9 }],
    });

    s1.actions.updateSettings({
      category: { mode: "fixed", themeId: "animals" },
      startFuseS: 10,
    });
    s2.actions.setReady(true);
    s3.actions.setReady(true);
    s1.actions.start();

    // u1 answers "cat"
    s1.tick();
    await flushMicrotasks();
    s1.tick();
    await flushMicrotasks();

    expect(s2.getSnapshot().lastResult?.outcome.kind).toBe("accepted");
    const decidedTurnNo = s2.getSnapshot().match?.turnNo ?? 0;

    // Host u1 drops 1s into the 3s pause
    clock.advance(1000);
    room.drop(0);

    expect(s2.getSnapshot().isHost).toBe(true);
    expect(s2.getSnapshot().match?.turnNo).toBe(decidedTurnNo + 1);
    expect(s2.getSnapshot().match?.holderId).toBe("u2");
    expect(s3.getSnapshot().match?.turnNo).toBe(decidedTurnNo + 1);
    expect(s3.getSnapshot().match?.holderId).toBe("u2");
  });

  it("the host drops right after match_end before recordMatch succeeds: the new host calls recordMatch once", async () => {
    const u1Record = vi.fn(
      () => new Promise<{ recorded: boolean; credited: Record<UserId, number> }>(() => {}),
    );
    const u2Record = vi.fn(async (input) => ({
      recorded: true,
      credited: Object.fromEntries(
        input.standings.map((s: { id: string; points: number }) => [s.id, s.points]),
      ),
    }));

    const { room, clock, s1, s2, s3 } = setupThreeSessions({
      recordMatchFor: (id) => {
        if (id === "u1") return u1Record;
        if (id === "u2") return u2Record;
        return async () => ({ recorded: true, credited: {} });
      },
    });

    s1.actions.updateSettings({
      category: { mode: "fixed", themeId: "animals" },
      lives: 1,
      startFuseS: 8,
    });
    s2.actions.setReady(true);
    s3.actions.setReady(true);
    s1.actions.start();

    // u1 burns -> out
    clock.advance(8500);
    await flushMicrotasks();
    // 3s pause -> u2's turn -> u2 burns -> out -> u3 is last_standing winner!
    clock.advance(3000 + 8500);
    await flushMicrotasks();

    expect(s1.getSnapshot().status).toBe("results");
    expect(u1Record).toHaveBeenCalledTimes(1);
    expect(u2Record).toHaveBeenCalledTimes(0);

    // u1 drops before u1Record resolves
    room.drop(0);
    await flushMicrotasks();

    expect(s2.getSnapshot().isHost).toBe(true);
    expect(u2Record).toHaveBeenCalledTimes(1);
  });

  it("a player dropping for 19 s is restored, for 21 s is out and returns as a spectator", async () => {
    const { room, clock, s1, s2, s3 } = setupThreeSessions();

    s1.actions.updateSettings({ startFuseS: 30 });
    s2.actions.setReady(true);
    s3.actions.setReady(true);
    s1.actions.start();

    // u3 drops for 19s and rejoins
    room.drop(2);
    clock.advance(19000);
    room.rejoin(2);
    clock.advance(5000);

    expect(s1.getSnapshot().match?.players.u3?.out).toBe(false);
    expect(s3.getSnapshot().isSpectator).toBe(false);

    // u3 drops for 21s -> out, rejoins as spectator
    s3.dispose();
    room.drop(2);
    clock.advance(21000);
    expect(s1.getSnapshot().match?.players.u3?.out).toBe(true);

    room.rejoin(2);
    const ch2 = room[2];
    if (!ch2) throw new Error("Missing channel 2");
    const s3Returned = createRoomSession({
      code: "ABCD",
      selfId: "u3",
      handle: "Player3",
      character: "ghost-3",
      roomChannel: ch2,
      lobbyChannel: null,
      clock,
      random: () => 0.25,
      newId: () => "id-ret",
      themes: TEST_THEMES,
      receiver: createFakeReceiver(),
      recognize: async () => [],
      getDrawing: () => [],
      getRarity: async () => 0,
      recordMatch: async () => ({ recorded: true, credited: {} }),
    });
    expect(s3Returned.getSnapshot().isSpectator).toBe(true);
  });

  it("a late joiner gets a sync_reply and shows the strokes so far and the remaining fuse", () => {
    const room = createFakeRoom(3, ["u1", "u2", "u3"]);
    const clock = createFakeClock(1000);
    let idCounter = 1;
    const newId = () => `id-${idCounter++}`;

    const r1 = createFakeReceiver();
    const r2 = createFakeReceiver();
    const r3 = createFakeReceiver();
    const drawing: Drawing = [
      {
        color: 1,
        size: 2,
        points: [
          [10, 10, 0],
          [20, 20, 50],
        ],
      },
    ];

    const ch0 = room[0];
    const ch1 = room[1];
    const ch2 = room[2];
    if (!ch0 || !ch1 || !ch2) throw new Error("Missing channels");

    const s1 = createRoomSession({
      code: "ABCD",
      selfId: "u1",
      handle: "P1",
      character: "g1",
      roomChannel: ch0,
      lobbyChannel: null,
      clock,
      random: () => 0.1,
      newId,
      themes: TEST_THEMES,
      receiver: r1,
      recognize: async () => [],
      getDrawing: () => drawing,
      getRarity: async () => 0,
      recordMatch: async () => ({ recorded: true, credited: {} }),
    });

    const s2 = createRoomSession({
      code: "ABCD",
      selfId: "u2",
      handle: "P2",
      character: "g2",
      roomChannel: ch1,
      lobbyChannel: null,
      clock,
      random: () => 0.1,
      newId,
      themes: TEST_THEMES,
      receiver: r2,
      recognize: async () => [],
      getDrawing: () => [],
      getRarity: async () => 0,
      recordMatch: async () => ({ recorded: true, credited: {} }),
    });

    s1.actions.updateSettings({ startFuseS: 10, fuseShrinkS: 0 });
    s2.actions.setReady(true);
    s1.actions.start();

    // u1 draws an op and 4000ms elapses
    s1.actions.onDrawOp(makeOp(0));
    clock.advance(4000);

    // u3 joins late
    const s3 = createRoomSession({
      code: "ABCD",
      selfId: "u3",
      handle: "P3",
      character: "g3",
      roomChannel: ch2,
      lobbyChannel: null,
      clock,
      random: () => 0.1,
      newId,
      themes: TEST_THEMES,
      receiver: r3,
      recognize: async () => [],
      getDrawing: () => [],
      getRarity: async () => 0,
      recordMatch: async () => ({ recorded: true, credited: {} }),
    });

    expect(s3.getSnapshot().status).toBe("playing");
    expect(r3.resetCalls).toHaveLength(1);
    expect(r3.resetCalls[0]?.strokes).toEqual(drawing);
    expect(r3.resetCalls[0]?.nextSeq).toBe(1);
    expect(s3.fuseRemainingMs()).toBe(6000);
  });

  it("a private room never publishes a card; a public room's new host does", () => {
    const lobby = createFakeRoom(3, ["u1", "u2", "reader"]);
    const lobbyReaderChannel = lobby[2];
    if (!lobbyReaderChannel) throw new Error("Missing reader channel");

    let latestCards: RoomCard[] = [];
    createLobbyReader(lobbyReaderChannel, (cards) => {
      latestCards = cards;
    });

    const { room, clock, s1 } = setupThreeSessions({
      lobbyChannels: [lobby[0] ?? null, lobby[1] ?? null, null],
    });

    // Public room by default -> u1 publishes card
    expect(latestCards).toHaveLength(1);
    expect(latestCards[0]?.hostHandle).toBe("Player1");

    // Switch to private -> clears card
    s1.actions.updateSettings({ visibility: "private" });
    expect(latestCards).toHaveLength(0);

    // Switch back to public -> publishes card, wait 2s for rate gate
    s1.actions.updateSettings({ visibility: "public" });
    clock.advance(2000);
    expect(latestCards).toHaveLength(1);

    // u1 drops -> u2 becomes host and publishes card
    room.drop(0);
    lobby.drop(0);
    expect(latestCards).toHaveLength(1);
    expect(latestCards[0]?.hostHandle).toBe("Player2");
  });

  it("rematch returns to lobby with everyone not ready and the same code", async () => {
    const { clock, s1, s2, s3 } = setupThreeSessions();

    s1.actions.updateSettings({ lives: 1, startFuseS: 8 });
    s2.actions.setReady(true);
    s3.actions.setReady(true);
    s1.actions.start();

    clock.advance(8500 + 3000 + 8500);
    await flushMicrotasks();
    expect(s1.getSnapshot().status).toBe("results");

    s1.actions.rematch();

    expect(s1.getSnapshot().status).toBe("lobby");
    expect(s2.getSnapshot().status).toBe("lobby");
    expect(s3.getSnapshot().status).toBe("lobby");

    expect(s1.getSnapshot().code).toBe("ABCD");
    expect(s1.getSnapshot().presence.u2?.ready).toBe(false);
    expect(s1.getSnapshot().presence.u3?.ready).toBe(false);
  });

  it("a refused channel gives status error and no throw", () => {
    const refusedChannel: ChannelLike = {
      send() {},
      onBroadcast() {},
      onPresence() {},
      track() {},
      subscribe(cb: (s: ChannelStatus) => void) {
        cb("CHANNEL_ERROR");
      },
      unsubscribe() {},
    };
    const clock = createFakeClock(0);

    const session = createRoomSession({
      code: "ABCD",
      selfId: "u1",
      handle: "P1",
      character: "g1",
      roomChannel: refusedChannel,
      lobbyChannel: null,
      clock,
      random: () => 0.1,
      newId: () => "id-1",
      themes: TEST_THEMES,
      receiver: createFakeReceiver(),
      recognize: async () => [],
      getDrawing: () => [],
      getRarity: async () => 0,
      recordMatch: async () => ({ recorded: true, credited: {} }),
    });

    expect(session.getSnapshot().status).toBe("error");
    expect(session.getSnapshot().error).toBe("CHANNEL_ERROR");
  });

  it("getSnapshot returns the same object when nothing changed", () => {
    const { s1 } = setupThreeSessions();
    const snap1 = s1.getSnapshot();
    const snap2 = s1.getSnapshot();
    expect(snap1).toBe(snap2);

    // Calling tick when in lobby does not change snapshot
    s1.tick();
    expect(s1.getSnapshot()).toBe(snap1);
  });

  it("after recordMatch, every view's credited shows what the server credited, not the match points", async () => {
    const serverCredited = { u1: 200, u2: 0, u3: 150 };
    const { clock, s1, s2, s3 } = setupThreeSessions({
      recordMatchFor: () => async () => ({
        recorded: true,
        credited: serverCredited,
      }),
    });

    s1.actions.updateSettings({ lives: 1, startFuseS: 8 });
    s2.actions.setReady(true);
    s3.actions.setReady(true);
    s1.actions.start();

    clock.advance(8500 + 3000 + 8500);
    await flushMicrotasks();

    expect(s1.getSnapshot().credited).toEqual(serverCredited);
    expect(s2.getSnapshot().credited).toEqual(serverCredited);
    expect(s3.getSnapshot().credited).toEqual(serverCredited);
  });

  it("acquireSession returns one session for two users of a code and disposes it only when the last releases", () => {
    const map = new Map<RoomCode, { session: RoomSession; users: number }>();
    const dispose = vi.fn();
    const fakeSession = { dispose } as unknown as RoomSession;
    const make = vi.fn(() => fakeSession);

    const h1 = acquireSession(map, "ABCD", make);
    const h2 = acquireSession(map, "ABCD", make);

    expect(make).toHaveBeenCalledTimes(1);
    expect(h1.session).toBe(h2.session);

    h1.release();
    expect(dispose).not.toHaveBeenCalled();
    expect(map.has("ABCD")).toBe(true);

    h2.release();
    expect(dispose).toHaveBeenCalledTimes(1);
    expect(map.has("ABCD")).toBe(false);
  });

  it("acquireSession: a double release from one handle does not dispose another user's session", () => {
    const map = new Map<RoomCode, { session: RoomSession; users: number }>();
    const dispose = vi.fn();
    const fakeSession = { dispose } as unknown as RoomSession;
    const make = vi.fn(() => fakeSession);

    const h1 = acquireSession(map, "ABCD", make);
    const h2 = acquireSession(map, "ABCD", make);

    h1.release();
    h1.release();
    expect(dispose).not.toHaveBeenCalled();
    expect(map.get("ABCD")?.users).toBe(1);

    h2.release();
    expect(dispose).toHaveBeenCalledTimes(1);
  });

  it("fixtures makeRoomView and makeMatchState produce deterministic defaults", () => {
    const view = makeRoomView({ code: "WXYZ" });
    const match = makeMatchState({ turnNo: 2 });
    expect(view.code).toBe("WXYZ");
    expect(match.turnNo).toBe(2);
  });

  it("counts a malformed broadcast in droppedCount", () => {
    const { room, s1, s2 } = setupThreeSessions();
    s2.actions.setReady(true);
    expect(s2.getSnapshot().droppedCount).toBe(0);

    // Broadcast an invalid chat payload from u1 directly on the underlying channel
    room[0]?.send("chat", {
      v: 1,
      from: "u1",
      matchId: null,
      id: "c-bad",
      handle: "Player1",
      text: "",
    });

    expect(s1.getSnapshot().droppedCount).toBe(0);
    expect(s2.getSnapshot().droppedCount).toBe(1);
  });

  it("after a drawer queue overflow, the receiver reports gap, requests sync, and converges to the drawer's drawing", () => {
    const room = createFakeRoom(2, ["u1", "u2"]);
    const clock = createFakeClock(1000);
    let idCounter = 1;
    const newId = () => `id-${idCounter++}`;

    const drawerDrawing: Drawing = [
      {
        color: 1,
        size: 2,
        points: [
          [10, 10, 0],
          [20, 20, 50],
        ],
      },
    ];

    const applyResults: ("applied" | "gap" | "stale" | "rejected")[] = [];
    let receiverDrawing: Drawing = [];
    let expectedSeq = 0;

    const r1 = createFakeReceiver();
    const r2: StrokeReceiver = {
      apply(rawOp: unknown) {
        const op = rawOp as CanvasOp;
        if (op.seq !== expectedSeq) {
          applyResults.push("gap");
          return "gap";
        }
        expectedSeq = op.seq + 1;
        applyResults.push("applied");
        return "applied";
      },
      reset(strokes: unknown, nextSeq: number) {
        receiverDrawing = strokes as Drawing;
        expectedSeq = nextSeq;
      },
    };

    const syncRequests: unknown[] = [];
    room[0]?.onBroadcast("sync_request", (raw) => syncRequests.push(raw));

    const ch0 = room[0];
    const ch1 = room[1];
    if (!ch0 || !ch1) throw new Error("Missing channels");

    const s1 = createRoomSession({
      code: "ABCD",
      selfId: "u1",
      handle: "P1",
      character: "g1",
      roomChannel: ch0,
      lobbyChannel: null,
      clock,
      random: () => 0.1,
      newId,
      themes: TEST_THEMES,
      receiver: r1,
      recognize: async () => [],
      getDrawing: () => drawerDrawing,
      getRarity: async () => 0,
      recordMatch: async () => ({ recorded: true, credited: {} }),
    });

    const s2 = createRoomSession({
      code: "ABCD",
      selfId: "u2",
      handle: "P2",
      character: "g2",
      roomChannel: ch1,
      lobbyChannel: null,
      clock,
      random: () => 0.1,
      newId,
      themes: TEST_THEMES,
      receiver: r2,
      recognize: async () => [],
      getDrawing: () => [],
      getRarity: async () => 0,
      recordMatch: async () => ({ recorded: true, credited: {} }),
    });

    s2.actions.setReady(true);
    s1.actions.start();

    // Op 0 passes immediately; ops 1..101 overflow the queue while the stroke gate is closed
    s1.actions.onDrawOp(makeOp(0));
    for (let i = 1; i <= 101; i++) {
      s1.actions.onDrawOp(makeOp(i));
    }

    clock.advance(50);

    expect(applyResults).toEqual(["applied", "gap"]);
    expect(syncRequests).toHaveLength(1);
    expect(receiverDrawing).toEqual(drawerDrawing);
  });
});
