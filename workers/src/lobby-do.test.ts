import { env, exports } from "cloudflare:workers";
import {
  type LobbyCard,
  type LobbyMessage,
  PUBLIC_ROOMS_MAX,
  WORKER_SECRET_HEADER,
} from "@repo/shared/contract";
import { describe, expect, it } from "vitest";
import { LOBBY_FULL_CLOSE_CODE, LOBBY_VIEWERS_MAX } from "./lobby-do";

const codes = Array.from({ length: 26 }, (_, i) => `ROO${String.fromCharCode(65 + i)}`);
const card = (code: string, name = "anything"): LobbyCard => ({
  code,
  name,
  hostHandle: "Ada",
  playerCount: 1,
  maxPlayers: 8,
  poolSize: 2,
  phase: "lobby",
});
const lobby = (name: string) => env.LOBBY.getByName(name);

describe("LobbyDO", () => {
  it("holds at most PUBLIC_ROOMS_MAX slots, each with a distinct name", async () => {
    const stub = lobby("cap");
    const names: (string | false)[] = [];
    for (const code of codes.slice(0, PUBLIC_ROOMS_MAX)) names.push(await stub.reserve(code));
    expect(names.every((n) => typeof n === "string")).toBe(true);
    expect(new Set(names).size).toBe(PUBLIC_ROOMS_MAX);
    expect(await stub.reserve(codes[PUBLIC_ROOMS_MAX] ?? "")).toBe(false);
    expect(await stub.reserve(codes[0] ?? "")).toBe(names[0]);
  });

  it("lists a reserved room under its reserved name and frees the slot and name on removal", async () => {
    const stub = lobby("free");
    const reserved = [];
    for (const code of codes.slice(0, PUBLIC_ROOMS_MAX)) reserved.push(await stub.reserve(code));
    expect(await stub.upsert(card("ROOA", "Forged Name"))).toBe(true);
    expect((await stub.cards()).map((c) => c.name)).toEqual([reserved[0]]);
    expect(await stub.upsert(card("ZZZZ"))).toBe(false);
    await stub.remove("ROOA");
    expect(await stub.cards()).toEqual([]);
    const next = await stub.reserve("ROOZ");
    expect(typeof next).toBe("string");
    expect(reserved.slice(1)).not.toContain(next);
  });

  it("sends a viewer the cards, then each change", async () => {
    const stub = env.LOBBY.getByName("lobby");
    await stub.reserve("VIEW");
    await stub.upsert(card("VIEW"));
    const response = await stub.fetch("http://lobby/", { headers: { upgrade: "websocket" } });
    const ws = response.webSocket;
    if (!ws) throw new Error("no socket");
    const got: LobbyMessage[] = [];
    ws.addEventListener("message", (event) => got.push(JSON.parse(String(event.data))));
    ws.accept();
    await stub.reserve("NEXT");
    await stub.upsert(card("NEXT"));
    await stub.remove("VIEW");
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(got.map((m) => m.type)).toEqual(["hello", "lobby_cards", "lobby_card", "lobby_remove"]);
    expect(got[1]).toMatchObject({ cards: [{ code: "VIEW" }] });
    ws.close();
  });

  it("hides a card from viewers at once but holds its name until the room relists", async () => {
    const stub = lobby("hide");
    const name = await stub.reserve("HIDE");
    await stub.upsert(card("HIDE"));
    const ws = (await stub.fetch("http://lobby/", { headers: { upgrade: "websocket" } })).webSocket;
    if (!ws) throw new Error("no socket");
    const got: LobbyMessage[] = [];
    ws.addEventListener("message", (event) => got.push(JSON.parse(String(event.data))));
    ws.accept();
    await stub.hide("HIDE");
    await stub.hide("HIDE");
    expect(await stub.cards()).toEqual([]);
    expect(await stub.reserve("HIDE")).toBe(name);
    for (const code of codes.slice(0, PUBLIC_ROOMS_MAX - 1)) await stub.reserve(code);
    expect(await stub.reserve("OTHR")).toBe(false);
    expect(await stub.upsert(card("HIDE"))).toBe(true);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(got.map((m) => m.type)).toEqual(["hello", "lobby_cards", "lobby_remove", "lobby_card"]);
    expect((await stub.cards()).map((c) => c.name)).toEqual([name]);
    await stub.hide("NONE");
    ws.close();
  });

  it("closes a viewer past LOBBY_VIEWERS_MAX and keeps the others", async () => {
    const stub = lobby("viewers");
    const open = async () => {
      const ws = (await stub.fetch("http://lobby/", { headers: { upgrade: "websocket" } }))
        .webSocket;
      if (!ws) throw new Error("no socket");
      const seen = { closed: null as number | null, ws };
      ws.addEventListener("close", (event) => {
        seen.closed = event.code;
      });
      ws.accept();
      return seen;
    };
    const viewers = [];
    for (let i = 0; i < LOBBY_VIEWERS_MAX; i++) viewers.push(await open());
    const extra = await open();
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(extra.closed).toBe(LOBBY_FULL_CLOSE_CODE);
    expect(viewers.filter((v) => v.closed !== null)).toEqual([]);
    for (const v of viewers) v.ws.close();
  });

  it("serves GET /lobby/cards behind the Worker secret", async () => {
    expect((await exports.default.fetch("http://rooms.test/lobby/cards")).status).toBe(401);
    const response = await exports.default.fetch("http://rooms.test/lobby/cards", {
      headers: { [WORKER_SECRET_HEADER]: env.WORKER_SECRET },
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toHaveProperty("cards");
  });
});
