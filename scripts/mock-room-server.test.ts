import { type ChildProcess, spawn } from "node:child_process";
import path from "node:path";
import { adminRoomViewSchema, defaultSettings, FIXTURE_THEME_POOL } from "@repo/shared/contract";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const PORT = 20_000 + Math.floor(Math.random() * 20_000);
const BASE = `127.0.0.1:${PORT}`;
const SECRET = "test-worker-secret";
let child: ChildProcess;

beforeAll(async () => {
  child = spawn("bun", [path.resolve(import.meta.dirname, "mock-room-server.ts")], {
    env: { ...process.env, MOCK_ROOMS_PORT: String(PORT), WORKER_SECRET: SECRET },
    stdio: ["ignore", "pipe", "inherit"],
  });
  await new Promise<void>((resolve, reject) => {
    child.once("error", reject);
    child.once("exit", (code) => reject(new Error(`mock server exited with ${code}`)));
    child.stdout?.on("data", (chunk: Buffer) => {
      if (chunk.toString().includes("listening")) resolve();
    });
  });
}, 20_000);

afterAll(() => {
  child.removeAllListeners("exit");
  child.kill();
});

/** Opens a socket and collects frames until `done` says there are enough. */
function collect(path: string, done: (frames: { type: string }[]) => boolean) {
  return new Promise<{ type: string; [key: string]: unknown }[]>((resolve, reject) => {
    const ws = new WebSocket(`ws://${BASE}${path}`);
    const frames: { type: string }[] = [];
    const timer = setTimeout(
      () => reject(new Error(`timeout, got ${JSON.stringify(frames)}`)),
      5000,
    );
    ws.onmessage = (event) => {
      frames.push(JSON.parse(String(event.data)));
      if (done(frames)) {
        clearTimeout(timer);
        ws.close();
        resolve(frames);
      }
    };
    ws.onerror = () => reject(new Error("socket error"));
  });
}

const call = (route: string, init: RequestInit & { secret?: boolean } = {}) =>
  fetch(`http://${BASE}${route}`, {
    ...init,
    headers: init.secret === false ? {} : { "x-worker-secret": SECRET },
  });

describe("mock room server", () => {
  it("sends hello and the first snapshot for a room", async () => {
    const frames = await collect("/rooms/ABCD", (f) => f.some((m) => m.type === "snapshot"));
    expect(frames[0]).toMatchObject({ type: "hello", protocolVersion: 1 });
    expect(frames.find((m) => m.type === "snapshot")).toMatchObject({
      code: "ABCD",
      name: "Creaky Attic",
      phase: "lobby",
    });
  });

  it("sends the lobby cards", async () => {
    const frames = await collect("/lobby", (f) => f.some((m) => m.type === "lobby_cards"));
    const cards = frames.find((m) => m.type === "lobby_cards")?.cards as { code: string }[];
    expect(cards.map((c) => c.code)).toContain("ABCD");
  });

  it("creates a room for the browser and answers 404 for an unknown room", async () => {
    const created = await fetch(`http://${BASE}/rooms`, {
      method: "POST",
      body: JSON.stringify({ categoryPool: ["spk-witch"] }),
    });
    const { code } = (await created.json()) as { code: string };
    expect(code).toMatch(/^[A-Z]{4}$/);
    expect((await fetch(`http://${BASE}/rooms/${code}`)).status).toBe(200);
    expect((await fetch(`http://${BASE}/rooms/ZZZZ`)).status).toBe(404);
    const bad = await fetch(`http://${BASE}/rooms`, { method: "POST", body: "{}" });
    expect(bad.status).toBe(400);
  });

  it("serves the Worker's init, view, kick and close behind the secret", async () => {
    const body = JSON.stringify({
      hostId: "11111111-1111-4111-8111-111111111111",
      settings: { ...defaultSettings(FIXTURE_THEME_POOL), visibility: "private" },
    });
    expect((await call("/rooms/MOCK/init", { method: "POST", body, secret: false })).status).toBe(
      401,
    );
    expect((await call("/rooms/MOCK/init", { method: "POST", body })).status).toBe(201);
    const again = await call("/rooms/MOCK/init", { method: "POST", body });
    expect(again.status).toBe(409);
    expect(await again.json()).toEqual({ code: "room_exists" });
    const view = await call("/rooms/MOCK/view");
    expect(adminRoomViewSchema.parse(await view.json())).toMatchObject({
      code: "MOCK",
      name: null,
    });
    const kick = await call("/rooms/MOCK/kick", {
      method: "POST",
      body: JSON.stringify({ userId: "22222222-2222-4222-8222-222222222222" }),
    });
    expect(kick.status).toBe(404);
    expect((await call("/rooms/MOCK/close", { method: "POST" })).status).toBe(204);
    expect((await call("/rooms/MOCK/view")).status).toBe(404);
    expect((await call("/lobby/cards")).status).toBe(200);
    expect((await call("/lobby/cards", { secret: false })).status).toBe(401);
  });

  it("seeds lobby cards via POST /__lobby with Room_Names and resets cleanly", async () => {
    const seeded = await fetch(`http://${BASE}/__lobby`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ count: 6, states: ["open", "mid_match", "full"] }),
    });
    expect(seeded.status).toBe(200);
    const { cards } = (await seeded.json()) as {
      cards: {
        code: string;
        name: string;
        playerCount: number;
        maxPlayers: number;
        phase: string;
      }[];
    };
    expect(cards).toHaveLength(6);
    expect(new Set(cards.map((c) => c.name)).size).toBe(6);
    expect(cards.every((c) => c.name.length > 0 && c.name.length <= 18)).toBe(true);

    const frames = await collect("/lobby", (f) => f.some((m) => m.type === "lobby_cards"));
    const listed = frames.find((m) => m.type === "lobby_cards")?.cards as { code: string }[];
    expect(listed).toHaveLength(6);

    const openCard = cards.find((c) => c.phase === "lobby" && c.playerCount < c.maxPlayers);
    const midCard = cards.find((c) => c.phase === "playing" && c.playerCount < c.maxPlayers);
    const fullCard = cards.find((c) => c.playerCount === c.maxPlayers);
    expect(openCard && midCard && fullCard).toBeTruthy();
    expect((await fetch(`http://${BASE}/rooms/${openCard?.code}`)).status).toBe(200);
    expect((await fetch(`http://${BASE}/rooms/${fullCard?.code}`)).status).toBe(404);

    // Joining a seeded mid_match room lands in playing phase as a Spectator.
    const midFrames = await collect(`/rooms/${midCard?.code}`, (f) =>
      f.some((m) => m.type === "snapshot"),
    );
    expect(midFrames.find((m) => m.type === "snapshot")).toMatchObject({ phase: "playing" });

    // Restore default lobby.
    const reset = await fetch(`http://${BASE}/__lobby`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ reset: true }),
    });
    expect(reset.status).toBe(200);
    const resetFrames = await collect("/lobby", (f) => f.some((m) => m.type === "lobby_cards"));
    const restored = resetFrames.find((m) => m.type === "lobby_cards")?.cards as { code: string }[];
    expect(restored.map((c) => c.code)).toContain("ABCD");
  });

  it("rejects public create and switch-to-public at the 20-room cap", async () => {
    const seeded = await fetch(`http://${BASE}/__lobby`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ count: 20, states: ["open"] }),
    });
    expect(seeded.status).toBe(200);

    try {
      const publicCreate = await fetch(`http://${BASE}/rooms`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...defaultSettings(FIXTURE_THEME_POOL), visibility: "public" }),
      });
      expect(publicCreate.status).toBe(409);
      expect(await publicCreate.json()).toEqual({ code: "public_rooms_full" });

      const privateCreate = await fetch(`http://${BASE}/rooms`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...defaultSettings(FIXTURE_THEME_POOL), visibility: "private" }),
      });
      expect(privateCreate.status).toBe(200);
      const { code } = (await privateCreate.json()) as { code: string };

      const errorFrame = await new Promise<{ type: string; code?: string }>((resolve, reject) => {
        const ws = new WebSocket(`ws://${BASE}/rooms/${code}`);
        const timer = setTimeout(() => reject(new Error("timeout waiting for cap error")), 5000);
        ws.onmessage = (event) => {
          const msg = JSON.parse(String(event.data)) as { type: string; code?: string };
          if (msg.type === "snapshot") {
            ws.send(
              JSON.stringify({
                type: "settings",
                settings: { ...defaultSettings(FIXTURE_THEME_POOL), visibility: "public" },
              }),
            );
          }
          if (msg.type === "error") {
            clearTimeout(timer);
            ws.close();
            resolve(msg);
          }
        };
        ws.onerror = () => reject(new Error("socket error"));
      });
      expect(errorFrame).toEqual({ type: "error", code: "public_rooms_full" });
    } finally {
      await fetch(`http://${BASE}/__lobby`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ reset: true }),
      });
    }
  });

  it("answers a non-empty power_up proof with power_up_applied and a second with power_up_limit", async () => {
    const created = await fetch(`http://${BASE}/rooms`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...defaultSettings(FIXTURE_THEME_POOL), visibility: "private" }),
    });
    expect(created.status).toBe(200);
    const { code } = (await created.json()) as { code: string };

    const hostToken = `h.${btoa(JSON.stringify({ sub: "00000001-0000-4000-8000-000000000001" }))}.s`;
    const received = await new Promise<{ type: string; [key: string]: unknown }[]>(
      (resolve, reject) => {
        const ws = new WebSocket(
          `ws://${BASE}/rooms/${code}?token=${encodeURIComponent(hostToken)}`,
        );
        const frames: { type: string; [key: string]: unknown }[] = [];
        let turnId = "";
        let sentFirst = false;
        let sentSecond = false;
        const timer = setTimeout(
          () => reject(new Error(`timeout, got ${JSON.stringify(frames)}`)),
          5000,
        );
        ws.onmessage = (event) => {
          const msg = JSON.parse(String(event.data)) as { type: string; [key: string]: unknown };
          frames.push(msg);
          if (msg.type === "presence") {
            const players = msg.players as { ready: boolean }[];
            if (players.length >= 2 && !turnId) {
              ws.send(JSON.stringify({ type: "start" }));
            }
          }
          if (msg.type === "turn_start" && !sentFirst) {
            sentFirst = true;
            turnId = String(msg.turnId);
            ws.send(JSON.stringify({ type: "power_up", turnId, proof: "mock:peek" }));
          }
          if (msg.type === "power_up_applied" && !sentSecond) {
            sentSecond = true;
            ws.send(JSON.stringify({ type: "power_up", turnId, proof: "mock:hint" }));
          }
          if (msg.type === "power_up_rejected") {
            clearTimeout(timer);
            ws.close();
            resolve(frames);
          }
        };
        ws.onerror = () => reject(new Error("socket error"));
      },
    );

    const applied = received.find((m) => m.type === "power_up_applied");
    const rejected = received.find((m) => m.type === "power_up_rejected");
    expect(applied).toMatchObject({ powerUpId: "peek" });
    expect(rejected).toMatchObject({ reason: "power_up_limit" });
  });
});
