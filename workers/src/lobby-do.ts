import { DurableObject } from "cloudflare:workers";
import {
  type LobbyCard,
  type LobbyMessage,
  lobbyCardSchema,
  PROTOCOL_VERSION,
  PUBLIC_ROOMS_MAX,
  ROOM_NAMES,
} from "@repo/shared/contract";

/** Most browsers watching the Lobby at once; a newer viewer past it is closed. */
export const LOBBY_VIEWERS_MAX = 500;
/** WebSocket "try again later", sent to a viewer past the cap. */
export const LOBBY_FULL_CLOSE_CODE = 1013;

/** A reservation holds a slot while the Room object initialises. */
const RESERVATION_MS = 30_000;

/** ROOM_NAMES in a fixed order seeded by the room code, so names spread across rooms. */
function shuffledNames(code: string): string[] {
  let seed = 2166136261;
  for (const char of code) seed = Math.imul(seed ^ char.charCodeAt(0), 16777619) >>> 0;
  const names = [...ROOM_NAMES] as string[];
  for (let i = names.length - 1; i > 0; i--) {
    seed = Math.imul(seed ^ (seed >>> 15), 2246822519) >>> 0;
    const j = seed % (i + 1);
    [names[i], names[j]] = [names[j] as string, names[i] as string];
  }
  return names;
}

/**
 * The one Lobby object: public room cards, slot reservations and the `PUBLIC_ROOMS_MAX` cap.
 * Room objects write through RPC only; browsers only watch over a hibernating WebSocket.
 */
export class LobbyDO extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.storage.sql.exec(
      "CREATE TABLE IF NOT EXISTS slots (code TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE, card TEXT, expires INTEGER)",
    );
  }

  private sweep(now: number) {
    this.ctx.storage.sql.exec("DELETE FROM slots WHERE card IS NULL AND expires <= ?", now);
  }

  /** The Room_Name for `code`, held for `RESERVATION_MS`, or false when every public slot is taken. */
  async reserve(code: string): Promise<string | false> {
    const now = Date.now();
    this.sweep(now);
    const sql = this.ctx.storage.sql;
    const held = sql
      .exec<{ name: string }>("SELECT name FROM slots WHERE code = ?", code)
      .toArray()[0];
    if (held) {
      sql.exec(
        "UPDATE slots SET expires = ? WHERE code = ? AND card IS NULL",
        now + RESERVATION_MS,
        code,
      );
      return held.name;
    }
    const used = sql.exec<{ name: string }>("SELECT name FROM slots").toArray();
    if (used.length >= PUBLIC_ROOMS_MAX) return false;
    const taken = new Set(used.map((row) => row.name));
    const name = shuffledNames(code).find((candidate) => !taken.has(candidate));
    if (!name) return false;
    sql.exec(
      "INSERT INTO slots (code, name, card, expires) VALUES (?, ?, NULL, ?)",
      code,
      name,
      now + RESERVATION_MS,
    );
    return name;
  }

  /** Lists or updates a reserved room's card under its reserved name. False with no reservation. */
  async upsert(card: LobbyCard): Promise<boolean> {
    const parsed = lobbyCardSchema.safeParse(card);
    if (!parsed.success) return false;
    this.sweep(Date.now());
    const held = this.ctx.storage.sql
      .exec<{ name: string }>("SELECT name FROM slots WHERE code = ?", card.code)
      .toArray()[0];
    if (!held) return false;
    const listed = { ...parsed.data, name: held.name };
    this.ctx.storage.sql.exec(
      "UPDATE slots SET card = ?, expires = NULL WHERE code = ?",
      JSON.stringify(listed),
      card.code,
    );
    this.toViewers({ type: "lobby_card", card: listed });
    return true;
  }

  /** Hides a room's card from viewers but holds its slot and name for `RESERVATION_MS`. */
  async hide(code: string): Promise<void> {
    const sql = this.ctx.storage.sql;
    const held = sql
      .exec<{ card: string | null }>("SELECT card FROM slots WHERE code = ?", code)
      .toArray()[0];
    if (!held) return;
    sql.exec(
      "UPDATE slots SET card = NULL, expires = ? WHERE code = ?",
      Date.now() + RESERVATION_MS,
      code,
    );
    if (held.card) this.toViewers({ type: "lobby_remove", code });
  }

  /** Removes a room's card or reservation and frees its slot and name. */
  async remove(code: string): Promise<void> {
    const listed = this.ctx.storage.sql
      .exec<{ card: string | null }>("SELECT card FROM slots WHERE code = ?", code)
      .toArray()[0];
    this.ctx.storage.sql.exec("DELETE FROM slots WHERE code = ?", code);
    if (listed?.card) this.toViewers({ type: "lobby_remove", code });
  }

  async cards(): Promise<LobbyCard[]> {
    return this.ctx.storage.sql
      .exec<{ card: string }>("SELECT card FROM slots WHERE card IS NOT NULL ORDER BY code")
      .toArray()
      .map((row) => JSON.parse(row.card) as LobbyCard);
  }

  async fetch(request: Request): Promise<Response> {
    if (request.headers.get("upgrade")?.toLowerCase() !== "websocket") {
      return new Response(null, { status: 426 });
    }
    const pair = new WebSocketPair();
    const [client, server] = [pair[0], pair[1]];
    this.ctx.acceptWebSocket(server);
    if (this.ctx.getWebSockets().length > LOBBY_VIEWERS_MAX) {
      server.close(LOBBY_FULL_CLOSE_CODE, "lobby_full");
      return new Response(null, { status: 101, webSocket: client });
    }
    const send = (message: LobbyMessage) => server.send(JSON.stringify(message));
    send({ type: "hello", protocolVersion: PROTOCOL_VERSION });
    send({ type: "lobby_cards", cards: await this.cards() });
    return new Response(null, { status: 101, webSocket: client });
  }

  /** Viewers only listen; anything they send is ignored. */
  async webSocketMessage(): Promise<void> {}

  async webSocketClose(ws: WebSocket, code: number): Promise<void> {
    ws.close(code === 1005 ? 1000 : code);
  }

  async webSocketError(ws: WebSocket): Promise<void> {
    try {
      ws.close(1011);
    } catch {
      // Already closed.
    }
  }

  private toViewers(message: LobbyMessage) {
    const text = JSON.stringify(message);
    for (const ws of this.ctx.getWebSockets()) {
      try {
        ws.send(text);
      } catch {
        // A closing socket is dropped by the runtime.
      }
    }
  }
}
