/**
 * Mock room server: a stand-in for the Cloudflare Worker, for frontend work with no Worker.
 *
 * Serves `/lobby` and `/rooms/<CODE>` WebSockets plus `POST /rooms` (create) and
 * `GET /rooms/<CODE>` (exists). Rooms run the in-memory simulation from
 * `src/features/ghost-rooms/testing/mock-room.ts`, and every client frame goes through
 * `parseMessage`. Start with `make mock-rooms`; the port comes from MOCK_ROOMS_PORT (8787).
 */

import {
  clientMessageSchema,
  type LobbyCard,
  type LobbyMessage,
  PROTOCOL_VERSION,
  parseMessage,
  roomCodeSchema,
  roomSettingsSchema,
  type ServerMessage,
} from "@repo/shared/contract";
import { realClock } from "../src/features/ghost-rooms/realtime/clock";
import { createMockRoom, type MockRoom } from "../src/features/ghost-rooms/testing/mock-room";
import { makeSettings } from "../src/features/ghost-rooms/testing/room-fixtures";

interface MockSocket {
  data: { kind: "lobby" } | { kind: "room"; code: string; id: string };
  send(text: string): void;
  close(): void;
}
interface MockServer {
  upgrade(request: Request, options: { data: MockSocket["data"] }): boolean;
}
declare const Bun: {
  env: Record<string, string | undefined>;
  serve(options: {
    port: number;
    fetch(
      request: Request,
      server: MockServer,
    ): Response | undefined | Promise<Response | undefined>;
    websocket: {
      open(ws: MockSocket): void;
      message(ws: MockSocket, data: string | Uint8Array): void;
      close(ws: MockSocket): void;
    };
  }): { port: number };
};

const PORT = Number(Bun.env.MOCK_ROOMS_PORT ?? 8787);
const CREATE_LIMIT = 20;
const CREATE_WINDOW_MS = 60_000;
const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "content-type, authorization",
  "access-control-allow-methods": "GET, POST, OPTIONS",
};

/** Cards for rooms that cannot be joined, so the list shows a full room and a gone room. */
const STATIC_CARDS: LobbyCard[] = [
  {
    code: "WXYZ",
    name: "Foggy Crypt",
    hostHandle: "Moonlit Marmot",
    playerCount: 8,
    maxPlayers: 8,
    poolSize: 12,
    phase: "playing",
  },
  {
    code: "QRST",
    name: "Hollow Oak",
    hostHandle: "Bix",
    playerCount: 2,
    maxPlayers: 4,
    poolSize: 1,
    phase: "lobby",
  },
];

const rooms = new Map<string, { room: MockRoom; isPublic: () => boolean }>();
const lobbyViewers = new Set<MockSocket>();
let nextPlayer = 1;
const creates: number[] = [];

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ...CORS, ...headers },
  });

function sendLobby(ws: MockSocket, message: LobbyMessage) {
  ws.send(JSON.stringify(message));
}

function openRoom(code: string, settings = makeSettings()) {
  const room = createMockRoom({ code, clock: realClock, settings });
  room.onChange(() => {
    const card = room.card();
    for (const viewer of lobbyViewers) sendLobby(viewer, { type: "lobby_card", card });
  });
  const isPublic = settings.visibility === "public";
  rooms.set(code, { room, isPublic: () => isPublic });
}

function freshCode(): string {
  for (;;) {
    const code = Array.from({ length: 4 }, () =>
      String.fromCharCode(65 + Math.floor(Math.random() * 26)),
    ).join("");
    if (!rooms.has(code)) return code;
  }
}

async function create(request: Request): Promise<Response> {
  const now = Date.now();
  while (creates[0] !== undefined && now - creates[0] > CREATE_WINDOW_MS) creates.shift();
  if (creates.length >= CREATE_LIMIT) return json({}, 429, { "retry-after": "30" });
  const parsed = roomSettingsSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return json({ error: "invalid_settings" }, 400);
  creates.push(now);
  const code = freshCode();
  openRoom(code, parsed.data);
  return json({ code });
}

openRoom("ABCD");

const server = Bun.serve({
  port: PORT,
  fetch(request, srv) {
    const url = new URL(request.url);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
    const upgrading = request.headers.get("upgrade")?.toLowerCase() === "websocket";
    if (url.pathname === "/lobby" && upgrading) {
      return srv.upgrade(request, { data: { kind: "lobby" } })
        ? undefined
        : new Response("upgrade failed", { status: 400 });
    }
    if (url.pathname === "/rooms" && request.method === "POST") return create(request);
    const match = /^\/rooms\/([A-Z]{4})$/.exec(url.pathname);
    if (match?.[1]) {
      const code = match[1];
      if (!rooms.has(code)) return json({ error: "not_found" }, 404);
      if (!upgrading) return json({ exists: true });
      const id = crypto.randomUUID();
      return srv.upgrade(request, { data: { kind: "room", code, id } })
        ? undefined
        : new Response("upgrade failed", { status: 400 });
    }
    return json({ error: "not_found" }, 404);
  },
  websocket: {
    open(ws) {
      if (ws.data.kind === "lobby") {
        lobbyViewers.add(ws);
        sendLobby(ws, { type: "hello", protocolVersion: PROTOCOL_VERSION });
        const cards = [...rooms.values()].filter((r) => r.isPublic()).map((r) => r.room.card());
        sendLobby(ws, { type: "lobby_cards", cards: [...cards, ...STATIC_CARDS] });
        return;
      }
      const { code, id } = ws.data;
      const entry = rooms.get(code);
      const send = (m: ServerMessage) => ws.send(JSON.stringify(m));
      if (!entry || !roomCodeSchema.safeParse(code).success) {
        ws.close();
        return;
      }
      entry.room.join({ id, send }, `Guest ${nextPlayer++}`);
    },
    message(ws, data) {
      if (ws.data.kind !== "room") return;
      const message = parseMessage(clientMessageSchema, typeof data === "string" ? data : null);
      if (message) rooms.get(ws.data.code)?.room.receive(ws.data.id, message);
    },
    close(ws) {
      if (ws.data.kind === "lobby") {
        lobbyViewers.delete(ws);
        return;
      }
      rooms.get(ws.data.code)?.room.leave(ws.data.id);
    },
  },
});

process.stdout.write(`mock room server listening on ${server.port}\n`);
