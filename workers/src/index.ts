import {
  filterText,
  HANDLE_MAX_CHARS,
  lobbyCardsResponseSchema,
  ROOM_THEMES,
  roomCodeSchema,
  roomInitBodySchema,
  roomKickBodySchema,
} from "@repo/shared/contract";
import { verifyAccessToken } from "./auth";
import { USER_HEADERS } from "./headers";
import { LobbyDO } from "./lobby-do";
import { logLine } from "./log";
import { fetchLooks, type Looks } from "./looks";
import { RoomDO } from "./room-do";
import { hasWorkerSecret } from "./secret";

export { LobbyDO, RoomDO };

const json = (body: unknown, status = 200) =>
  new Response(body === null ? null : JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });

/** A user may miss this many room codes per window before probes answer 429. */
const MISSES_MAX = 10;
const MISS_WINDOW_MS = 60_000;
/**
 * Misses per user id and per client IP, so a new guest token from the same address does not reset
 * the budget. shortcut: this lives in one isolate, so a scanner spread over many isolates gets
 * more tries; move the count into a Durable Object when probing shows up in the logs.
 */
const misses = new Map<string, { count: number; since: number }>();

function missKeys(userId: string, request: Request): string[] {
  const ip = request.headers.get("cf-connecting-ip");
  return ip ? [`user:${userId}`, `ip:${ip}`] : [`user:${userId}`];
}

function tooManyMisses(keys: string[], now: number): boolean {
  return keys.some((key) => {
    const entry = misses.get(key);
    return entry !== undefined && now - entry.since < MISS_WINDOW_MS && entry.count >= MISSES_MAX;
  });
}

function recordMiss(keys: string[], now: number) {
  for (const key of keys) {
    const entry = misses.get(key);
    if (!entry || now - entry.since >= MISS_WINDOW_MS) {
      // Drop stale entries so the map cannot grow without bound.
      for (const [k, e] of misses) if (now - e.since >= MISS_WINDOW_MS) misses.delete(k);
      misses.set(key, { count: 1, since: now });
    } else entry.count++;
  }
}

const unauthorized = () => new Response(null, { status: 401 });

/** A display handle from the query, cleaned and clamped; the identity never comes from here. */
function handleFrom(url: URL, userId: string): string {
  const raw = (url.searchParams.get("handle") ?? "").replace(/\p{Cc}/gu, "").trim();
  // Empty, over the contract's length, or masked by the chat filter: show a Ghost name instead.
  if (!raw || raw.length > HANDLE_MAX_CHARS || filterText(raw) !== raw) {
    return `Ghost ${userId.slice(0, 4).toUpperCase()}`;
  }
  return raw;
}

function withUser(
  request: Request,
  user: { id: string; linked: boolean },
  handle: string,
  looks: Looks,
) {
  const headers = new Headers(request.headers);
  for (const name of Object.values(USER_HEADERS)) headers.delete(name);
  headers.set(USER_HEADERS.id, user.id);
  headers.set(USER_HEADERS.linked, String(user.linked));
  headers.set(USER_HEADERS.handle, encodeURIComponent(handle));
  if (looks.character) headers.set(USER_HEADERS.character, looks.character);
  if (looks.pen) headers.set(USER_HEADERS.pen, looks.pen);
  return new Request(request, { headers });
}

async function route(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const upgrading = request.headers.get("upgrade")?.toLowerCase() === "websocket";
  if (url.pathname === "/health" && request.method === "GET") return json({ ok: true });

  if (url.pathname === "/lobby" && upgrading) {
    const user = await verifyAccessToken(url.searchParams.get("token"), env);
    if (!user) return unauthorized();
    return env.LOBBY.getByName("lobby").fetch(request);
  }

  if (url.pathname === "/lobby/cards" && request.method === "GET") {
    if (!hasWorkerSecret(request, env)) return unauthorized();
    const cards = await env.LOBBY.getByName("lobby").cards();
    return json(lobbyCardsResponseSchema.parse({ cards }));
  }

  const admin = /^\/rooms\/([^/]+)\/(init|view|close|kick)$/.exec(url.pathname);
  if (admin) {
    if (!hasWorkerSecret(request, env)) return unauthorized();
    const code = roomCodeSchema.safeParse(admin[1]);
    if (!code.success) return json({ error: "not_found" }, 404);
    const room = env.ROOM.getByName(code.data);
    if (admin[2] === "init" && request.method === "POST") {
      const body = roomInitBodySchema.safeParse(await request.json().catch(() => null));
      const known = new Set(ROOM_THEMES.map((t) => t.id));
      if (!body.success || !body.data.settings.categoryPool.every((id) => known.has(id))) {
        return json({ error: "bad_body" }, 400);
      }
      const outcome = await room.init(code.data, body.data);
      return outcome.status === 201
        ? json({ code: code.data }, 201)
        : json({ code: outcome.code }, 409);
    }
    if (admin[2] === "view" && request.method === "GET") {
      const view = await room.view();
      return view ? json(view) : json({ error: "not_found" }, 404);
    }
    if (admin[2] === "close" && request.method === "POST") {
      return (await room.close()) ? json(null, 204) : json({ error: "not_found" }, 404);
    }
    if (admin[2] === "kick" && request.method === "POST") {
      const body = roomKickBodySchema.safeParse(await request.json().catch(() => null));
      if (!body.success) return json({ error: "bad_body" }, 400);
      return (await room.kick(body.data.userId)) === "kicked"
        ? json(null, 204)
        : json({ error: "not_found" }, 404);
    }
    return json({ error: "not_found" }, 404);
  }

  const match = /^\/rooms\/([^/]+)$/.exec(url.pathname);
  if (match && request.method === "GET") {
    const user = await verifyAccessToken(url.searchParams.get("token"), env);
    if (!user) return unauthorized();
    const now = Date.now();
    const keys = missKeys(user.id, request);
    if (tooManyMisses(keys, now)) return json({ error: "too_many_attempts" }, 429);
    const code = roomCodeSchema.safeParse(match[1]);
    if (!code.success) return json({ error: "not_found" }, 404);
    const room = env.ROOM.getByName(code.data);
    if (!(await room.isLive())) {
      recordMiss(keys, now);
      return json({ error: "not_found" }, 404);
    }
    if (!upgrading) return json({ code: code.data });
    const looks = await fetchLooks(user.id, env);
    return room.fetch(withUser(request, user, handleFrom(url, user.id), looks));
  }

  return json({ error: "not_found" }, 404);
}

export default {
  async fetch(request, env): Promise<Response> {
    const response = await route(request, env);
    logLine({
      method: request.method,
      path: new URL(request.url).pathname,
      status: response.status,
    });
    return response;
  },
} satisfies ExportedHandler<Env>;
