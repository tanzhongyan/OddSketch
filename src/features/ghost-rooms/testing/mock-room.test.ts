import {
  type ClientMessage,
  createProofKey,
  type LobbyCard,
  purchaseProofFixture,
  type ServerMessage,
  TURN_PAUSE_MS,
} from "@repo/shared/contract";
import { describe, expect, it, vi } from "vitest";
import { createFakeClock } from "./fake-clock";
import { createMockRoom } from "./mock-room";
import { ids, makeSettings } from "./room-fixtures";

const BOT = "b0b0b0b0-0000-4000-8000-00000000b0b0";

async function setup(over = makeSettings({ startingLives: 1, fuseSeconds: 8 })) {
  const clock = createFakeClock(1000);
  const cards: (LobbyCard | null)[] = [];
  const room = createMockRoom({
    code: "ABCD",
    clock,
    settings: over,
    hostId: ids.u1,
    name: null,
    lobby: {
      reserve: () => "Creaky Attic",
      update: (_code, card) => cards.push(card),
      hide: () => cards.push(null),
    },
    proofKey: await createProofKey(purchaseProofFixture.secret),
    random: () => 0,
  });
  const got: Record<string, ServerMessage[]> = {};
  const closed: Record<string, number> = {};
  const join = (conn: string, id: string, handle = conn) => {
    got[conn] = [];
    room.join(
      {
        id: conn,
        send: (m) => void got[conn]?.push(m),
        close: (code) => {
          closed[conn] = code;
        },
      },
      { id, handle, linked: true },
    );
  };
  const send = (conn: string, m: ClientMessage) => room.receive(conn, JSON.stringify(m));
  const last = <T extends ServerMessage["type"]>(conn: string, type: T) =>
    got[conn]?.filter((m) => m.type === type).at(-1) as Extract<ServerMessage, { type: T }>;
  join("a", ids.u1, "Ada");
  return { clock, room, got, closed, cards, join, send, last };
}

describe("createMockRoom", () => {
  it("greets a joiner with hello and a snapshot and seats the bot", async () => {
    const t = await setup();
    expect(t.got.a?.slice(0, 2).map((m) => m.type)).toEqual(["hello", "snapshot"]);
    expect(t.last("a", "presence").players.map((p) => p.handle)).toEqual(["Ada", "Bix"]);
    expect(t.last("a", "presence").players.find((p) => p.id === BOT)?.ready).toBe(true);
  });

  it("runs the room machine: a rejected submit, an accepted one, then the bot's turn", async () => {
    const t = await setup(makeSettings({ fuseSeconds: 8 }));
    t.send("a", { type: "start" });
    const turn = t.last("a", "turn_start");
    expect(turn.holderId).toBe(ids.u1);
    t.send("a", { type: "submit", turnId: turn.turnId, label: "banana", confidence: 0.9 });
    expect(t.last("a", "submit_rejected").reason).toBe("off_theme");
    t.send("a", { type: "submit", turnId: turn.turnId, label: "broom", confidence: 0 });
    expect(t.last("a", "turn_result")).toMatchObject({ outcome: "confirmed", tombstone: "broom" });
    t.clock.advance(TURN_PAUSE_MS);
    expect(t.last("a", "turn_start").holderId).toBe(BOT);
    t.clock.advance(2500);
    expect(t.last("a", "turn_result")).toMatchObject({
      outcome: "confirmed",
      tombstone: "cat",
    });
  });

  it("burns the fuse, ends the match and sends the credit", async () => {
    const t = await setup();
    t.send("a", { type: "start" });
    t.clock.advance(8000);
    expect(t.last("a", "turn_result")).toMatchObject({ outcome: "timed_out" });
    expect(t.last("a", "match_end")).toMatchObject({ reason: "last_standing", winnerId: BOT });
    t.clock.advance(300);
    expect(t.last("a", "match_credited").credited).toEqual([{ playerId: ids.u1, points: 0 }]);
  });

  it("drops bad frames, closes an oversize one with 4008 and checks power-up proofs", async () => {
    const t = await setup();
    t.room.receive("a", "{nope");
    expect(t.closed.a).toBeUndefined();
    t.send("a", { type: "start" });
    const turn = t.last("a", "turn_start");
    t.send("a", { type: "power_up", turnId: turn.turnId, proof: purchaseProofFixture.token });
    await vi.waitFor(() => expect(t.last("a", "power_up_rejected")).toBeDefined());
    expect(t.last("a", "power_up_rejected")).toMatchObject({
      turnId: turn.turnId,
      reason: "expired",
    });
    t.room.receive("a", JSON.stringify({ type: "chat", text: "x".repeat(2000) }));
    expect(t.closed.a).toBe(4008);
  });

  it("goes public through the lobby and lists its card", async () => {
    const t = await setup();
    t.send("a", { type: "settings", settings: makeSettings({ visibility: "public" }) });
    expect(t.room.card()).toMatchObject({ name: "Creaky Attic", playerCount: 2 });
    expect(t.cards.at(-1)).toMatchObject({ code: "ABCD", name: "Creaky Attic" });
  });

  it("kicks a player with 4003 and serves the admin view", async () => {
    const t = await setup();
    t.join("b", ids.u2, "Bo");
    t.room.kick(ids.u2);
    expect(t.closed.b).toBe(4003);
    expect(t.room.view().players.map((p) => p.id)).toEqual([ids.u1, BOT]);
  });
});
