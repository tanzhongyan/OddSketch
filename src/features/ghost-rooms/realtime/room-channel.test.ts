import { describe, expect, it } from "vitest";
import type { ChannelLike, ChannelStatus } from "./channel";
import { createRoomChannel } from "./room-channel";

function createMockChannel(): ChannelLike & {
  sent: { event: string; payload: unknown }[];
  broadcastCbs: Map<string, (payload: unknown) => void>;
  presenceCb: ((state: Record<string, unknown[]>) => void) | null;
  subscribedStatus: ChannelStatus | null;
  unsubscribed: boolean;
  tracked: unknown[];
} {
  const sent: { event: string; payload: unknown }[] = [];
  const broadcastCbs = new Map<string, (payload: unknown) => void>();
  let presenceCb: ((state: Record<string, unknown[]>) => void) | null = null;
  let subscribedStatus: ChannelStatus | null = null;
  let unsubscribed = false;
  const tracked: unknown[] = [];

  return {
    sent,
    broadcastCbs,
    get presenceCb() {
      return presenceCb;
    },
    get subscribedStatus() {
      return subscribedStatus;
    },
    get unsubscribed() {
      return unsubscribed;
    },
    tracked,
    send(event: string, payload: unknown) {
      sent.push({ event, payload });
    },
    onBroadcast(event: string, cb: (payload: unknown) => void) {
      broadcastCbs.set(event, cb);
    },
    onPresence(cb: (state: Record<string, unknown[]>) => void) {
      presenceCb = cb;
    },
    track(meta: unknown) {
      tracked.push(meta);
    },
    subscribe(cb: (status: ChannelStatus) => void) {
      subscribedStatus = "SUBSCRIBED";
      cb("SUBSCRIBED");
    },
    unsubscribe() {
      unsubscribed = true;
    },
  };
}

describe("room-channel", () => {
  it("send adds v 1 and from", () => {
    const mock = createMockChannel();
    const room = createRoomChannel(mock, { selfId: "user-123" });

    room.send("chat", {
      matchId: "m1",
      id: "c1",
      handle: "GhostPlayer",
      text: "hello world",
    });

    expect(mock.sent).toHaveLength(1);
    expect(mock.sent[0]).toEqual({
      event: "chat",
      payload: {
        v: 1,
        from: "user-123",
        matchId: "m1",
        id: "c1",
        handle: "GhostPlayer",
        text: "hello world",
      },
    });
  });

  it("a payload that fails its schema never reaches the callback and nothing throws", () => {
    const mock = createMockChannel();
    const room = createRoomChannel(mock, { selfId: "user-123" });

    const received: unknown[] = [];
    room.on("chat", (msg) => {
      received.push(msg);
      // Callback throwing error must not crash the channel
      throw new Error("listener exploded");
    });

    const broadcast = mock.broadcastCbs.get("chat");
    expect(broadcast).toBeDefined();

    // Invalid: text is empty string (chat requires min 1)
    expect(() => {
      broadcast?.({
        v: 1,
        from: "user-456",
        matchId: "m1",
        id: "c2",
        handle: "Ghost",
        text: "",
      });
    }).not.toThrow();

    expect(received).toHaveLength(0);

    // Valid: callback receives it, throws, but channel does not throw
    expect(() => {
      broadcast?.({
        v: 1,
        from: "user-456",
        matchId: "m1",
        id: "c3",
        handle: "Ghost",
        text: "fine message",
      });
    }).not.toThrow();

    expect(received).toHaveLength(1);
  });

  it("a 9 KB chat is dropped and a sync_reply of 100 KB gets through", () => {
    const mock = createMockChannel();
    const room = createRoomChannel(mock, { selfId: "user-123" });

    const receivedChat: unknown[] = [];
    const receivedSyncReply: unknown[] = [];

    room.on("chat", (msg) => receivedChat.push(msg));
    room.on("sync_reply", (msg) => receivedSyncReply.push(msg));

    const chatBroadcast = mock.broadcastCbs.get("chat");
    const syncReplyBroadcast = mock.broadcastCbs.get("sync_reply");

    // 9 KB chat (> 8192 cap)
    chatBroadcast?.({
      v: 1,
      from: "user-456",
      matchId: "m1",
      id: "c1",
      handle: "Player",
      text: "x".repeat(9000),
    });
    expect(receivedChat).toHaveLength(0);

    // Valid 100 KB sync_reply (< 143360 cap)
    const validState = {
      matchId: "m1",
      settings: {
        category: { mode: "rotating" },
        startFuseS: 15,
        fuseShrinkS: 1,
        lives: 2,
        regainLifeAt: 300,
        maxPoints: null,
        visibility: "public",
        maxPlayers: 8,
      },
      hostId: "user-456",
      order: ["user-456"],
      players: {
        "user-456": {
          id: "user-456",
          lives: 2,
          points: 0,
          answers: 0,
          out: false,
        },
      },
      lap: 0,
      turnNo: 1,
      turnId: "t1",
      holderId: "user-456",
      theme: {
        id: "animals",
        prompt: "Draw animals",
        classes: ["cat", "dog", "bear", "lion", "tiger"],
      },
      themeSeed: 1234,
      tombstones: [],
      phase: "playing",
    };

    // Build ~100 KB points list for a stroke
    // Each point [x, y, t] is ~15 chars, ~7000 points is ~100 KB
    const points: [number, number, number][] = [];
    for (let i = 0; i < 7000; i++) {
      points.push([i % 300, (i * 2) % 200, i * 10]);
    }
    const strokes = [
      {
        color: 1,
        size: 2,
        points,
      },
    ];

    const syncReplyPayload = {
      v: 1,
      from: "user-456",
      matchId: "m1",
      requestId: "req-1",
      state: validState,
      turnId: "t1",
      fuseElapsedMs: 1500,
      strokes: {
        strokes,
        nextSeq: 5,
      },
    };

    const size = new TextEncoder().encode(JSON.stringify(syncReplyPayload)).length;
    expect(size).toBeGreaterThan(90000);
    expect(size).toBeLessThan(143360);

    syncReplyBroadcast?.(syncReplyPayload);
    expect(receivedSyncReply).toHaveLength(1);
  });

  it("presence entries that fail the schema are left out", () => {
    const mock = createMockChannel();
    const room = createRoomChannel(mock, { selfId: "user-123" });

    let latestPresence: Record<string, unknown> = {};
    room.onPresence((state) => {
      latestPresence = state;
    });

    const validMeta1 = {
      handle: "Alice",
      character: "ghost-1",
      lives: 2,
      ready: true,
      joinedAt: 1000,
    };

    const validMeta2Updated = {
      handle: "AliceUpdated",
      character: "ghost-1",
      lives: 2,
      ready: true,
      joinedAt: 1000,
    };

    const validMetaBob = {
      handle: "Bob",
      character: "ghost-2",
      lives: 3,
      ready: false,
      joinedAt: 1100,
    };

    const malformedMeta = {
      handle: 12345, // invalid type
      character: "ghost-x",
    };

    // raw presence state from Supabase Realtime
    mock.presenceCb?.({
      "user-alice": [validMeta1, validMeta2Updated], // several metas, last wins
      "user-bob": [validMetaBob],
      "user-bad": [malformedMeta], // fails schema -> left out
    });

    expect(latestPresence).toEqual({
      "user-alice": validMeta2Updated,
      "user-bob": validMetaBob,
    });
    expect(latestPresence["user-bad"]).toBeUndefined();
  });

  it("delegates track, subscribe, and leave properly", () => {
    const mock = createMockChannel();
    const room = createRoomChannel(mock, { selfId: "user-123" });

    const meta = {
      handle: "Alice",
      character: "ghost-1",
      lives: 2,
      ready: true,
      joinedAt: 1000,
    };

    room.track(meta);
    expect(mock.tracked).toContainEqual(meta);

    let statusReceived = "";
    room.subscribe((s) => {
      statusReceived = s;
    });
    expect(statusReceived).toBe("SUBSCRIBED");

    expect(mock.unsubscribed).toBe(false);
    room.leave();
    expect(mock.unsubscribed).toBe(true);
  });

  it("calls onDrop with the event name on malformed broadcast and does not call listener; malformed presence does not call onDrop", () => {
    const mock = createMockChannel();
    const dropped: string[] = [];
    const room = createRoomChannel(mock, {
      selfId: "user-123",
      onDrop: (event) => dropped.push(event),
    });

    const received: unknown[] = [];
    room.on("chat", (msg) => received.push(msg));
    room.onPresence(() => {});

    const broadcast = mock.broadcastCbs.get("chat");
    broadcast?.({
      v: 1,
      from: "user-456",
      matchId: "m1",
      id: "c2",
      handle: "Ghost",
      text: "",
    });

    expect(received).toHaveLength(0);
    expect(dropped).toEqual(["chat"]);

    mock.presenceCb?.({
      "user-bad": [{ handle: 12345, character: "ghost-x" }],
    });

    expect(dropped).toEqual(["chat"]);
  });
});
