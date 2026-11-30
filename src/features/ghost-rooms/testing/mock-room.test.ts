import { TURN_PAUSE_MS } from "@repo/shared/contract";
import { describe, expect, it } from "vitest";
import type { ClientMessage, ServerMessage } from "../room-protocol";
import { createFakeClock } from "./fake-clock";
import { createMockRoom } from "./mock-room";
import { makeSettings } from "./room-fixtures";

function setup(settings = makeSettings({ startingLives: 1, fuseSeconds: 8 })) {
  const clock = createFakeClock();
  const room = createMockRoom({ code: "ABCD", clock, settings });
  const got: Record<string, ServerMessage[]> = { a: [], b: [] };
  const conn = (id: string) => ({ id, send: (m: ServerMessage) => void got[id]?.push(m) });
  room.join(conn("a"), "Ada");
  const send = (id: string, m: ClientMessage) => room.receive(id, m);
  const types = (id: string) => got[id]?.map((m) => m.type) ?? [];
  const last = <T extends ServerMessage["type"]>(id: string, type: T) =>
    got[id]?.filter((m) => m.type === type).at(-1) as Extract<ServerMessage, { type: T }>;
  return { clock, room, got, conn, send, types, last };
}

describe("createMockRoom", () => {
  it("greets a joiner with hello and a lobby snapshot and adds a bot", () => {
    const t = setup();
    expect(t.types("a").slice(0, 2)).toEqual(["hello", "snapshot"]);
    expect(t.last("a", "presence").players.map((p) => p.handle)).toEqual(["Ada", "Bix"]);
    expect(t.room.card()).toMatchObject({ code: "ABCD", playerCount: 2, phase: "lobby" });
  });

  it("only the host starts", () => {
    const t = setup();
    t.room.join(t.conn("b"), "Bo");
    t.send("b", { type: "start" });
    expect(t.last("b", "error").code).toBe("not_host");
  });

  it("rejects an off-theme submit, then accepts a class and passes the turn", () => {
    const t = setup();
    t.send("a", { type: "start" });
    const turn = t.last("a", "turn_start");
    expect(turn.holderId).toBe("a");
    t.send("a", { type: "submit", turnId: turn.turnId, label: "banana", confidence: 0.9 });
    expect(t.types("a").at(-1)).toBe("submit_rejected");
    t.send("a", { type: "submit", turnId: turn.turnId, label: "cat", confidence: 0.05 });
    expect(t.types("a").at(-1)).toBe("submit_rejected");
    t.send("a", { type: "submit", turnId: turn.turnId, label: "cat", confidence: 0.6 });
    const result = t.last("a", "turn_result");
    expect(result).toMatchObject({ outcome: "confirmed", tombstone: "cat" });
    expect(result.points.a).toBeGreaterThanOrEqual(100);
    t.clock.advance(TURN_PAUSE_MS);
    expect(t.last("a", "turn_start").holderId).toBe("bot-bix");
  });

  it("burns the turn when the fuse ends, then ends the match at zero hearts", () => {
    const t = setup();
    t.send("a", { type: "start" });
    t.clock.advance(8000);
    expect(t.last("a", "turn_result")).toMatchObject({ outcome: "timed_out", hearts: { a: 0 } });
    t.clock.advance(TURN_PAUSE_MS);
    expect(t.last("a", "match_end").winnerId).toBe("bot-bix");
    t.clock.advance(300);
    expect(t.last("a", "match_credited").credited).toEqual({ a: 0 });
  });

  it("relays strokes and guesses from the holder only, and chat to everyone", () => {
    const t = setup();
    t.room.join(t.conn("b"), "Bo");
    t.send("b", { type: "ready", ready: true });
    t.send("a", { type: "start" });
    const id = t.last("a", "turn_start").turnId;
    t.send("a", { type: "stroke", turnId: id, seq: 0, ops: [{ op: "end", seq: 0 }] });
    t.send("b", { type: "stroke", turnId: id, seq: 0, ops: [{ op: "end", seq: 0 }] });
    t.send("a", { type: "guess", turnId: id, label: "cat", confidence: 0.3 });
    expect(t.types("b").filter((x) => x === "stroke")).toHaveLength(1);
    expect(t.types("b")).toContain("guess");
    expect(t.types("a")).not.toContain("stroke");
    t.send("b", { type: "chat", text: "hi" });
    expect(t.last("a", "chat")).toMatchObject({ handle: "Bo", text: "hi" });
  });

  it("locks settings during a match and validates them in the lobby", () => {
    const t = setup();
    t.send("a", {
      type: "settings",
      settings: { ...makeSettings(), maxPlayers: 8, fuseSeconds: 99 },
    });
    expect(t.last("a", "error").code).toBe("invalid_settings");
    t.send("a", { type: "settings", settings: makeSettings({ chatEnabled: false }) });
    expect(t.last("a", "settings").settings.chatEnabled).toBe(false);
    t.send("a", { type: "start" });
    t.send("a", { type: "settings", settings: makeSettings() });
    expect(t.last("a", "error").code).toBe("settings_locked");
  });

  it("hands the host role to the next human when the host leaves", () => {
    const t = setup();
    t.room.join(t.conn("b"), "Bo");
    t.room.leave("a");
    expect(t.last("b", "presence").hostId).toBe("b");
  });
});
