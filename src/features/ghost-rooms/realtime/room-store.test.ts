import type {
  ChannelStatus,
  ClientMessage,
  RoomChannel,
  ServerMessage,
} from "@repo/shared/contract";
import {
  GUESS_BROADCAST_MS,
  RENAME_MIN_INTERVAL_MS,
  STROKE_BATCH_MS,
  STROKE_OPS_MAX,
  SYNC_MIN_INTERVAL_MS,
} from "@repo/shared/contract";
import { describe, expect, it } from "vitest";
import { createFakeClock } from "../testing/fake-clock";
import { helloFor, ids, makeSnapshot, makeTurn } from "../testing/room-fixtures";
import { acquireRoomStore, createRoomStore } from "./room-store";

function fakeChannel(now: () => number = () => 0) {
  const sent: ClientMessage[] = [];
  const at: number[] = [];
  const msgs = new Set<(m: ServerMessage) => void>();
  const stats = new Set<(s: ChannelStatus) => void>();
  let closed = 0;
  const channel: RoomChannel = {
    send: (m) => {
      sent.push(m);
      at.push(now());
    },
    onMessage: (l) => {
      msgs.add(l);
      return () => msgs.delete(l);
    },
    onStatus: (l) => {
      stats.add(l);
      return () => stats.delete(l);
    },
    close: () => void closed++,
  };
  return {
    channel,
    sent,
    at,
    push: (m: ServerMessage) => {
      for (const l of msgs) l(m);
    },
    status: (s: ChannelStatus) => {
      for (const l of stats) l(s);
    },
    closed: () => closed,
  };
}

function playing() {
  const clock = createFakeClock(1000);
  const ch = fakeChannel(clock.now);
  const store = createRoomStore(ch.channel, clock);
  ch.push(helloFor(ids.u1));
  ch.push({ type: "snapshot", ...makeSnapshot() });
  ch.push({ type: "turn_start", ...makeTurn() });
  return { clock, ch, store };
}

const op = (seq: number) => ({ op: "end", seq }) as const;

describe("createRoomStore", () => {
  it("batches ops into one stroke message per interval", () => {
    const { clock, ch, store } = playing();
    store.pushOp(op(0));
    store.pushOp(op(1));
    expect(ch.sent).toHaveLength(0);
    clock.advance(STROKE_BATCH_MS);
    expect(ch.sent).toEqual([{ type: "stroke", turnId: "t1", seq: 0, ops: [op(0), op(1)] }]);
  });

  it("throttles guesses and sends the latest one", () => {
    const { clock, ch, store } = playing();
    store.setGuess({ label: "cat", confidence: 0.3 });
    store.setGuess({ label: "dog", confidence: 0.3 });
    store.setGuess({ label: "owl", confidence: 0.3 });
    expect(ch.sent.map((m) => m.type)).toEqual(["guess"]);
    clock.advance(GUESS_BROADCAST_MS);
    expect(ch.sent).toHaveLength(2);
    expect(ch.sent[1]).toMatchObject({ type: "guess", label: "owl" });
  });

  it("sends a cleared guess at once and not twice", () => {
    const { ch, store } = playing();
    store.setGuess({ label: "cat", confidence: 0.3 });
    store.setGuess(null);
    store.setGuess(null);
    expect(ch.sent.at(-1)).toEqual({ type: "guess", turnId: "t1", cleared: true });
    expect(ch.sent).toHaveLength(2);
  });

  it("limits chat to one message per interval", () => {
    const { clock, store } = playing();
    expect(store.chat("hi")).toBe(true);
    expect(store.chat("again")).toBe(false);
    clock.advance(1000);
    expect(store.chat("again")).toBe(true);
    expect(store.chat("   ")).toBe(false);
  });

  it("sends a rename at once and holds a quick second one until the server would take it", () => {
    const { clock, ch, store } = playing();
    const renames = () => ch.sent.filter((m) => m.type === "rename");
    store.rename("Moody Teapot");
    expect(renames()).toEqual([{ type: "rename", handle: "Moody Teapot" }]);
    clock.advance(1000);
    store.rename("Moody Kettle");
    store.rename("Moody Spoon");
    expect(renames()).toHaveLength(1);
    clock.advance(RENAME_MIN_INTERVAL_MS - 1000);
    expect(renames()).toEqual([
      { type: "rename", handle: "Moody Teapot" },
      { type: "rename", handle: "Moody Spoon" },
    ]);
  });

  it("drops a queued rename once a match starts and says the room kept the old name", () => {
    const clock = createFakeClock(1000);
    const ch = fakeChannel(clock.now);
    const store = createRoomStore(ch.channel, clock);
    ch.status("open");
    ch.push(helloFor(ids.u1));
    ch.push({ type: "snapshot", ...makeSnapshot({ phase: "lobby", turn: null }) });
    store.rename("Moody Teapot");
    store.rename("Moody Kettle");
    ch.push({ type: "turn_start", ...makeTurn() });
    clock.advance(RENAME_MIN_INTERVAL_MS);
    expect(ch.sent.filter((m) => m.type === "rename")).toHaveLength(1);
    expect(store.getSnapshot().renameRefusal).toMatchObject({ code: "rename_locked" });
  });

  it("drops a queued rename when the socket stops being open, with no refusal", () => {
    const clock = createFakeClock(1000);
    const ch = fakeChannel(clock.now);
    const store = createRoomStore(ch.channel, clock);
    ch.status("open");
    ch.push(helloFor(ids.u1));
    ch.push({ type: "snapshot", ...makeSnapshot({ phase: "lobby", turn: null }) });
    store.rename("Moody Teapot");
    store.rename("Moody Kettle");
    ch.status("reconnecting");
    clock.advance(RENAME_MIN_INTERVAL_MS);
    expect(ch.sent.filter((m) => m.type === "rename")).toHaveLength(1);
    expect(store.getSnapshot().renameRefusal).toBeNull();
  });

  it("asks for a sync once on a stroke gap", () => {
    const { ch } = playing();
    const gap: ServerMessage = { type: "stroke", turnId: "t1", seq: 3, ops: [op(3)] };
    ch.push(gap);
    ch.push(gap);
    expect(ch.sent.filter((m) => m.type === "sync_request")).toHaveLength(1);
  });

  it("asks again every 2 seconds while a sync is still pending", () => {
    const { clock, ch } = playing();
    ch.push({ type: "stroke", turnId: "t1", seq: 3, ops: [op(3)] });
    const requests = () => ch.sent.filter((m) => m.type === "sync_request").length;
    expect(requests()).toBe(1);
    clock.advance(SYNC_MIN_INTERVAL_MS);
    // The server drops a request under 2 s after the last one, so the retry waits a little longer.
    expect(requests()).toBe(1);
    clock.advance(250);
    expect(requests()).toBe(2);
    ch.push({ type: "snapshot", ...makeSnapshot() });
    clock.advance(SYNC_MIN_INTERVAL_MS * 3);
    expect(requests()).toBe(2);
  });

  it("resends the whole drawing once when the holder's socket reopens", () => {
    const { clock, ch, store } = playing();
    store.pushOp(op(0));
    store.pushOp(op(1));
    clock.advance(STROKE_BATCH_MS);
    ch.status("reconnecting");
    store.pushOp(op(2));
    clock.advance(STROKE_BATCH_MS);
    ch.sent.length = 0;
    ch.status("open");
    expect(ch.sent).toEqual([{ type: "stroke", turnId: "t1", seq: 0, ops: [op(0), op(1), op(2)] }]);
  });

  it("resends the drawing when the same turn starts again after a room restart", () => {
    const { ch, store } = playing();
    store.pushOp(op(0));
    ch.sent.length = 0;
    ch.push({ type: "turn_start", ...makeTurn() });
    expect(ch.sent.map((m) => m.type)).toEqual(["stroke"]);
    ch.sent.length = 0;
    ch.push({ type: "turn_start", ...makeTurn({ turnId: "t2" }) });
    ch.status("reconnecting");
    ch.status("open");
    expect(ch.sent).toEqual([]);
  });

  it("does not resend when the player is not the holder", () => {
    const { ch, store } = playing();
    ch.push({ type: "turn_start", ...makeTurn({ holderId: ids.u2 }) });
    store.pushOp(op(0));
    ch.sent.length = 0;
    ch.status("reconnecting");
    ch.status("open");
    expect(ch.sent).toEqual([]);
  });

  it("paces a long resend so it stays under the per-second message cap", () => {
    const { clock, ch, store } = playing();
    const total = STROKE_OPS_MAX * 25;
    for (let i = 0; i < total; i++) store.pushOp(op(i));
    clock.advance(STROKE_BATCH_MS + 1000);
    ch.sent.length = 0;
    ch.status("reconnecting");
    ch.status("open");
    expect(ch.sent).toHaveLength(20);
    clock.advance(1000);
    expect(ch.sent).toHaveLength(25);
    expect(ch.sent.flatMap((m) => (m.type === "stroke" ? m.ops : []))).toHaveLength(total);
  });

  const strokeSeqs = (sent: ClientMessage[]) =>
    sent.flatMap((m) => (m.type === "stroke" ? m.ops.map((o) => o.seq) : []));

  it("keeps resend frames, guesses and chat under 30 messages in any 1000 ms span", () => {
    const { clock, ch, store } = playing();
    for (let i = 0; i < STROKE_OPS_MAX * 60; i++) store.pushOp(op(i));
    clock.advance(STROKE_BATCH_MS);
    ch.sent.length = 0;
    ch.at.length = 0;
    ch.status("reconnecting");
    ch.status("open");
    for (let t = 0; t < 6000; t += 50) {
      if (t % 500 === 0) store.setGuess({ label: `g${t}`, confidence: 0.2 });
      if (t % 1000 === 0) store.chat(`hi ${t}`);
      store.pushOp(op(100000 + t));
      clock.advance(50);
    }
    expect(ch.at.length).toBeGreaterThan(40);
    for (const start of ch.at) {
      const inSpan = ch.at.filter((x) => x >= start && x < start + 1000).length;
      expect(inSpan).toBeLessThanOrEqual(30);
    }
  });

  it("sends a long resend and live ops in strictly increasing seq order", () => {
    const { clock, ch, store } = playing();
    for (let i = 0; i < 1000; i++) store.pushOp(op(i));
    clock.advance(STROKE_BATCH_MS);
    ch.sent.length = 0;
    ch.status("reconnecting");
    ch.status("open");
    store.pushOp(op(1000));
    clock.advance(STROKE_BATCH_MS);
    store.pushOp(op(1001));
    clock.advance(5000);
    const seqs = strokeSeqs(ch.sent);
    expect(seqs).toEqual(Array.from({ length: 1002 }, (_, i) => i));
  });

  it("stops a resend when the turn changes", () => {
    const { clock, ch, store } = playing();
    for (let i = 0; i < 1000; i++) store.pushOp(op(i));
    clock.advance(STROKE_BATCH_MS);
    ch.status("reconnecting");
    ch.status("open");
    ch.push({ type: "turn_start", ...makeTurn({ turnId: "t2" }) });
    ch.sent.length = 0;
    store.pushOp(op(5000));
    clock.advance(5000);
    const strokes = ch.sent.filter((m) => m.type === "stroke");
    expect(strokes.map((m) => m.turnId)).toEqual(["t2"]);
    expect(strokeSeqs(ch.sent)).toEqual([5000]);
  });

  it("submits for the running turn and reports changes to subscribers", () => {
    const { ch, store } = playing();
    let calls = 0;
    store.subscribe(() => calls++);
    store.submit({ label: "cat", confidence: 0.5 });
    expect(ch.sent.at(-1)).toEqual({ type: "submit", turnId: "t1", label: "cat", confidence: 0.5 });
    ch.push({ type: "submit_rejected", turnId: "t1", reason: "off_theme" });
    expect(calls).toBe(1);
  });

  it("sends power_up with the current turn id and proof", () => {
    const { ch, store } = playing();
    store.sendPowerUp("mock:peek");
    expect(ch.sent.at(-1)).toEqual({ type: "power_up", turnId: "t1", proof: "mock:peek" });
  });
});

describe("acquireRoomStore", () => {
  it("shares one store per code and closes it after the last release", async () => {
    const ch = fakeChannel();
    let created = 0;
    const make = () => {
      created++;
      return createRoomStore(ch.channel, createFakeClock());
    };
    const a = acquireRoomStore("ABCD", make);
    const b = acquireRoomStore("ABCD", make);
    expect(a.store).toBe(b.store);
    expect(created).toBe(1);
    a.release();
    a.release();
    b.release();
    await new Promise((r) => setTimeout(r, 5));
    expect(ch.closed()).toBe(1);
    acquireRoomStore("ABCD", make).release();
    expect(created).toBe(2);
  });
});

describe("leave", () => {
  it("sends leave, then closes the channel so the socket does not reconnect", () => {
    const clock = createFakeClock(1000);
    const ch = fakeChannel(clock.now);
    const store = createRoomStore(ch.channel, clock);
    store.leave();
    expect(ch.sent).toEqual([{ type: "leave" }]);
    expect(ch.closed()).toBe(1);
  });
});
