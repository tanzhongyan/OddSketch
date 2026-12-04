/**
 * Mock room server: a stand-in for the realtime Worker, for frontend work with no Worker.
 *
 * It serves the Worker's paths (`/lobby` and `/rooms/<CODE>` sockets, `GET /rooms/<CODE>`,
 * `POST /rooms/<CODE>/init`, the admin endpoints and `GET /lobby/cards`) and runs each room on the
 * contract's room machine through `src/features/ghost-rooms/testing/mock-room.ts`. `POST /rooms`
 * creates a room for the browser's room directory. It verifies no token: the user id is the
 * token's unverified `sub`, or a fresh id. Start with `make mock-rooms` (port MOCK_ROOMS_PORT, 8788).
 */
import {
  cleanRoomHandle,
  createProofKey,
  decodeProof,
  type LobbyCard,
  type LobbyMessage,
  lobbyCardsResponseSchema,
  newProofNonce,
  POWERUP_PROOF_TTL_MS,
  type PowerUpId,
  PROTOCOL_VERSION,
  PUBLIC_ROOMS_MAX,
  purchaseProofFixture,
  ROOM_NAMES,
  type RoomSettings,
  roomCodeSchema,
  roomInitBodySchema,
  roomKickBodySchema,
  roomSettingsSchema,
  type ServerMessage,
  signProof,
  WORKER_SECRET_HEADER,
} from "@repo/shared/contract";
import { createMockRoom, type MockRoom } from "../src/features/ghost-rooms/testing/mock-room";
import { makeSettings } from "../src/features/ghost-rooms/testing/room-fixtures";

type SocketData =
  | { kind: "lobby" }
  | {
      kind: "room";
      code: string;
      conn: string;
      user: { id: string; handle: string; linked: boolean };
    };
interface MockSocket {
  data: SocketData;
  send(text: string): void;
  close(code?: number): void;
}
interface MockServer {
  upgrade(request: Request, options: { data: SocketData }): boolean;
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

const PORT = Number(Bun.env.MOCK_ROOMS_PORT ?? 8788);
const SECRET = Bun.env.WORKER_SECRET ?? "mock-worker-secret";
const CREATE_LIMIT = 20;
const CREATE_WINDOW_MS = 60_000;
const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "content-type, authorization",
  "access-control-allow-methods": "GET, POST, OPTIONS",
};
const clock = {
  now: () => Date.now(),
  setTimeout: (cb: () => void, ms: number) => {
    const id = setTimeout(cb, ms);
    return () => clearTimeout(id);
  },
};
const proofKey = await createProofKey(Bun.env.POWERUP_PROOF_SECRET ?? purchaseProofFixture.secret);

/** Cards for rooms that cannot be joined, so the list shows a full room and a busy one. */
const STATIC_CARDS: LobbyCard[] = [
  {
    code: "WXYZ",
    name: "Foggy Crypt",
    hostHandle: "Moonlit Marmot",
    playerCount: 8,
    maxPlayers: 8,
    poolSize: 3,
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

interface Entry {
  settings: RoomSettings;
  hostId: string | null;
  name: string | null;
  room: MockRoom | null;
  initialPhase?: "lobby" | "playing";
}

const SEED_HOSTS = ["Ada", "Bix", "Cy", "Dot", "Eli", "Fay", "Gus", "Hal"];
const SEED_BOT_HOST = {
  id: "a0a0a0a0-0000-4000-8000-00000000a0a0",
  handle: "Ada",
  linked: true,
};
type SeedState = "open" | "mid_match" | "full";

const rooms = new Map<string, Entry>();
const cards = new Map<string, LobbyCard>(STATIC_CARDS.map((card) => [card.code, card]));
const names = new Map<string, string>(STATIC_CARDS.map((card) => [card.code, card.name]));
const lobbyViewers = new Set<MockSocket>();
const creates: number[] = [];
let guestNo = 1;

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(body === null ? null : JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ...CORS, ...headers },
  });

const toViewers = (message: LobbyMessage) => {
  for (const viewer of lobbyViewers) viewer.send(JSON.stringify(message));
};

const lobby = {
  reserve(code: string): string | null {
    const held = names.get(code);
    if (held) return held;
    if (names.size >= PUBLIC_ROOMS_MAX) return null;
    const taken = new Set(names.values());
    const name = ROOM_NAMES.find((n) => !taken.has(n)) ?? null;
    if (name) names.set(code, name);
    return name;
  },
  hide(code: string) {
    if (cards.delete(code)) toViewers({ type: "lobby_remove", code });
  },
  update(code: string, card: LobbyCard | null) {
    if (card) {
      cards.set(code, card);
      toViewers({ type: "lobby_card", card });
    } else {
      cards.delete(code);
      names.delete(code);
      toViewers({ type: "lobby_remove", code });
    }
  },
};

/** Registers a room; a public one takes a Lobby slot first. Null when the public rooms are full. */
function addRoom(code: string, settings: RoomSettings, hostId: string | null): Entry | null {
  const name = settings.visibility === "public" ? lobby.reserve(code) : null;
  if (settings.visibility === "public" && name === null) return null;
  const entry: Entry = { settings, hostId, name, room: null };
  rooms.set(code, entry);
  if (name) {
    lobby.update(code, {
      code,
      name,
      hostHandle: "Host",
      playerCount: 0,
      maxPlayers: settings.maxPlayers,
      poolSize: settings.categoryPool.length,
      phase: "lobby",
    });
  }
  return entry;
}

function roomOf(code: string, firstUser: string): MockRoom {
  const entry = rooms.get(code);
  if (!entry) throw new Error(`no room ${code}`);
  if (!entry.room) {
    const startPlaying = entry.initialPhase === "playing";
    const room = createMockRoom({
      code,
      clock,
      settings: entry.settings,
      hostId: startPlaying ? SEED_BOT_HOST.id : (entry.hostId ?? firstUser),
      name: entry.name,
      lobby,
      proofKey,
    });
    entry.room = room;
    if (startPlaying) {
      room.join({ id: "seed-host", send: () => {}, close: () => {} }, SEED_BOT_HOST);
      room.receive("seed-host", JSON.stringify({ type: "start" }));
    }
  }
  return entry.room;
}

function freshCode(): string {
  for (;;) {
    const code = Array.from({ length: 4 }, () =>
      String.fromCharCode(65 + Math.floor(Math.random() * 26)),
    ).join("");
    if (!rooms.has(code) && !cards.has(code)) return code;
  }
}

/** The unverified `sub` and anonymity of a JWT, or null. The mock trusts tokens blindly. */
function claimsOf(token: string | null): { sub: string; anonymous: boolean } | null {
  const body = token?.split(".")[1];
  if (!body) return null;
  try {
    const value = JSON.parse(atob(body.replace(/-/g, "+").replace(/_/g, "/"))) as {
      sub?: unknown;
      is_anonymous?: unknown;
    };
    return typeof value.sub === "string"
      ? { sub: value.sub, anonymous: value.is_anonymous === true }
      : null;
  } catch {
    return null;
  }
}

const authorised = (request: Request) => request.headers.get(WORKER_SECRET_HEADER) === SECRET;

async function create(request: Request): Promise<Response> {
  const now = Date.now();
  while (creates[0] !== undefined && now - creates[0] > CREATE_WINDOW_MS) creates.shift();
  if (creates.length >= CREATE_LIMIT) return json({}, 429, { "retry-after": "30" });
  const parsed = roomSettingsSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return json({ error: "invalid_settings" }, 400);
  const code = freshCode();
  const bearer = request.headers.get("authorization")?.replace(/^Bearer /, "") ?? null;
  if (!addRoom(code, parsed.data, claimsOf(bearer)?.sub ?? null)) {
    return json({ code: "public_rooms_full" }, 409);
  }
  creates.push(now);
  return json({ code });
}

async function init(request: Request, code: string): Promise<Response> {
  if (!authorised(request)) return json(null, 401);
  const parsed = roomInitBodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return json({ error: "bad_body" }, 400);
  if (rooms.has(code) || cards.has(code)) return json({ code: "room_exists" }, 409);
  if (!addRoom(code, parsed.data.settings, parsed.data.hostId)) {
    return json({ code: "public_rooms_full" }, 409);
  }
  return json({ code }, 201);
}

async function admin(request: Request, code: string, action: string): Promise<Response> {
  if (!authorised(request)) return json(null, 401);
  const entry = rooms.get(code);
  if (!entry) return json({ error: "not_found" }, 404);
  const room = roomOf(code, entry.hostId ?? crypto.randomUUID());
  if (action === "view" && request.method === "GET") return json(room.view());
  if (action === "close" && request.method === "POST") {
    room.close();
    room.dispose();
    rooms.delete(code);
    return json(null, 204);
  }
  if (action === "kick" && request.method === "POST") {
    const body = roomKickBodySchema.safeParse(await request.json().catch(() => null));
    if (!body.success) return json({ error: "bad_body" }, 400);
    if (!room.hasPlayer(body.data.userId)) return json({ error: "not_found" }, 404);
    room.kick(body.data.userId);
    return json(null, 204);
  }
  return json({ error: "not_found" }, 404);
}

function clearAllRooms() {
  for (const [code, entry] of rooms) {
    entry.room?.dispose();
    rooms.delete(code);
  }
}

function resetDefaultLobby() {
  creates.length = 0;
  clearAllRooms();
  cards.clear();
  names.clear();
  for (const card of STATIC_CARDS) {
    cards.set(card.code, card);
    names.set(card.code, card.name);
  }
  addRoom("ABCD", makeSettings({ visibility: "public" }), null);
  toViewers({ type: "lobby_cards", cards: [...cards.values()] });
}

/** Mock-only endpoint to replace the listed lobby cards for layout and cap tests. */
async function seedLobby(request: Request): Promise<Response> {
  const body = (await request.json().catch(() => null)) as {
    count?: unknown;
    states?: unknown;
    reset?: unknown;
  } | null;
  if (!body || typeof body !== "object") return json({ error: "bad_body" }, 400);
  if (body.reset === true) {
    resetDefaultLobby();
    return json({ cards: [...cards.values()] });
  }
  if (
    typeof body.count !== "number" ||
    !Number.isInteger(body.count) ||
    body.count < 0 ||
    body.count > PUBLIC_ROOMS_MAX
  ) {
    return json({ error: "bad_count" }, 400);
  }
  const validStates = new Set<SeedState>(["open", "mid_match", "full"]);
  const states: SeedState[] =
    Array.isArray(body.states) && body.states.length > 0
      ? body.states.filter(
          (s): s is SeedState => typeof s === "string" && validStates.has(s as SeedState),
        )
      : ["open", "mid_match", "full"];
  if (states.length === 0) return json({ error: "bad_states" }, 400);

  clearAllRooms();
  cards.clear();
  names.clear();

  for (let i = 0; i < body.count; i++) {
    const state = states[i % states.length] ?? "open";
    const code = `SA${String.fromCharCode(65 + Math.floor(i / 26))}${String.fromCharCode(65 + (i % 26))}`;
    const name = ROOM_NAMES[i] ?? `Room ${i + 1}`;
    const hostHandle = SEED_HOSTS[i % SEED_HOSTS.length] ?? "Ada";
    const maxPlayers = 8;
    const playerCount =
      state === "full" ? maxPlayers : state === "mid_match" ? (i % 4) + 2 : (i % 5) + 1;
    const phase =
      state === "open"
        ? "lobby"
        : state === "mid_match"
          ? "playing"
          : i % 2 === 0
            ? "playing"
            : "lobby";
    const card: LobbyCard = {
      code,
      name,
      hostHandle,
      playerCount,
      maxPlayers,
      poolSize: (i % 4) + 1,
      phase,
    };
    cards.set(code, card);
    names.set(code, name);
    if (state !== "full") {
      rooms.set(code, {
        settings: makeSettings({ visibility: "public", maxPlayers }),
        hostId: null,
        name,
        room: null,
        initialPhase: state === "mid_match" ? "playing" : "lobby",
      });
    }
  }
  toViewers({ type: "lobby_cards", cards: [...cards.values()] });
  return json({ cards: [...cards.values()] });
}

addRoom("ABCD", makeSettings({ visibility: "public" }), null);

const server = Bun.serve({
  port: PORT,
  async fetch(request, srv) {
    const url = new URL(request.url);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
    const upgrading = request.headers.get("upgrade")?.toLowerCase() === "websocket";
    if (url.pathname === "/health") return json({ ok: true });
    if (url.pathname === "/__lobby" && request.method === "POST") return seedLobby(request);
    if (url.pathname === "/lobby" && upgrading) {
      return srv.upgrade(request, { data: { kind: "lobby" } })
        ? undefined
        : json({ error: "upgrade failed" }, 400);
    }
    if (url.pathname === "/lobby/cards" && request.method === "GET") {
      if (!authorised(request)) return json(null, 401);
      return json(lobbyCardsResponseSchema.parse({ cards: [...cards.values()] }));
    }
    if (url.pathname === "/rooms" && request.method === "POST") return create(request);
    const match = /^\/rooms\/([A-Z]{4})(?:\/(init|view|close|kick))?$/.exec(url.pathname);
    const code = match?.[1];
    if (!code || !roomCodeSchema.safeParse(code).success) return json({ error: "not_found" }, 404);
    const action = match?.[2];
    if (action === "init" && request.method === "POST") return init(request, code);
    if (action) return admin(request, code, action);
    if (!rooms.has(code)) return json({ error: "not_found" }, 404);
    if (!upgrading) return json({ code });
    const claims = claimsOf(url.searchParams.get("token"));
    const guestParam = url.searchParams.get("guest") === "1";
    const handle = cleanRoomHandle(url.searchParams.get("handle") ?? "") ?? `Guest ${guestNo++}`;
    const user = {
      id: claims?.sub ?? crypto.randomUUID(),
      handle,
      linked: guestParam ? false : claims ? !claims.anonymous : true,
    };
    return srv.upgrade(request, {
      data: { kind: "room", code, conn: crypto.randomUUID(), user },
    })
      ? undefined
      : json({ error: "upgrade failed" }, 400);
  },
  websocket: {
    open(ws) {
      if (ws.data.kind === "lobby") {
        lobbyViewers.add(ws);
        ws.send(JSON.stringify({ type: "hello", protocolVersion: PROTOCOL_VERSION }));
        ws.send(JSON.stringify({ type: "lobby_cards", cards: [...cards.values()] }));
        return;
      }
      const { code, conn, user } = ws.data;
      if (!rooms.has(code)) {
        ws.close();
        return;
      }
      roomOf(code, user.id).join(
        {
          id: conn,
          send: (message: ServerMessage) => ws.send(JSON.stringify(message)),
          close: (closeCode: number) => ws.close(closeCode),
        },
        user,
      );
    },
    message(ws, data) {
      if (ws.data.kind !== "room") return;
      const room = rooms.get(ws.data.code)?.room;
      if (!room) return;
      if (typeof data !== "string") {
        room.receive(ws.data.conn, null);
        return;
      }
      // Accept mock non-empty proofs in the mock server by signing them on the fly,
      // while letting real `body.mac` proofs pass through unchanged to `checkProof`.
      try {
        const parsed = JSON.parse(data) as { type?: unknown; turnId?: unknown; proof?: unknown };
        if (
          parsed?.type === "power_up" &&
          typeof parsed.turnId === "string" &&
          typeof parsed.proof === "string" &&
          parsed.proof.length > 0 &&
          !parsed.proof.includes(".") &&
          parsed.proof !== "malformed" &&
          decodeProof(parsed.proof) === null
        ) {
          const pu: PowerUpId = parsed.proof === "mock:hint" ? "hint" : "peek";
          const iat = Date.now();
          const { code, conn, user } = ws.data;
          const turnId = parsed.turnId;
          void signProof(
            {
              sub: user.id,
              room: code,
              turn: turnId,
              pu,
              iat,
              exp: iat + POWERUP_PROOF_TTL_MS,
              nonce: newProofNonce(),
            },
            proofKey,
          ).then((signed) => {
            rooms
              .get(code)
              ?.room?.receive(conn, JSON.stringify({ type: "power_up", turnId, proof: signed }));
          });
          return;
        }
      } catch {
        // Fall through to room.receive for invalid JSON handling.
      }
      room.receive(ws.data.conn, data);
    },
    close(ws) {
      if (ws.data.kind === "lobby") {
        lobbyViewers.delete(ws);
        return;
      }
      rooms.get(ws.data.code)?.room?.leave(ws.data.conn);
    },
  },
});

process.stdout.write(`mock room server listening on ${server.port}\n`);
