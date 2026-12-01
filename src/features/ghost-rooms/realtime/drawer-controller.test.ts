import { defaultSettings, type UserId } from "@repo/shared/contract";
import { describe, expect, it } from "vitest";
import type { CanvasOp, Drawing } from "~/features/canvas-engine";
import { parseSyncStrokes } from "../lib/sync-strokes";
import type { Guess, MatchState, SyncReplyMsg } from "../schemas/messages";
import { createFakeRoom, type FakeRoom } from "../testing/fake-channel";
import { createFakeClock } from "../testing/fake-clock";
import type { ChannelLike } from "./channel";
import {
  createDrawerController,
  type DrawerController,
  type DrawerDeps,
  MAX_PENDING_OPS,
} from "./drawer-controller";
import { createRoomChannel } from "./room-channel";

function getChannel(room: FakeRoom, index: number): ChannelLike {
  const ch = room[index];
  if (!ch) throw new Error(`Missing channel at index ${index}`);
  return ch;
}

function makeMatchState(overrides?: Partial<MatchState>): MatchState {
  const selfId: UserId = "u-self";
  const otherId: UserId = "u-other";
  return {
    matchId: "match-1",
    settings: defaultSettings(),
    hostId: selfId,
    order: [selfId, otherId],
    players: {
      [selfId]: { id: selfId, lives: 2, points: 0, answers: 0, out: false },
      [otherId]: { id: otherId, lives: 2, points: 0, answers: 0, out: false },
    },
    lap: 0,
    turnNo: 1,
    turnId: "turn-1",
    holderId: selfId,
    theme: {
      id: "spooky",
      prompt: "Spooky things",
      classes: ["ghost", "bat", "witch", "pumpkin", "skull"],
    },
    themeSeed: 42,
    tombstones: [],
    phase: "playing",
    ...overrides,
  };
}

function makeCanvasOp(seq: number): CanvasOp {
  return {
    op: "points",
    seq,
    color: 0,
    size: 2,
    points: [
      [10, 10, 0],
      [12, 12, 1],
    ],
  };
}

describe("Drawer controller", () => {
  it("forwards an op as a stroke event unchanged with the current turnId", () => {
    const fakeRoom = createFakeRoom(2);
    const selfChannel = createRoomChannel(getChannel(fakeRoom, 0), {
      selfId: "u-self",
    });
    const otherChannel = createRoomChannel(getChannel(fakeRoom, 1), {
      selfId: "u-other",
    });
    const clock = createFakeClock(1000);
    const state = makeMatchState({ turnId: "turn-abc" });

    const received: unknown[] = [];
    otherChannel.on("stroke", (p) => received.push(p));

    const deps: DrawerDeps = {
      channel: selfChannel,
      clock,
      selfId: "u-self",
      recognize: async () => [],
      getState: () => state,
      getDrawing: () => [],
    };
    const drawer = createDrawerController(deps);

    const op = makeCanvasOp(0);
    drawer.onOp(op);

    expect(received).toHaveLength(1);
    expect(received[0]).toMatchObject({
      matchId: "match-1",
      turnId: "turn-abc",
      op,
    });
  });

  it("sends nothing when no op arrives", () => {
    const fakeRoom = createFakeRoom(2);
    const selfChannel = createRoomChannel(getChannel(fakeRoom, 0), {
      selfId: "u-self",
    });
    const otherChannel = createRoomChannel(getChannel(fakeRoom, 1), {
      selfId: "u-other",
    });
    const clock = createFakeClock(0);
    const state = makeMatchState();

    const received: unknown[] = [];
    otherChannel.on("stroke", (p) => received.push(p));

    createDrawerController({
      channel: selfChannel,
      clock,
      selfId: "u-self",
      recognize: async () => [],
      getState: () => state,
      getDrawing: () => [],
    });

    clock.advance(500);
    expect(received).toHaveLength(0);
  });

  it("never sends more than one stroke message per 50 ms and loses no op", () => {
    const fakeRoom = createFakeRoom(2);
    const selfChannel = createRoomChannel(getChannel(fakeRoom, 0), {
      selfId: "u-self",
    });
    const otherChannel = createRoomChannel(getChannel(fakeRoom, 1), {
      selfId: "u-other",
    });
    const clock = createFakeClock(0);
    const state = makeMatchState();

    const received: unknown[] = [];
    otherChannel.on("stroke", (p) => received.push(p));

    const deps: DrawerDeps = {
      channel: selfChannel,
      clock,
      selfId: "u-self",
      recognize: async () => [],
      getState: () => state,
      getDrawing: () => [],
    };
    const drawer = createDrawerController(deps);

    // Send 5 ops at t=0
    for (let i = 0; i < 5; i++) {
      drawer.onOp(makeCanvasOp(i));
    }

    // Only 1 sent at t=0
    expect(received).toHaveLength(1);

    // After 49 ms, still only 1
    clock.advance(49);
    expect(received).toHaveLength(1);

    // At 50 ms, second op sent
    clock.advance(1);
    expect(received).toHaveLength(2);

    // At 100 ms, third op sent
    clock.advance(50);
    expect(received).toHaveLength(3);

    // At 150 ms, fourth op sent
    clock.advance(50);
    expect(received).toHaveLength(4);

    // At 200 ms, fifth op sent
    clock.advance(50);
    expect(received).toHaveLength(5);

    // None lost, all 5 in order
    expect(received.map((r) => (r as { op: CanvasOp }).op.seq)).toEqual([0, 1, 2, 3, 4]);
  });

  it("guesses go out at most every 250 ms with at most 3 entries", async () => {
    const fakeRoom = createFakeRoom(2);
    const selfChannel = createRoomChannel(getChannel(fakeRoom, 0), {
      selfId: "u-self",
    });
    const otherChannel = createRoomChannel(getChannel(fakeRoom, 1), {
      selfId: "u-other",
    });
    const clock = createFakeClock(0);
    const state = makeMatchState();

    const receivedGuesses: unknown[] = [];
    otherChannel.on("guesses", (p) => receivedGuesses.push(p));

    let currentGuesses: Guess[] = [
      { label: "ghost", confidence: 0.9 },
      { label: "bat", confidence: 0.8 },
      { label: "witch", confidence: 0.7 },
      { label: "skull", confidence: 0.6 },
    ];

    const drawer = createDrawerController({
      channel: selfChannel,
      clock,
      selfId: "u-self",
      recognize: async () => currentGuesses,
      getState: () => state,
      getDrawing: () => [],
    });

    await drawer.tick();
    expect(receivedGuesses).toHaveLength(1);
    const firstPayload = receivedGuesses[0] as { top: Guess[] };
    expect(firstPayload.top).toHaveLength(3);
    expect(firstPayload.top.map((g) => g.label)).toEqual(["ghost", "bat", "witch"]);

    // Advance 100 ms (less than 250 ms gap)
    clock.advance(100);
    await drawer.tick();
    expect(receivedGuesses).toHaveLength(1);

    // Advance remaining 150 ms (total 250 ms)
    clock.advance(150);
    currentGuesses = [{ label: "pumpkin", confidence: 0.95 }];
    await drawer.tick();
    expect(receivedGuesses).toHaveLength(2);
    const secondPayload = receivedGuesses[1] as { top: Guess[] };
    expect(secondPayload.top.map((g) => g.label)).toEqual(["pumpkin"]);
  });

  it("answers after two consecutive reads of the same valid unused label", async () => {
    const fakeRoom = createFakeRoom(2);
    const selfChannel = createRoomChannel(getChannel(fakeRoom, 0), {
      selfId: "u-self",
    });
    const otherChannel = createRoomChannel(getChannel(fakeRoom, 1), {
      selfId: "u-other",
    });
    const clock = createFakeClock(0);
    const state = makeMatchState();

    const answers: unknown[] = [];
    otherChannel.on("answer", (p) => answers.push(p));

    const drawer = createDrawerController({
      channel: selfChannel,
      clock,
      selfId: "u-self",
      recognize: async () => [{ label: "ghost", confidence: 0.8 }],
      getState: () => state,
      getDrawing: () => [],
    });

    // 1st tick: no answer yet
    await drawer.tick();
    expect(answers).toHaveLength(0);

    // 2nd tick: 2 consecutive reads -> answer sent
    clock.advance(250);
    await drawer.tick();
    expect(answers).toHaveLength(1);
    expect(answers[0]).toMatchObject({
      matchId: "match-1",
      turnId: "turn-1",
      label: "ghost",
      confidence: 0.8,
    });
  });

  it("does not answer on one read, nor when the label flips between reads", async () => {
    const fakeRoom = createFakeRoom(2);
    const selfChannel = createRoomChannel(getChannel(fakeRoom, 0), {
      selfId: "u-self",
    });
    const otherChannel = createRoomChannel(getChannel(fakeRoom, 1), {
      selfId: "u-other",
    });
    const clock = createFakeClock(0);
    const state = makeMatchState();

    const answers: unknown[] = [];
    otherChannel.on("answer", (p) => answers.push(p));

    let label = "ghost";
    const drawer = createDrawerController({
      channel: selfChannel,
      clock,
      selfId: "u-self",
      recognize: async () => [{ label, confidence: 0.8 }],
      getState: () => state,
      getDrawing: () => [],
    });

    // Tick 1: "ghost" (count = 1) -> no answer
    await drawer.tick();
    expect(answers).toHaveLength(0);

    // Tick 2: "bat" flips (count resets to 1 for "bat") -> no answer
    clock.advance(250);
    label = "bat";
    await drawer.tick();
    expect(answers).toHaveLength(0);

    // Tick 3: "pumpkin" flips again -> no answer
    clock.advance(250);
    label = "pumpkin";
    await drawer.tick();
    expect(answers).toHaveLength(0);
  });

  it("no answer for a tombstoned top-1, confidence 0.49, or a label outside the theme", async () => {
    const fakeRoom = createFakeRoom(2);
    const selfChannel = createRoomChannel(getChannel(fakeRoom, 0), {
      selfId: "u-self",
    });
    const otherChannel = createRoomChannel(getChannel(fakeRoom, 1), {
      selfId: "u-other",
    });
    const clock = createFakeClock(0);
    const state = makeMatchState({
      tombstones: ["ghost"],
    });

    const answers: unknown[] = [];
    otherChannel.on("answer", (p) => answers.push(p));

    let guess: Guess = { label: "ghost", confidence: 0.9 }; // tombstoned
    const drawer = createDrawerController({
      channel: selfChannel,
      clock,
      selfId: "u-self",
      recognize: async () => [guess],
      getState: () => state,
      getDrawing: () => [],
    });

    // 2 ticks for tombstoned label
    await drawer.tick();
    clock.advance(250);
    await drawer.tick();
    expect(answers).toHaveLength(0);

    // 2 ticks for confidence 0.49
    guess = { label: "bat", confidence: 0.49 };
    clock.advance(250);
    await drawer.tick();
    clock.advance(250);
    await drawer.tick();
    expect(answers).toHaveLength(0);

    // 2 ticks for label outside theme
    guess = { label: "alien", confidence: 0.95 };
    clock.advance(250);
    await drawer.tick();
    clock.advance(250);
    await drawer.tick();
    expect(answers).toHaveLength(0);
  });

  it("never answers for an unrecognised drawing, so the fuse burns", async () => {
    const fakeRoom = createFakeRoom(2);
    const selfChannel = createRoomChannel(getChannel(fakeRoom, 0), {
      selfId: "u-self",
    });
    const otherChannel = createRoomChannel(getChannel(fakeRoom, 1), {
      selfId: "u-other",
    });
    const clock = createFakeClock(0);
    const state = makeMatchState();

    const answers: unknown[] = [];
    otherChannel.on("answer", (p) => answers.push(p));

    const deps: DrawerDeps = {
      channel: selfChannel,
      clock,
      selfId: "u-self",
      recognize: async () => [],
      getState: () => state,
      getDrawing: () => [],
    };
    const drawer = createDrawerController(deps);

    for (let i = 0; i < 5; i++) {
      clock.advance(250);
      await drawer.tick();
    }

    expect(answers).toHaveLength(0);
  });

  it("answers once per turn", async () => {
    const fakeRoom = createFakeRoom(2);
    const selfChannel = createRoomChannel(getChannel(fakeRoom, 0), {
      selfId: "u-self",
    });
    const otherChannel = createRoomChannel(getChannel(fakeRoom, 1), {
      selfId: "u-other",
    });
    const clock = createFakeClock(0);
    const state = makeMatchState();

    const answers: unknown[] = [];
    otherChannel.on("answer", (p) => answers.push(p));

    const drawer = createDrawerController({
      channel: selfChannel,
      clock,
      selfId: "u-self",
      recognize: async () => [{ label: "ghost", confidence: 0.8 }],
      getState: () => state,
      getDrawing: () => [],
    });

    // 1st tick
    await drawer.tick();
    // 2nd tick -> answer 1 sent
    clock.advance(250);
    await drawer.tick();
    expect(answers).toHaveLength(1);

    // 3rd and 4th ticks -> no duplicate answers
    clock.advance(250);
    await drawer.tick();
    clock.advance(250);
    await drawer.tick();
    expect(answers).toHaveLength(1);
  });

  it("a sync_request gets a sync_reply with strokes, state and elapsed fuse", () => {
    const fakeRoom = createFakeRoom(2);
    const selfChannel = createRoomChannel(getChannel(fakeRoom, 0), {
      selfId: "u-self",
    });
    const otherChannel = createRoomChannel(getChannel(fakeRoom, 1), {
      selfId: "u-other",
    });
    const clock = createFakeClock(500);
    const state = makeMatchState();
    const fakeDrawing: Drawing = [
      {
        color: 1,
        size: 2,
        points: [
          [5, 5, 0],
          [10, 10, 1],
        ],
      },
    ];

    const replies: SyncReplyMsg[] = [];
    otherChannel.on("sync_reply", (p) => replies.push(p));

    const drawer = createDrawerController({
      channel: selfChannel,
      clock,
      selfId: "u-self",
      recognize: async () => [],
      getState: () => state,
      getDrawing: () => fakeDrawing,
    });

    clock.advance(1200);
    drawer.onSyncRequest("req-123");

    expect(replies).toHaveLength(1);
    expect(replies[0]).toMatchObject({
      matchId: "match-1",
      requestId: "req-123",
      state,
      turnId: "turn-1",
      fuseElapsedMs: 1200,
      strokes: {
        strokes: fakeDrawing,
        nextSeq: 0,
      },
    });
  });

  it("nextSeq is 0 before any op and the last forwarded op's seq + 1 after ops 0..4", () => {
    const fakeRoom = createFakeRoom(2);
    const selfChannel = createRoomChannel(getChannel(fakeRoom, 0), {
      selfId: "u-self",
    });
    const otherChannel = createRoomChannel(getChannel(fakeRoom, 1), {
      selfId: "u-other",
    });
    const clock = createFakeClock(0);
    const state = makeMatchState();

    const replies: SyncReplyMsg[] = [];
    otherChannel.on("sync_reply", (p) => replies.push(p));

    const deps: DrawerDeps = {
      channel: selfChannel,
      clock,
      selfId: "u-self",
      recognize: async () => [],
      getState: () => state,
      getDrawing: () => [],
    };
    const drawer = createDrawerController(deps);

    // Before any op
    drawer.onSyncRequest("req-0");
    expect(replies).toHaveLength(1);
    const firstReply = replies[0];
    expect(firstReply?.strokes?.nextSeq).toBe(0);

    // Forward ops 0..4
    for (let i = 0; i < 5; i++) {
      drawer.onOp(makeCanvasOp(i));
      clock.advance(50);
    }

    drawer.onSyncRequest("req-1");
    expect(replies).toHaveLength(2);
    const secondReply = replies[1];
    expect(secondReply?.strokes?.nextSeq).toBe(5);
  });

  it("the sync_reply strokes field passes parseSyncStrokes", () => {
    const fakeRoom = createFakeRoom(2);
    const selfChannel = createRoomChannel(getChannel(fakeRoom, 0), {
      selfId: "u-self",
    });
    const otherChannel = createRoomChannel(getChannel(fakeRoom, 1), {
      selfId: "u-other",
    });
    const clock = createFakeClock(0);
    const state = makeMatchState();
    const fakeDrawing: Drawing = [
      {
        color: 0,
        size: 2,
        points: [
          [0, 0, 0],
          [1, 1, 1],
        ],
      },
    ];

    let lastReply: SyncReplyMsg | null = null;
    otherChannel.on("sync_reply", (p) => {
      lastReply = p;
    });

    const drawer = createDrawerController({
      channel: selfChannel,
      clock,
      selfId: "u-self",
      recognize: async () => [],
      getState: () => state,
      getDrawing: () => fakeDrawing,
    });

    drawer.onOp(makeCanvasOp(0));
    drawer.onSyncRequest("req-parse");

    expect(lastReply).not.toBeNull();
    const reply = lastReply as SyncReplyMsg | null;
    const strokesField = reply ? reply.strokes : undefined;
    const parsed = parseSyncStrokes(strokesField);
    expect(parsed).not.toBeNull();
    expect(parsed).toEqual({
      strokes: fakeDrawing,
      nextSeq: 1,
    });
  });

  it("stop clears pending sends", () => {
    const fakeRoom = createFakeRoom(2);
    const selfChannel = createRoomChannel(getChannel(fakeRoom, 0), {
      selfId: "u-self",
    });
    const otherChannel = createRoomChannel(getChannel(fakeRoom, 1), {
      selfId: "u-other",
    });
    const clock = createFakeClock(0);
    const state = makeMatchState();

    const received: unknown[] = [];
    otherChannel.on("stroke", (p) => received.push(p));

    const drawer: DrawerController = createDrawerController({
      channel: selfChannel,
      clock,
      selfId: "u-self",
      recognize: async () => [],
      getState: () => state,
      getDrawing: () => [],
    });

    // Send 3 ops at t=0 (op 0 sent immediately, ops 1 and 2 queued)
    drawer.onOp(makeCanvasOp(0));
    drawer.onOp(makeCanvasOp(1));
    drawer.onOp(makeCanvasOp(2));

    expect(received).toHaveLength(1);

    drawer.stop();

    // Advance clock past the flush timers
    clock.advance(500);

    // No further ops should be sent
    expect(received).toHaveLength(1);
  });

  it("measures fuseElapsedMs from getTurnStartedAt when the turn start was recorded", () => {
    const fakeRoom = createFakeRoom(2);
    const selfChannel = createRoomChannel(getChannel(fakeRoom, 0), {
      selfId: "u-self",
    });
    const otherChannel = createRoomChannel(getChannel(fakeRoom, 1), {
      selfId: "u-other",
    });
    const clock = createFakeClock(0);
    let currentState: MatchState | null = null;

    const replies: SyncReplyMsg[] = [];
    otherChannel.on("sync_reply", (p) => replies.push(p));

    const drawer = createDrawerController({
      channel: selfChannel,
      clock,
      selfId: "u-self",
      recognize: async () => [],
      getState: () => currentState,
      getDrawing: () => [],
      getTurnStartedAt: (turnId) => (turnId === "turn-1" ? 0 : null),
    });

    // Turn starts at t=0, drawer first acts at t=4000
    clock.advance(4000);
    currentState = makeMatchState({ turnId: "turn-1" });
    drawer.onOp(makeCanvasOp(0));

    // Sync request at t=5000 -> fuseElapsedMs: 5000
    clock.advance(1000);
    drawer.onSyncRequest("req-recorded");

    expect(replies).toHaveLength(1);
    expect(replies[0]?.fuseElapsedMs).toBe(5000);
  });

  it("measures fuseElapsedMs from the first observed act on takeover when no start was recorded", () => {
    const fakeRoom = createFakeRoom(2);
    const selfChannel = createRoomChannel(getChannel(fakeRoom, 0), {
      selfId: "u-self",
    });
    const otherChannel = createRoomChannel(getChannel(fakeRoom, 1), {
      selfId: "u-other",
    });
    const clock = createFakeClock(0);
    let currentState: MatchState | null = null;

    const replies: SyncReplyMsg[] = [];
    otherChannel.on("sync_reply", (p) => replies.push(p));

    const drawer = createDrawerController({
      channel: selfChannel,
      clock,
      selfId: "u-self",
      recognize: async () => [],
      getState: () => currentState,
      getDrawing: () => [],
      getTurnStartedAt: () => null,
    });

    // Takeover with no recorded start: first act at t=4000
    clock.advance(4000);
    currentState = makeMatchState({ turnId: "turn-takeover" });
    drawer.onOp(makeCanvasOp(0));

    // Sync request at t=5000 -> fuseElapsedMs: 1000
    clock.advance(1000);
    drawer.onSyncRequest("req-takeover");

    expect(replies).toHaveLength(1);
    expect(replies[0]?.fuseElapsedMs).toBe(1000);
  });

  it("caps pendingOps at MAX_PENDING_OPS and keeps only the newest op on overflow", () => {
    const fakeRoom = createFakeRoom(2);
    const selfChannel = createRoomChannel(getChannel(fakeRoom, 0), {
      selfId: "u-self",
    });
    const otherChannel = createRoomChannel(getChannel(fakeRoom, 1), {
      selfId: "u-other",
    });
    const clock = createFakeClock(0);
    const state = makeMatchState();

    const received: { op: CanvasOp }[] = [];
    otherChannel.on("stroke", (p) => received.push(p));

    const drawer = createDrawerController({
      channel: selfChannel,
      clock,
      selfId: "u-self",
      recognize: async () => [],
      getState: () => state,
      getDrawing: () => [],
    });

    // First op passes the stroke gate immediately at t=0
    drawer.onOp(makeCanvasOp(0));
    expect(received).toHaveLength(1);

    // Push MAX_PENDING_OPS + 1 ops while the stroke gate is closed
    for (let i = 1; i <= MAX_PENDING_OPS + 1; i++) {
      drawer.onOp(makeCanvasOp(i));
    }

    // Flushing sends only the newest op (seq = MAX_PENDING_OPS + 1)
    clock.advance(50);
    expect(received).toHaveLength(2);
    expect(received[1]?.op.seq).toBe(MAX_PENDING_OPS + 1);

    // No further ops remain in the queue
    clock.advance(500);
    expect(received).toHaveLength(2);
  });
});
