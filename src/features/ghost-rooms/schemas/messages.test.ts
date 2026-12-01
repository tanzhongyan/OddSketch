import { defaultSettings } from "@repo/shared/contract";
import { describe, expect, it } from "vitest";
import {
  EVENT_NAMES,
  guessSchema,
  MAX_MESSAGE_BYTES,
  MAX_SYNC_REPLY_BYTES,
  matchStateSchema,
  parseMessage,
  parsePresence,
  parseRoomCard,
  payloadSchemas,
} from "./messages";

const env = { v: 1, from: "p1", matchId: "m1" };

const theme = {
  id: "farm",
  prompt: "Down on the farm",
  classes: ["cat", "dog", "cow", "pig", "hen"],
};
const player = { id: "p1", lives: 2, points: 0, answers: 0, out: false };
const snapshot = {
  matchId: "m1",
  settings: defaultSettings(),
  hostId: "p1",
  order: ["p1", "p2"],
  players: { p1: player, p2: { ...player, id: "p2" } },
  lap: 0,
  turnNo: 1,
  turnId: "t1",
  holderId: "p1",
  theme,
  themeSeed: 7,
  tombstones: [],
  phase: "playing",
};

// Builds a payload whose JSON text is exactly `target` bytes, by padding one string field.
function withSize(make: (pad: string) => unknown, target: number): unknown {
  const base = new TextEncoder().encode(JSON.stringify(make(""))).length;
  return make("x".repeat(target - base));
}

describe("parseMessage", () => {
  it.each([null, [], "x", 3, {}, { v: 2 }])("drops %j without throwing", (raw) => {
    expect(parseMessage("chat", raw)).toBeNull();
  });

  it("a chat of 141 characters fails and 140 passes", () => {
    const chat = (text: string) => ({ ...env, id: "c1", handle: "Ann", text });
    expect(parseMessage("chat", chat("a".repeat(141)))).toBeNull();
    expect(parseMessage("chat", chat("a".repeat(140)))).not.toBeNull();
  });

  it("guesses with 4 entries fails", () => {
    const guess = { label: "cat", confidence: 0.4 };
    const guesses = (top: unknown[]) => ({ ...env, turnId: "t1", top });
    expect(parseMessage("guesses", guesses([guess, guess, guess, guess]))).toBeNull();
    expect(parseMessage("guesses", guesses([guess, guess, guess]))).not.toBeNull();
  });

  it("a payload of exactly 8192 bytes parses and 8193 bytes is dropped", () => {
    const chat = (pad: string) => ({ ...env, id: pad, handle: "Ann", text: "hi" });
    expect(MAX_MESSAGE_BYTES).toBe(8192);
    expect(parseMessage("chat", withSize(chat, 8192))).not.toBeNull();
    expect(parseMessage("chat", withSize(chat, 8193))).toBeNull();
  });

  it("sync_reply is allowed up to 143360 bytes and dropped above", () => {
    expect(MAX_SYNC_REPLY_BYTES).toBe(143360);
    const reply = (pad: string) => ({
      ...env,
      requestId: pad,
      state: snapshot,
      turnId: "t1",
      fuseElapsedMs: 0,
    });
    expect(parseMessage("sync_reply", withSize(reply, 143360))).not.toBeNull();
    expect(parseMessage("sync_reply", withSize(reply, 143361))).toBeNull();
  });

  it("sync_reply accepts strokes { strokes, nextSeq } or no strokes, and drops strokes { strokes, seq }", () => {
    const reply = { ...env, requestId: "r1", state: snapshot, turnId: "t1", fuseElapsedMs: 0 };
    expect(parseMessage("sync_reply", reply)).not.toBeNull();
    expect(
      parseMessage("sync_reply", { ...reply, strokes: { strokes: [], nextSeq: 4 } }),
    ).not.toBeNull();
    expect(parseMessage("sync_reply", { ...reply, strokes: { strokes: [], seq: 4 } })).toBeNull();
  });

  it("a non-sync event of 9 KB is dropped even though sync_reply allows more", () => {
    const chat = (pad: string) => ({ ...env, id: pad, handle: "Ann", text: "hi" });
    expect(parseMessage("chat", withSize(chat, 9 * 1024))).toBeNull();
    const reply = (pad: string) => ({
      ...env,
      requestId: pad,
      state: snapshot,
      turnId: "t1",
      fuseElapsedMs: 0,
    });
    expect(parseMessage("sync_reply", withSize(reply, 9 * 1024))).not.toBeNull();
  });
});

describe("schema surface", () => {
  it("has one payload schema per event name", () => {
    expect(Object.keys(payloadSchemas).sort()).toEqual([...EVENT_NAMES].sort());
  });

  it("matchStateSchema accepts a valid snapshot", () => {
    expect(matchStateSchema.safeParse(snapshot).success).toBe(true);
  });

  it("guessSchema bounds confidence to 0..1", () => {
    expect(guessSchema.safeParse({ label: "cat", confidence: 0.5 }).success).toBe(true);
    expect(guessSchema.safeParse({ label: "cat", confidence: 1.5 }).success).toBe(false);
  });

  it.each([null, 42, "x", {}])("parsePresence and parseRoomCard return null for %j", (raw) => {
    expect(parsePresence(raw)).toBeNull();
    expect(parseRoomCard(raw)).toBeNull();
  });
});
