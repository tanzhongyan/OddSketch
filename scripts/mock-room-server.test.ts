import { type ChildProcess, spawn } from "node:child_process";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const PORT = 20_000 + Math.floor(Math.random() * 20_000);
const BASE = `127.0.0.1:${PORT}`;
let child: ChildProcess;

beforeAll(async () => {
  child = spawn("bun", [path.resolve(import.meta.dirname, "mock-room-server.ts")], {
    env: { ...process.env, MOCK_ROOMS_PORT: String(PORT) },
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

describe("mock room server", () => {
  it("sends hello and the first snapshot for a room", async () => {
    const frames = await collect("/rooms/ABCD", (f) => f.some((m) => m.type === "snapshot"));
    expect(frames[0]).toMatchObject({ type: "hello", protocolVersion: 1 });
    expect(frames.find((m) => m.type === "snapshot")).toMatchObject({
      code: "ABCD",
      phase: "lobby",
    });
  });

  it("sends the lobby cards", async () => {
    const frames = await collect("/lobby", (f) => f.some((m) => m.type === "lobby_cards"));
    const cards = frames.find((m) => m.type === "lobby_cards")?.cards as { code: string }[];
    expect(cards.map((c) => c.code)).toContain("ABCD");
  });

  it("creates a room that can then be joined, and reports an unknown room as gone", async () => {
    const created = await fetch(`http://${BASE}/rooms`, {
      method: "POST",
      body: JSON.stringify({ categoryPool: ["spk-witch"] }),
    });
    const { code } = (await created.json()) as { code: string };
    expect(code).toMatch(/^[A-Z]{4}$/);
    expect((await fetch(`http://${BASE}/rooms/${code}`)).status).toBe(200);
    const gone = await collect("/rooms/ZZZZ", (f) => f.length > 0);
    expect(gone[0]).toEqual({ type: "error", code: "room_gone" });
  });

  it("rejects invalid settings", async () => {
    const response = await fetch(`http://${BASE}/rooms`, { method: "POST", body: "{}" });
    expect(response.status).toBe(400);
  });
});
