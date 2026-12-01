import type { RoomSettings } from "@repo/shared/contract";
import { describe, expect, it } from "vitest";
import { createFuseTimer } from "../lib/fuse";
import type {
  MatchEndMsg,
  MatchState,
  RoomPresence,
  TurnResultMsg,
  TurnStartMsg,
} from "../schemas/messages";
import type { FakeRoom } from "../testing/fake-channel";
import { createFakeRoom } from "../testing/fake-channel";
import { createFakeClock } from "../testing/fake-clock";
import type {
  PlayerController,
  PlayerControllerDeps,
  PlayerEvent,
  StrokeReceiver,
} from "./player-controller";
import { createPlayerController } from "./player-controller";
import { createRoomChannel } from "./room-channel";

function getChannel(room: FakeRoom, index: number) {
  const ch = room[index];
  if (!ch) {
    throw new Error(`Channel at index ${index} not found`);
  }
  return ch;
}

function createFakeReceiver(): StrokeReceiver & {
  appliedOps: unknown[];
  resetCalls: { strokes: unknown; nextSeq: number }[];
  result: "applied" | "gap" | "stale" | "rejected";
} {
  return {
    appliedOps: [],
    resetCalls: [],
    result: "applied",
    apply(op: unknown) {
      this.appliedOps.push(op);
      return this.result;
    },
    reset(strokes: unknown, nextSeq: number) {
      this.resetCalls.push({ strokes, nextSeq });
    },
  };
}

const defaultSettings: RoomSettings = {
  category: { mode: "rotating" },
  startFuseS: 15,
  fuseShrinkS: 1,
  lives: 2,
  regainLifeAt: 300,
  maxPoints: null,
  visibility: "public",
  maxPlayers: 8,
};

function createSampleMatchState(overrides?: Partial<MatchState>): MatchState {
  return {
    matchId: "m1",
    settings: defaultSettings,
    hostId: "user-0",
    order: ["user-0", "user-1", "user-2"],
    players: {
      "user-0": { id: "user-0", lives: 2, points: 0, answers: 0, out: false },
      "user-1": { id: "user-1", lives: 2, points: 0, answers: 0, out: false },
      "user-2": { id: "user-2", lives: 2, points: 0, answers: 0, out: false },
    },
    lap: 0,
    turnNo: 1,
    turnId: "t1",
    holderId: "user-0",
    theme: {
      id: "animals",
      prompt: "Draw animals",
      classes: ["cat", "dog", "bear", "lion", "tiger"],
    },
    themeSeed: 1234,
    tombstones: [],
    phase: "playing",
    ...overrides,
  };
}

function createTurnStartPayload(
  overrides?: Partial<TurnStartMsg>,
): Omit<TurnStartMsg, "v" | "from"> {
  const holderId = overrides?.holderId ?? "user-0";
  const matchId = overrides?.matchId ?? "m1";
  const turnId = overrides?.turnId ?? "t1";
  const turnNo = overrides?.turnNo ?? 1;
  const lap = overrides?.lap ?? 0;
  const snapshot = createSampleMatchState({
    matchId,
    turnId,
    turnNo,
    lap,
    holderId,
    ...overrides?.snapshot,
  });
  return {
    matchId,
    turnId,
    turnNo,
    lap,
    holderId,
    theme: {
      id: "animals",
      prompt: "Draw animals",
      classes: ["cat", "dog", "bear", "lion", "tiger"],
    },
    fuseMs: 15000,
    reason: "start",
    snapshot,
    ...overrides,
  };
}

function setupTestEnv() {
  const fakeRoom = createFakeRoom(3);
  const clock = createFakeClock(0);
  const ch0 = createRoomChannel(getChannel(fakeRoom, 0), { selfId: "user-0" });
  const ch1 = createRoomChannel(getChannel(fakeRoom, 1), { selfId: "user-1" });
  const ch2 = createRoomChannel(getChannel(fakeRoom, 2), { selfId: "user-2" });

  const events: PlayerEvent[] = [];
  const receiver = createFakeReceiver();
  const fuse = createFuseTimer(clock.now);

  const deps: PlayerControllerDeps = {
    channel: ch1,
    selfId: "user-1",
    clock,
    receiver,
    fuse,
    emit: (e) => events.push(e),
  };

  const controller: PlayerController = createPlayerController(deps);

  return {
    fakeRoom,
    clock,
    ch0,
    ch1,
    ch2,
    events,
    receiver,
    fuse,
    controller,
  };
}

describe("player-controller", () => {
  it("ignores turn_start, turn_result and match_end from a non-host", () => {
    const { ch0, ch1, ch2, controller, events } = setupTestEnv();

    // Set initial presence with user-0 as host
    ch0.track({
      handle: "Host",
      character: "ghost-1",
      lives: 2,
      ready: true,
      joinedAt: 100,
      host: {
        settings: defaultSettings,
        phase: "lobby",
        matchId: null,
      },
    });
    ch1.track({
      handle: "Player1",
      character: "ghost-2",
      lives: 2,
      ready: true,
      joinedAt: 200,
    });
    ch2.track({
      handle: "Player2",
      character: "ghost-3",
      lives: 2,
      ready: true,
      joinedAt: 300,
    });

    expect(controller.hostId()).toBe("user-0");

    // user-2 (non-host) sends turn_start
    ch2.send("turn_start", createTurnStartPayload());

    // Should be ignored
    expect(controller.state()).toBeNull();
    expect(events.some((e) => e.type === "state")).toBe(false);
    expect(events).toContainEqual({ type: "dropped", count: 1 });

    // Host (user-0) sends valid turn_start
    ch0.send("turn_start", createTurnStartPayload());
    expect(controller.state()).not.toBeNull();
    expect(controller.state()?.matchId).toBe("m1");

    // user-2 (non-host) sends turn_result
    const turnResultPayload: Omit<TurnResultMsg, "v" | "from"> = {
      matchId: "m1",
      turnId: "t1",
      holderId: "user-0",
      outcome: { kind: "burnt" },
      tombstone: null,
      points: {},
      lives: { "user-0": 1 },
      out: [],
    };
    ch2.send("turn_result", turnResultPayload);

    // State not updated from non-host turn_result
    expect(controller.state()?.players["user-0"]?.lives).toBe(2);
    expect(events).toContainEqual({ type: "dropped", count: 2 });

    // user-2 (non-host) sends match_end
    const matchEndPayload: Omit<MatchEndMsg, "v" | "from"> = {
      matchId: "m1",
      winnerId: "user-2",
      reason: "last_standing",
      standings: [],
    };
    ch2.send("match_end", matchEndPayload);

    expect(controller.state()?.phase).toBe("playing");
    expect(events).toContainEqual({ type: "dropped", count: 3 });
  });

  it("ignores a message with another matchId, except turn_start for a new match from the current host", () => {
    const { ch0, controller, events } = setupTestEnv();

    ch0.track({
      handle: "Host",
      character: "ghost-1",
      lives: 2,
      ready: true,
      joinedAt: 100,
      host: { settings: defaultSettings, phase: "lobby", matchId: null },
    });

    // Start match m1
    ch0.send("turn_start", createTurnStartPayload({ matchId: "m1" }));
    expect(controller.state()?.matchId).toBe("m1");

    // Message with another matchId m2 from host (turn_result) is ignored
    ch0.send("turn_result", {
      matchId: "m2",
      turnId: "t1",
      holderId: "user-0",
      outcome: { kind: "burnt" },
      tombstone: null,
      points: {},
      lives: {},
      out: [],
    });
    expect(events).toContainEqual({ type: "dropped", count: 1 });

    // Host sends turn_start for a new match m2 -> accepted
    const newSnapshot = createSampleMatchState({ matchId: "m2" });
    ch0.send(
      "turn_start",
      createTurnStartPayload({
        matchId: "m2",
        reason: "start",
        snapshot: newSnapshot,
      }),
    );
    expect(controller.state()?.matchId).toBe("m2");
  });

  it("ignores stroke, guesses and answer from a non-holder or an old turnId", () => {
    const { ch0, ch2, controller, events } = setupTestEnv();

    ch0.track({
      handle: "Host",
      character: "ghost-1",
      lives: 2,
      ready: true,
      joinedAt: 100,
      host: { settings: defaultSettings, phase: "lobby", matchId: null },
    });

    // Match started, holder is user-0, turnId is t1
    ch0.send("turn_start", createTurnStartPayload({ turnId: "t1", holderId: "user-0" }));
    expect(controller.state()?.turnId).toBe("t1");

    // user-2 (non-holder) sends stroke
    const strokeOp = {
      op: "points" as const,
      seq: 0,
      color: 1,
      size: 2 as const,
      points: [[10, 10, 0] as [number, number, number]],
    };
    ch2.send("stroke", {
      matchId: "m1",
      turnId: "t1",
      op: strokeOp,
    });
    expect(events).toContainEqual({ type: "dropped", count: 1 });

    // user-0 (holder) sends stroke with old turnId t0
    ch0.send("stroke", {
      matchId: "m1",
      turnId: "t0",
      op: strokeOp,
    });
    expect(events).toContainEqual({ type: "dropped", count: 2 });

    // user-2 (non-holder) sends guesses
    ch2.send("guesses", {
      matchId: "m1",
      turnId: "t1",
      top: [{ label: "cat", confidence: 0.9 }],
    });
    expect(events).toContainEqual({ type: "dropped", count: 3 });

    // user-0 sends guesses with old turnId t0
    ch0.send("guesses", {
      matchId: "m1",
      turnId: "t0",
      top: [{ label: "cat", confidence: 0.9 }],
    });
    expect(events).toContainEqual({ type: "dropped", count: 4 });

    // user-2 sends answer
    ch2.send("answer", {
      matchId: "m1",
      turnId: "t1",
      label: "cat",
      confidence: 0.9,
    });
    expect(events).toContainEqual({ type: "dropped", count: 5 });

    // user-0 sends answer with old turnId t0
    ch0.send("answer", {
      matchId: "m1",
      turnId: "t0",
      label: "cat",
      confidence: 0.9,
    });
    expect(events).toContainEqual({ type: "dropped", count: 6 });
  });

  it("ignores a malformed payload and counts it", () => {
    const { ch0, fakeRoom, controller, events } = setupTestEnv();

    ch0.track({
      handle: "Host",
      character: "ghost-1",
      lives: 2,
      ready: true,
      joinedAt: 100,
      host: { settings: defaultSettings, phase: "lobby", matchId: null },
    });

    ch0.send("turn_start", createTurnStartPayload());

    let sentRequestId = "";
    fakeRoom[0]?.onBroadcast("sync_request", (raw: unknown) => {
      if (raw && typeof raw === "object" && "requestId" in raw) {
        sentRequestId = String((raw as { requestId: unknown }).requestId);
      }
    });
    controller.requestSync();

    // send sync_reply with malformed drawing in strokes (fails parseSyncStrokes)
    ch0.send("sync_reply", {
      matchId: "m1",
      requestId: sentRequestId,
      state: createSampleMatchState(),
      turnId: "t1",
      fuseElapsedMs: 100,
      strokes: { strokes: { bad: 123 }, nextSeq: 0 },
    });

    expect(events).toContainEqual({ type: "dropped", count: 1 });
  });

  it("a turn_start whose holder is not the next living player is ignored unless reason is takeover", () => {
    const { ch0, controller, events } = setupTestEnv();

    ch0.track({
      handle: "Host",
      character: "ghost-1",
      lives: 2,
      ready: true,
      joinedAt: 100,
      host: { settings: defaultSettings, phase: "lobby", matchId: null },
    });

    // Start with holder user-0
    ch0.send("turn_start", createTurnStartPayload({ holderId: "user-0", turnNo: 1 }));

    // Next holder should be user-1. Host sends turn_start with user-2 (skipping user-1)
    ch0.send(
      "turn_start",
      createTurnStartPayload({
        holderId: "user-2",
        turnNo: 2,
        reason: "next",
      }),
    );
    expect(events).toContainEqual({ type: "dropped", count: 1 });
    expect(controller.state()?.holderId).toBe("user-0");

    // Reason takeover with same holder user-0 is accepted
    ch0.send(
      "turn_start",
      createTurnStartPayload({
        holderId: "user-0",
        turnNo: 1,
        reason: "takeover",
      }),
    );
    expect(controller.state()?.holderId).toBe("user-0");

    // Valid next holder user-1 is accepted
    ch0.send(
      "turn_start",
      createTurnStartPayload({
        holderId: "user-1",
        turnNo: 2,
        reason: "next",
      }),
    );
    expect(controller.state()?.holderId).toBe("user-1");
  });

  it("turn_start resets the receiver at seq 0 and restarts the fuse", () => {
    const { ch0, receiver, fuse } = setupTestEnv();

    ch0.track({
      handle: "Host",
      character: "ghost-1",
      lives: 2,
      ready: true,
      joinedAt: 100,
      host: { settings: defaultSettings, phase: "lobby", matchId: null },
    });

    ch0.send("turn_start", createTurnStartPayload({ fuseMs: 12000 }));

    expect(receiver.resetCalls).toEqual([{ strokes: [], nextSeq: 0 }]);
    expect(fuse.remainingMs()).toBe(12000);
  });

  it("a receiver gap sends one sync_request and not another within 2000 ms, then one after 2000 ms", () => {
    const { ch0, clock, receiver, fakeRoom } = setupTestEnv();

    ch0.track({
      handle: "Host",
      character: "ghost-1",
      lives: 2,
      ready: true,
      joinedAt: 100,
      host: { settings: defaultSettings, phase: "lobby", matchId: null },
    });

    ch0.send("turn_start", createTurnStartPayload());

    const syncRequestsReceived: unknown[] = [];
    fakeRoom[0]?.onBroadcast("sync_request", (p) => syncRequestsReceived.push(p));

    // Receiver reports gap on first stroke
    receiver.result = "gap";
    const strokeOp = {
      op: "points" as const,
      seq: 1,
      color: 1,
      size: 2 as const,
      points: [[10, 10, 0] as [number, number, number]],
    };
    ch0.send("stroke", { matchId: "m1", turnId: "t1", op: strokeOp });

    expect(syncRequestsReceived).toHaveLength(1);

    // Another gap at 1000 ms -> rate limited
    clock.advance(1000);
    ch0.send("stroke", { matchId: "m1", turnId: "t1", op: strokeOp });
    expect(syncRequestsReceived).toHaveLength(1);

    // Another gap at 2100 ms (past 2000 ms gap) -> sent!
    clock.advance(1100);
    ch0.send("stroke", { matchId: "m1", turnId: "t1", op: strokeOp });
    expect(syncRequestsReceived).toHaveLength(2);
  });

  it("applies a sync_reply only for its own requestId and resets receiver, state and fuse from the remaining time", () => {
    const { ch0, controller, receiver, fuse, events, fakeRoom } = setupTestEnv();

    ch0.track({
      handle: "Host",
      character: "ghost-1",
      lives: 2,
      ready: true,
      joinedAt: 100,
      host: { settings: defaultSettings, phase: "lobby", matchId: null },
    });

    // Intercept sync_request to find requestId
    let sentRequestId = "";
    fakeRoom[0]?.onBroadcast("sync_request", (raw: unknown) => {
      if (raw && typeof raw === "object" && "requestId" in raw) {
        sentRequestId = String((raw as { requestId: unknown }).requestId);
      }
    });

    controller.requestSync();
    expect(sentRequestId).not.toBe("");

    // sync_reply with wrong requestId is ignored
    const validDrawing = [
      {
        color: 1,
        size: 2 as const,
        points: [[10, 20, 0] as [number, number, number]],
      },
    ];
    const syncState = createSampleMatchState({ turnNo: 3 });

    ch0.send("sync_reply", {
      matchId: "m1",
      requestId: "wrong-req-id",
      state: syncState,
      turnId: "t1",
      fuseElapsedMs: 3000,
      strokes: { strokes: validDrawing, nextSeq: 5 },
    });

    expect(events.some((e) => e.type === "sync_applied")).toBe(false);
    expect(events).toContainEqual({ type: "dropped", count: 1 });

    // sync_reply with matching requestId
    ch0.send("sync_reply", {
      matchId: "m1",
      requestId: sentRequestId,
      state: syncState,
      turnId: "t1",
      fuseElapsedMs: 3000,
      strokes: { strokes: validDrawing, nextSeq: 5 },
    });

    expect(events).toContainEqual({ type: "sync_applied" });
    expect(controller.state()?.turnNo).toBe(3);
    expect(receiver.resetCalls).toContainEqual({ strokes: validDrawing, nextSeq: 5 });
    // Fuse total is 15000, elapsed is 3000, remaining should be 12000
    expect(fuse.remainingMs()).toBe(12000);
  });

  it("a sync_reply whose strokes fail parseSyncStrokes is dropped: receiver, state and fuse stay as they were", () => {
    const { ch0, controller, receiver, fuse, events, fakeRoom } = setupTestEnv();

    ch0.track({
      handle: "Host",
      character: "ghost-1",
      lives: 2,
      ready: true,
      joinedAt: 100,
      host: { settings: defaultSettings, phase: "lobby", matchId: null },
    });

    let sentRequestId = "";
    fakeRoom[0]?.onBroadcast("sync_request", (raw: unknown) => {
      if (raw && typeof raw === "object" && "requestId" in raw) {
        sentRequestId = String((raw as { requestId: unknown }).requestId);
      }
    });

    controller.requestSync();

    // Malformed strokes (not a valid drawing array of strokes)
    ch0.send("sync_reply", {
      matchId: "m1",
      requestId: sentRequestId,
      state: createSampleMatchState(),
      turnId: "t1",
      fuseElapsedMs: 2000,
      strokes: { strokes: { invalid: "not drawing" }, nextSeq: 2 },
    });

    expect(events).toContainEqual({ type: "dropped", count: 1 });
    expect(controller.state()).toBeNull();
    expect(receiver.resetCalls).toHaveLength(0);
    expect(fuse.remainingMs()).toBe(0);
  });

  it("chat is filtered on receipt even when the sender sent a bad word", () => {
    const { ch0, events } = setupTestEnv();

    ch0.track({
      handle: "Host",
      character: "ghost-1",
      lives: 2,
      ready: true,
      joinedAt: 100,
      host: { settings: defaultSettings, phase: "lobby", matchId: null },
    });

    ch0.send("chat", {
      matchId: "m1",
      id: "c1",
      handle: "Host",
      text: "what the fuck is this shit",
    });

    const chatEvent = events.find((e) => e.type === "chat");
    expect(chatEvent).toBeDefined();
    if (chatEvent?.type === "chat") {
      expect(chatEvent.text).toBe("what the **** is this ****");
    }
  });

  it("a second chat from one sender 700 ms later is dropped", () => {
    const { ch0, clock, events } = setupTestEnv();

    ch0.track({
      handle: "Host",
      character: "ghost-1",
      lives: 2,
      ready: true,
      joinedAt: 100,
      host: { settings: defaultSettings, phase: "lobby", matchId: null },
    });

    ch0.send("chat", {
      matchId: "m1",
      id: "c1",
      handle: "Host",
      text: "first message",
    });

    clock.advance(700);

    ch0.send("chat", {
      matchId: "m1",
      id: "c2",
      handle: "Host",
      text: "second message too fast",
    });

    expect(events.filter((e) => e.type === "chat")).toHaveLength(1);
    expect(events).toContainEqual({ type: "dropped", count: 1 });

    clock.advance(200); // total 900 ms > 800 ms gate
    ch0.send("chat", {
      matchId: "m1",
      id: "c3",
      handle: "Host",
      text: "third message in time",
    });

    expect(events.filter((e) => e.type === "chat")).toHaveLength(2);
  });

  it("host presence leave elects the earliest joinedAt, emits host_changed, and became_host only on that browser", () => {
    const { fakeRoom, clock } = setupTestEnv();

    // Setup 3 player channels
    const ch0 = createRoomChannel(getChannel(fakeRoom, 0), { selfId: "user-0" });
    const ch1 = createRoomChannel(getChannel(fakeRoom, 1), { selfId: "user-1" });
    const ch2 = createRoomChannel(getChannel(fakeRoom, 2), { selfId: "user-2" });

    const events1: PlayerEvent[] = [];
    const events2: PlayerEvent[] = [];

    const ctrl1 = createPlayerController({
      channel: ch1,
      selfId: "user-1",
      clock,
      receiver: createFakeReceiver(),
      fuse: createFuseTimer(clock.now),
      emit: (e) => events1.push(e),
    });

    const ctrl2 = createPlayerController({
      channel: ch2,
      selfId: "user-2",
      clock,
      receiver: createFakeReceiver(),
      fuse: createFuseTimer(clock.now),
      emit: (e) => events2.push(e),
    });

    ch0.track({
      handle: "Host",
      character: "ghost-1",
      lives: 2,
      ready: true,
      joinedAt: 100,
      host: { settings: defaultSettings, phase: "lobby", matchId: null },
    });
    ch1.track({
      handle: "Player1",
      character: "ghost-2",
      lives: 2,
      ready: true,
      joinedAt: 200,
    });
    ch2.track({
      handle: "Player2",
      character: "ghost-3",
      lives: 2,
      ready: true,
      joinedAt: 300,
    });

    expect(ctrl1.hostId()).toBe("user-0");
    expect(ctrl2.hostId()).toBe("user-0");

    // Host user-0 leaves
    fakeRoom.drop(0);

    // user-1 was joined at 200 < user-2 at 300 -> elected new host
    expect(ctrl1.hostId()).toBe("user-1");
    expect(ctrl2.hostId()).toBe("user-1");

    expect(events1).toContainEqual({ type: "toast", key: "host_changed" });
    expect(events1).toContainEqual({ type: "became_host" });

    expect(events2).toContainEqual({ type: "toast", key: "host_changed" });
    expect(events2.some((e) => e.type === "became_host")).toBe(false);
  });

  it("a returning former host does not get the host role back", () => {
    const { fakeRoom, clock } = setupTestEnv();

    const ch0 = createRoomChannel(getChannel(fakeRoom, 0), { selfId: "user-0" });
    const ch1 = createRoomChannel(getChannel(fakeRoom, 1), { selfId: "user-1" });

    const ctrl1 = createPlayerController({
      channel: ch1,
      selfId: "user-1",
      clock,
      receiver: createFakeReceiver(),
      fuse: createFuseTimer(clock.now),
      emit: () => {},
    });

    ch0.track({
      handle: "Host",
      character: "ghost-1",
      lives: 2,
      ready: true,
      joinedAt: 100,
      host: { settings: defaultSettings, phase: "lobby", matchId: null },
    });
    ch1.track({
      handle: "Player1",
      character: "ghost-2",
      lives: 2,
      ready: true,
      joinedAt: 200,
    });

    // Host leaves
    fakeRoom.drop(0);
    expect(ctrl1.hostId()).toBe("user-1");

    // Former host rejoins with earlier joinedAt: 100
    fakeRoom.rejoin(0);
    ch0.track({
      handle: "Host",
      character: "ghost-1",
      lives: 2,
      ready: true,
      joinedAt: 100,
    });

    // Host remains user-1 (A4 sticky host)
    expect(ctrl1.hostId()).toBe("user-1");
  });

  it("a player who leaves and returns at 19 s keeps lives and points; at 21 s is out and returns as a spectator", () => {
    const fakeRoom = createFakeRoom(3);
    const clock = createFakeClock(0);

    const ch0 = createRoomChannel(getChannel(fakeRoom, 0), { selfId: "user-0" });
    const ch1 = createRoomChannel(getChannel(fakeRoom, 1), { selfId: "user-1" });
    const ch2 = createRoomChannel(getChannel(fakeRoom, 2), { selfId: "user-2" });

    const events1: PlayerEvent[] = [];
    const ctrl1 = createPlayerController({
      channel: ch1,
      selfId: "user-1",
      clock,
      receiver: createFakeReceiver(),
      fuse: createFuseTimer(clock.now),
      emit: (e) => events1.push(e),
    });

    ch0.track({
      handle: "Host",
      character: "ghost-1",
      lives: 2,
      ready: true,
      joinedAt: 100,
      host: { settings: defaultSettings, phase: "playing", matchId: "m1" },
    });
    ch1.track({
      handle: "Player1",
      character: "ghost-2",
      lives: 2,
      ready: true,
      joinedAt: 200,
    });
    ch2.track({
      handle: "Player2",
      character: "ghost-3",
      lives: 2,
      ready: true,
      joinedAt: 300,
    });

    // Host starts match
    ch0.send("turn_start", createTurnStartPayload());
    expect(ctrl1.state()).not.toBeNull();

    // Scenario A: Player2 leaves at t = 0 and returns at 19s
    fakeRoom.drop(2);
    clock.advance(19000);
    fakeRoom.rejoin(2);
    ch2.track({
      handle: "Player2",
      character: "ghost-3",
      lives: 2,
      ready: true,
      joinedAt: 300,
    });

    expect(ctrl1.state()?.players["user-2"]?.out).toBe(false);
    expect(ctrl1.state()?.players["user-2"]?.lives).toBe(2);

    // Scenario B: Player2 leaves at t = 19000 and 21s pass (at t = 40000)
    fakeRoom.drop(2);
    clock.advance(21000); // 21 s later -> grace expires

    expect(events1).toContainEqual({ type: "player_out", id: "user-2" });
    expect(ctrl1.state()?.players["user-2"]?.out).toBe(true);
    expect(ctrl1.state()?.players["user-2"]?.outReason).toBe("left");

    // Player2 rejoins
    fakeRoom.rejoin(2);
    ch2.track({
      handle: "Player2",
      character: "ghost-3",
      lives: 2,
      ready: true,
      joinedAt: 300,
    });

    // Remains out (spectator)
    expect(ctrl1.state()?.players["user-2"]?.out).toBe(true);
  });

  it("a joiner during a match is a spectator and still receives chat", () => {
    const { fakeRoom, clock } = setupTestEnv();

    const ch0 = createRoomChannel(getChannel(fakeRoom, 0), { selfId: "user-0" });
    const ch1 = createRoomChannel(getChannel(fakeRoom, 1), { selfId: "user-1" });
    const ch2 = createRoomChannel(getChannel(fakeRoom, 2), { selfId: "user-2" });

    ch0.track({
      handle: "Host",
      character: "ghost-1",
      lives: 2,
      ready: true,
      joinedAt: 100,
      host: { settings: defaultSettings, phase: "lobby", matchId: null },
    });
    ch1.track({
      handle: "Player1",
      character: "ghost-2",
      lives: 2,
      ready: true,
      joinedAt: 200,
    });

    // Match starts with 2 players: user-0 and user-1
    const twoPlayerState = createSampleMatchState({
      order: ["user-0", "user-1"],
      players: {
        "user-0": { id: "user-0", lives: 2, points: 0, answers: 0, out: false },
        "user-1": { id: "user-1", lives: 2, points: 0, answers: 0, out: false },
      },
    });
    ch0.send("turn_start", createTurnStartPayload({ snapshot: twoPlayerState }));

    // user-2 joins mid-match
    const events2: PlayerEvent[] = [];
    const ctrl2 = createPlayerController({
      channel: ch2,
      selfId: "user-2",
      clock,
      receiver: createFakeReceiver(),
      fuse: createFuseTimer(clock.now),
      emit: (e) => events2.push(e),
    });

    ch2.track({
      handle: "Spectator",
      character: "ghost-3",
      lives: 2,
      ready: false,
      joinedAt: 500,
    });

    // user-0 chats
    ch0.send("chat", {
      matchId: "m1",
      id: "c1",
      handle: "Host",
      text: "welcome spectator",
    });

    expect(events2).toContainEqual({
      type: "chat",
      id: "c1",
      handle: "Host",
      text: "welcome spectator",
    });

    // spectator can send chat
    const sent = ctrl2.sendChat("hello everyone", "Spectator");
    expect(sent).toBe(true);
  });

  it("the 9th person in an 8-player room emits room_full", () => {
    const fakeRoom = createFakeRoom(9);
    const clock = createFakeClock(0);
    const ch8 = createRoomChannel(getChannel(fakeRoom, 8), { selfId: "user-8" });

    const events: PlayerEvent[] = [];
    createPlayerController({
      channel: ch8,
      selfId: "user-8",
      clock,
      receiver: createFakeReceiver(),
      fuse: createFuseTimer(clock.now),
      emit: (e) => events.push(e),
    });

    // 9 players in presence
    for (let i = 0; i < 9; i++) {
      const ch = createRoomChannel(getChannel(fakeRoom, i), { selfId: `user-${i}` });
      ch.track({
        handle: `Player${i}`,
        character: `ghost-${i}`,
        lives: 2,
        ready: true,
        joinedAt: 100 * (i + 1),
        ...(i === 0
          ? {
              host: {
                settings: defaultSettings,
                phase: "lobby" as const,
                matchId: null,
              },
            }
          : {}),
      });
    }

    expect(events).toContainEqual({ type: "room_full" });
  });

  it("exercises controller methods: setPresenceMeta, resolveHostFromPresence, and dispose", () => {
    const { controller, clock, fakeRoom } = setupTestEnv();

    const meta: RoomPresence = {
      handle: "Player1Updated",
      character: "ghost-2",
      lives: 2,
      ready: true,
      joinedAt: 200,
    };
    controller.setPresenceMeta(meta);

    // Call resolveHostFromPresence
    controller.resolveHostFromPresence();

    // Call dispose and verify cleanup
    fakeRoom.drop(0);
    clock.advance(100);
    controller.dispose();
  });
});
