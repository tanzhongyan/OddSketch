import { DurableObject } from "cloudflare:workers";
import {
  type AdminRoomView,
  adminViewOf,
  checkProof,
  clientMessageSchema,
  initialRoomState,
  lobbyCardOf,
  type MatchResultBody,
  ROOM_THEMES,
  type RoomEffect,
  type RoomInitBody,
  type RoomInput,
  type RoomState,
  readMessage,
  stepRoom,
  type TimerKind,
} from "@repo/shared/contract";
import { USER_HEADERS } from "./headers";
import { logLine } from "./log";
import { proofKey } from "./proof";
import { deliver } from "./result-client";
import { RoomStorage } from "./room-storage";

interface Attachment {
  conn: string;
  userId: string;
  handle: string;
  linked: boolean;
  character?: string;
  pen?: string;
}

export type InitOutcome =
  | { status: 201 }
  | { status: 409; code: "room_exists" | "public_rooms_full" };

const deps = { random: Math.random, themes: ROOM_THEMES };

/**
 * One room. It runs the contract's room machine and turns its effects into socket sends and
 * closes, Lobby calls, one alarm at the earliest deadline, and SQLite writes. It reads no database.
 */
export class RoomDO extends DurableObject<Env> {
  private readonly store: RoomStorage;
  private state: RoomState | null = null;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.store = new RoomStorage(ctx.storage.sql);
    ctx.blockConcurrencyWhile(async () => {
      this.state = this.store.load();
      await this.recover();
    });
  }

  /**
   * After a restart that dropped every socket, deadlines that came due run first, the players
   * leave, and a turn still running starts over.
   */
  private async recover() {
    if (!this.state || this.ctx.getWebSockets().length > 0) return;
    const now = Date.now();
    await this.runDue(now);
    for (const conn of Object.keys(this.state?.conns ?? {})) {
      await this.apply({ kind: "leave", conn, now });
    }
    await this.apply({ kind: "restart", now });
  }

  /** True once the app has initialised this room. */
  async isLive(): Promise<boolean> {
    return this.state !== null;
  }

  async init(code: string, body: RoomInitBody): Promise<InitOutcome> {
    return this.ctx.blockConcurrencyWhile(() => this.initOnce(code, body));
  }

  private async initOnce(code: string, body: RoomInitBody): Promise<InitOutcome> {
    if (this.state) return { status: 409, code: "room_exists" };
    let name: string | null = null;
    if (body.settings.visibility === "public") {
      const reserved = await this.lobby().reserve(code);
      if (reserved === false) return { status: 409, code: "public_rooms_full" };
      name = reserved;
    }
    const state = initialRoomState(code, body.settings, body.hostId, name, Date.now());
    this.state = state;
    this.store.save(state);
    const card = lobbyCardOf(state);
    if (card) await this.lobby().upsert(card);
    await this.schedule();
    return { status: 201 };
  }

  async view(): Promise<AdminRoomView | null> {
    return this.state ? adminViewOf(this.state) : null;
  }

  /** Closes every socket with `room_closed`, unlists the room and clears its state. False when unknown. */
  async close(): Promise<boolean> {
    if (!this.state) return false;
    await this.apply({ kind: "admin", action: "close" });
    return true;
  }

  async kick(userId: string): Promise<"kicked" | "not_found"> {
    if (!this.state?.players.some((p) => p.id === userId)) return "not_found";
    await this.apply({ kind: "admin", action: "kick", userId, now: Date.now() });
    return "kicked";
  }

  async fetch(request: Request): Promise<Response> {
    if (!this.state || request.headers.get("upgrade")?.toLowerCase() !== "websocket") {
      return new Response(null, { status: 404 });
    }
    const userId = request.headers.get(USER_HEADERS.id);
    if (!userId) return new Response(null, { status: 401 });
    const attachment: Attachment = {
      conn: crypto.randomUUID(),
      userId,
      handle: decodeURIComponent(request.headers.get(USER_HEADERS.handle) ?? "Ghost"),
      linked: request.headers.get(USER_HEADERS.linked) === "true",
      character: request.headers.get(USER_HEADERS.character) ?? undefined,
      pen: request.headers.get(USER_HEADERS.pen) ?? undefined,
    };
    const pair = new WebSocketPair();
    const [client, server] = [pair[0], pair[1]];
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment(attachment);
    await this.apply({
      kind: "join",
      conn: attachment.conn,
      user: {
        id: userId,
        handle: attachment.handle,
        linked: attachment.linked,
        character: attachment.character,
        pen: attachment.pen,
      },
      now: Date.now(),
    });
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, data: string | ArrayBuffer): Promise<void> {
    const attachment = ws.deserializeAttachment() as Attachment | null;
    if (!attachment) return;
    const { conn } = attachment;
    const now = Date.now();
    const read = readMessage(clientMessageSchema, data);
    if (!read.ok) return this.apply({ kind: "bad_frame", conn, reason: read.reason, now });
    const message = read.message;
    if (message.type === "power_up") {
      const proof = await checkProof(message.proof, await proofKey(this.env), now);
      return this.apply({ kind: "proof", conn, turnId: message.turnId, proof, now: Date.now() });
    }
    await this.apply({ kind: "message", conn, message, now });
  }

  async webSocketClose(ws: WebSocket): Promise<void> {
    await this.dropSocket(ws);
  }

  async webSocketError(ws: WebSocket): Promise<void> {
    await this.dropSocket(ws);
  }

  private async dropSocket(ws: WebSocket) {
    const attachment = ws.deserializeAttachment() as Attachment | null;
    if (attachment) await this.apply({ kind: "leave", conn: attachment.conn, now: Date.now() });
  }

  async alarm(): Promise<void> {
    const now = Date.now();
    await this.runDue(now);
    await this.deliverDue(now);
    await this.schedule();
  }

  /** Fires every machine deadline at or before `now`, earliest first. */
  private async runDue(now: number) {
    for (;;) {
      const due = Object.entries(this.state?.timers ?? {})
        .filter(([, at]) => at !== undefined && at <= now)
        .sort((a, b) => (a[1] ?? 0) - (b[1] ?? 0))[0];
      if (!due) break;
      await this.apply({ kind: "deadline", timer: due[0] as TimerKind, now });
    }
  }

  /** Sends the stored result and void calls that are due, keeping failures for a later retry. */
  private async deliverDue(now: number) {
    for (const row of this.store.due(now)) {
      const outcome = await deliver(row, this.env, now);
      if (outcome.kind === "retry") {
        this.store.retryAt(row.id, row.attempts + 1, outcome.at);
        continue;
      }
      if (outcome.kind === "drop") this.store.fail(row);
      else this.store.drop(row.id);
      if (outcome.kind === "done" && outcome.credited && row.kind === "result") {
        const { matchId } = JSON.parse(row.body) as MatchResultBody;
        await this.apply({ kind: "credited", matchId, credited: outcome.credited });
      }
    }
  }

  /** Steps the machine, saves the state and runs every effect in order. */
  private async apply(input: RoomInput) {
    if (!this.state) return;
    const { state, effects } = stepRoom(this.state, input, deps);
    this.state = state;
    const quiet = input.kind === "message" && ["stroke", "guess"].includes(input.message.type);
    if (!quiet) this.store.save(state);
    for (const effect of effects) await this.run(effect);
    await this.schedule();
  }

  private sockets(): Map<string, WebSocket> {
    const byConn = new Map<string, WebSocket>();
    for (const ws of this.ctx.getWebSockets()) {
      const attachment = ws.deserializeAttachment() as Attachment | null;
      if (attachment) byConn.set(attachment.conn, ws);
    }
    return byConn;
  }

  private lobby() {
    return this.env.LOBBY.getByName("lobby");
  }

  private async run(effect: RoomEffect) {
    switch (effect.kind) {
      case "send":
        this.sockets().get(effect.conn)?.send(JSON.stringify(effect.message));
        return;
      case "broadcast": {
        const text = JSON.stringify(effect.message);
        for (const [conn, ws] of this.sockets()) if (conn !== effect.except) trySend(ws, text);
        return;
      }
      case "close": {
        const ws = this.sockets().get(effect.conn);
        if (ws) {
          ws.serializeAttachment(null);
          ws.close(effect.code);
        }
        return;
      }
      case "lobby":
        if (!this.state) return;
        if (effect.card) await this.lobby().upsert(effect.card);
        else if (effect.hold) await this.lobby().hide(this.state.code);
        else await this.lobby().remove(this.state.code);
        return;
      case "reserve": {
        if (!this.state) return;
        const reserved = await this.lobby().reserve(this.state.code);
        await this.apply({
          kind: "reserved",
          conn: effect.conn,
          settings: effect.settings,
          name: reserved === false ? null : reserved,
          now: Date.now(),
        });
        return;
      }
      case "result":
        this.store.enqueue("result", effect.body, Date.now());
        return;
      case "void":
        this.store.enqueueVoid(effect.body, Date.now());
        return;
      case "destroy":
        this.store.clearRoom();
        this.state = null;
        logLine({ event: "room_destroyed" });
        return;
      case "timer":
      case "persist":
        return;
    }
  }

  /** Keeps one alarm at the earliest machine deadline or pending delivery. */
  private async schedule() {
    const times = [
      ...Object.values(this.state?.timers ?? {}).filter((at): at is number => at !== undefined),
      this.store.nextPendingAt(),
    ].filter((at): at is number => at !== null);
    if (times.length === 0) await this.ctx.storage.deleteAlarm();
    else await this.ctx.storage.setAlarm(Math.min(...times));
  }
}

function trySend(ws: WebSocket, text: string) {
  try {
    ws.send(text);
  } catch {
    // The runtime reports the close through webSocketClose.
  }
}
