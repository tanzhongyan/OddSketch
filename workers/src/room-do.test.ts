import { evictDurableObject, runDurableObjectAlarm } from "cloudflare:test";
import { env, exports } from "cloudflare:workers";
import { MESSAGE_SIZE_CAPS, readMessage, serverMessageSchema } from "@repo/shared/contract";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { connect, initRoom, roomSettings, secretHeaders, tick, USERS } from "./test-support";

beforeEach(() => {
  vi.spyOn(globalThis, "fetch").mockImplementation(
    async () => new Response(JSON.stringify({ credited: [] }), { status: 200 }),
  );
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const later = async (code: string, ms: number) => {
  vi.setSystemTime(Date.now() + ms);
  await runDurableObjectAlarm(env.ROOM.getByName(code));
  await tick();
};

describe("POST /rooms/<CODE>/init", () => {
  it("creates a room once, then answers room_exists; refuses a bad body and a missing secret", async () => {
    expect((await initRoom("INIT", USERS.a)).status).toBe(201);
    const again = await initRoom("INIT", USERS.a);
    expect(again.status).toBe(409);
    expect(await again.json()).toEqual({ code: "room_exists" });
    const bad = await exports.default.fetch("http://rooms.test/rooms/BADB/init", {
      method: "POST",
      headers: secretHeaders,
      body: JSON.stringify({ hostId: USERS.a, settings: roomSettings({ categoryPool: ["nope"] }) }),
    });
    expect(bad.status).toBe(400);
    const open = await exports.default.fetch("http://rooms.test/rooms/OPEN/init", {
      method: "POST",
      body: JSON.stringify({ hostId: USERS.a, settings: roomSettings() }),
    });
    expect(open.status).toBe(401);
    expect(await env.ROOM.getByName("OPEN").isLive()).toBe(false);
  });

  it("answers public_rooms_full when the Lobby is full and creates no room state", async () => {
    const lobby = env.LOBBY.getByName("lobby");
    for (let i = 0; i < 20; i++) await lobby.reserve(`FUL${String.fromCharCode(65 + i)}`);
    const full = await initRoom("PUBX", USERS.a, roomSettings({ visibility: "public" }));
    expect(full.status).toBe(409);
    expect(await full.json()).toEqual({ code: "public_rooms_full" });
    expect(await env.ROOM.getByName("PUBX").isLive()).toBe(false);
    for (let i = 0; i < 20; i++) await lobby.remove(`FUL${String.fromCharCode(65 + i)}`);
  });

  it("creates a room once when two inits race", async () => {
    const settings = roomSettings({ visibility: "public" });
    const answers = await Promise.all([
      initRoom("RACE", USERS.a, settings),
      initRoom("RACE", USERS.b, settings),
    ]);
    expect(answers.map((r) => r.status).sort()).toEqual([201, 409]);
    await connect("RACE", USERS.a, "Ada");
    const cards = await env.LOBBY.getByName("lobby").cards();
    expect(cards.filter((c) => c.code === "RACE")).toHaveLength(1);
  });

  it("lists a public room on the Lobby with its Room_Name once its host is in", async () => {
    await initRoom("PUBL", USERS.a, roomSettings({ visibility: "public" }));
    const lobby = env.LOBBY.getByName("lobby");
    expect((await lobby.cards()).find((c) => c.code === "PUBL")).toBeUndefined();
    await connect("PUBL", USERS.a, "Ada");
    const card = (await lobby.cards()).find((c) => c.code === "PUBL");
    expect(card).toMatchObject({ playerCount: 1, hostHandle: "Ada", phase: "lobby" });
    expect(typeof card?.name).toBe("string");
  });

  it("frees the public slot at once when the last player leaves", async () => {
    await initRoom("LAST", USERS.a, roomSettings({ visibility: "public" }));
    const a = await connect("LAST", USERS.a, "Ada");
    await a.waitFor("hello");
    const lobby = env.LOBBY.getByName("lobby");
    expect((await lobby.cards()).some((c) => c.code === "LAST")).toBe(true);
    a.send({ type: "leave" });
    await tick();
    expect((await lobby.cards()).some((c) => c.code === "LAST")).toBe(false);
  });

  it("hides the card when the last socket drops and relists it under the same name on rejoin", async () => {
    await initRoom("HOLD", USERS.a, roomSettings({ visibility: "public" }));
    const a = await connect("HOLD", USERS.a, "Ada");
    await a.waitFor("hello");
    const lobby = env.LOBBY.getByName("lobby");
    const listed = (await lobby.cards()).find((c) => c.code === "HOLD");
    expect(listed).toBeDefined();
    a.ws.close(1000);
    await tick();
    expect((await lobby.cards()).some((c) => c.code === "HOLD")).toBe(false);
    const again = await connect("HOLD", USERS.a, "Ada");
    await again.waitFor("hello");
    const back = (await lobby.cards()).find((c) => c.code === "HOLD");
    expect(back).toMatchObject({ name: listed?.name, playerCount: 1 });
  });
});

describe("a match on the Room object", () => {
  it("plays three players: host leaves, a rejected then accepted submit, a fuse burn", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    await initRoom("PLAY", USERS.a, roomSettings({ fuseSeconds: 8 }));
    const a = await connect("PLAY", USERS.a, "Ada");
    const b = await connect("PLAY", USERS.b, "Bix");
    const c = await connect("PLAY", USERS.c, "Cy");
    expect((await a.waitFor("hello")).hostId).toBe(USERS.a);
    for (const m of a.got)
      expect(readMessage(serverMessageSchema, JSON.stringify(m)).ok).toBe(true);
    b.send({ type: "ready", ready: true });
    c.send({ type: "ready", ready: true });
    await tick();
    a.send({ type: "start" });
    const turn = await b.waitFor("turn_start");
    expect(turn).toMatchObject({ holderId: USERS.a, fuseMs: 8000 });
    expect(["spk-witch", "spk-storm"]).toContain(turn.themeId);
    const moonstone = turn.classes.at(-1) ?? "";

    a.send({ type: "submit", turnId: turn.turnId, label: "banana", confidence: 0.9 });
    expect((await a.waitFor("submit_rejected")).reason).toBe("off_theme");
    a.send({ type: "submit", turnId: turn.turnId, label: moonstone, confidence: 0 });
    const result = await c.waitFor("turn_result");
    expect(result).toMatchObject({ outcome: "confirmed", tombstone: moonstone });
    expect(result.points[USERS.a]).toBe(300);

    a.ws.close(1000);
    const presence = await b.waitFor("presence", (p) => p.hostId === USERS.b);
    expect(presence.hostId).toBe(USERS.b);

    await later("PLAY", 3000);
    const next = await b.waitFor("turn_start", (t) => t.turnId !== turn.turnId);
    expect(next.holderId).toBe(USERS.b);
    await later("PLAY", 8000);
    const burnt = await b.waitFor("turn_result", (r) => r.turnId === next.turnId);
    expect(burnt).toMatchObject({ outcome: "timed_out", hearts: { [USERS.b]: 1 } });
  });

  it("puts a dropped player out after the grace and ends the match", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    await initRoom("GRAC", USERS.a, roomSettings({ fuseSeconds: 30 }));
    const a = await connect("GRAC", USERS.a);
    const b = await connect("GRAC", USERS.b);
    b.send({ type: "ready", ready: true });
    await tick();
    a.send({ type: "start" });
    await a.waitFor("turn_start");
    b.ws.close(1000);
    await tick();
    await later("GRAC", 20_000);
    const end = await a.waitFor("match_end");
    expect(end).toMatchObject({ reason: "last_standing", winnerId: USERS.a });
  });

  it("keeps going after a hibernation, and restarts the turn after a restart that dropped sockets", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    await initRoom("EVIC", USERS.a, roomSettings({ fuseSeconds: 20 }));
    const a = await connect("EVIC", USERS.a);
    const b = await connect("EVIC", USERS.b);
    b.send({ type: "ready", ready: true });
    await tick();
    a.send({ type: "start" });
    const turn = await a.waitFor("turn_start");
    const stub = env.ROOM.getByName("EVIC");
    await evictDurableObject(stub, { webSockets: "hibernate" });
    a.send({ type: "chat", text: "still here" });
    await b.waitFor("chat");
    expect(a.got.filter((m) => m.type === "turn_start")).toHaveLength(1);

    vi.setSystemTime(Date.now() + 5000);
    await evictDurableObject(stub, { webSockets: "close" });
    await tick();
    const c = await connect("EVIC", USERS.a);
    const snapshot = await c.waitFor("snapshot");
    expect(snapshot.turn?.turnId).toBe(turn.turnId);
    expect(snapshot.fuseRemainingMs).toBe(20_000);
    expect(snapshot.strokes).toEqual([]);
  });

  it("burns a fuse that came due while the object was down instead of restarting it", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    await initRoom("DUEF", USERS.a, roomSettings({ fuseSeconds: 20 }));
    const a = await connect("DUEF", USERS.a);
    const b = await connect("DUEF", USERS.b);
    b.send({ type: "ready", ready: true });
    await tick();
    a.send({ type: "start" });
    const turn = await a.waitFor("turn_start");
    const lives = (await a.waitFor("snapshot")).settings.startingLives;
    vi.setSystemTime(Date.now() + 21_000);
    await evictDurableObject(env.ROOM.getByName("DUEF"), { webSockets: "close" });
    await tick();
    const c = await connect("DUEF", USERS.a);
    const snapshot = await c.waitFor("snapshot");
    const holder = snapshot.players.find((p) => p.id === turn.holderId);
    expect(holder?.hearts).toBe(lives - 1);
  });
});

describe("limits", () => {
  it("drops bad frames, closes at a 31st message in a second and at a frame over its cap", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    await initRoom("LIMT", USERS.a);
    const a = await connect("LIMT", USERS.a);
    const b = await connect("LIMT", USERS.b);
    a.send("{nope");
    for (let i = 0; i < 31; i++) a.send({ type: "ready", ready: i % 2 === 0 });
    await tick(50);
    expect(a.closedWith).toBe(4029);
    const chat = JSON.stringify({ type: "chat", text: "x" });
    const pad = MESSAGE_SIZE_CAPS.chat - chat.length + 1;
    b.send(JSON.stringify({ type: "chat", text: "x".repeat(1 + pad) }));
    await tick(50);
    expect(b.closedWith).toBe(4008);
    const c = await connect("LIMT", USERS.c);
    expect((await c.waitFor("snapshot")).code).toBe("LIMT");
  });

  it("closes an older socket of the same user with replaced", async () => {
    await initRoom("DUPE", USERS.a);
    const first = await connect("DUPE", USERS.a);
    await connect("DUPE", USERS.a);
    await tick(50);
    expect(first.closedWith).toBe(4009);
  });
});
