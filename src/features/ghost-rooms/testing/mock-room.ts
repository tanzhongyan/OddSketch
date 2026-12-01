import {
  type AdminRoomView,
  checkProof,
  clientMessageSchema,
  initialRoomState,
  type LobbyCard,
  lobbyCardOf,
  type ProofKey,
  ROOM_POINTS_RATE,
  ROOM_THEMES,
  ROOM_WIN_BONUS,
  type RoomEffect,
  type RoomInput,
  type RoomSettings,
  type RoomState,
  readMessage,
  type ServerMessage,
  stepRoom,
  type TimerKind,
  unusedClasses,
} from "@repo/shared/contract";
import type { Clock } from "../realtime/clock";

const BOT_THINK_MS = 2500;
const CREDIT_DELAY_MS = 300;
const BOT = { id: "b0b0b0b0-0000-4000-8000-00000000b0b0", handle: "Bix", linked: false };
const BOT_CONN = "bot";

export interface MockConnection {
  id: string;
  send(message: ServerMessage): void;
  close(code: number): void;
}

export interface MockLobby {
  /** The Room_Name for a public room, or null when the public rooms are full. */
  reserve(code: string): string | null;
  update(code: string, card: LobbyCard | null): void;
}

export interface MockRoom {
  join(connection: MockConnection, user: { id: string; handle: string; linked: boolean }): void;
  leave(connectionId: string): void;
  /** One raw WebSocket text frame from a connection. */
  receive(connectionId: string, raw: unknown): void;
  card(): LobbyCard | null;
  view(): AdminRoomView;
  hasPlayer(userId: string): boolean;
  close(): void;
  kick(userId: string): void;
  dispose(): void;
}

/**
 * A stand-in for one Room object: it runs the contract's room machine with in-memory timers,
 * plain sockets and a bot named Bix, and answers the match result itself the way the app would.
 */
export function createMockRoom(options: {
  code: string;
  clock: Clock;
  settings: RoomSettings;
  hostId: string;
  name: string | null;
  lobby: MockLobby;
  proofKey: ProofKey;
  random?: () => number;
}): MockRoom {
  const { code, clock, lobby, proofKey } = options;
  const deps = { random: options.random ?? Math.random, themes: ROOM_THEMES };
  let state: RoomState = initialRoomState(
    code,
    options.settings,
    options.hostId,
    options.name,
    clock.now(),
  );
  const connections = new Map<string, MockConnection>();
  const timers = new Map<TimerKind, () => void>();
  const pending = new Set<() => void>();
  let disposed = false;

  const later = (fn: () => void, ms: number) => {
    const cancel = clock.setTimeout(() => {
      pending.delete(cancel);
      fn();
    }, ms);
    pending.add(cancel);
  };

  const bot = (message: ServerMessage) => {
    if (message.type !== "turn_start" || message.holderId !== BOT.id) return;
    later(() => {
      const turn = state.turn;
      if (!turn || turn.turnId !== message.turnId || turn.decided) return;
      const theme = ROOM_THEMES.find((t) => t.id === turn.themeId);
      const label = theme ? unusedClasses(theme, state.tombstones)[0] : undefined;
      if (label) {
        step({
          kind: "message",
          conn: BOT_CONN,
          message: { type: "submit", turnId: turn.turnId, label, confidence: 0.5 },
          now: clock.now(),
        });
      }
    }, BOT_THINK_MS);
  };

  const deliver = (conn: string, message: ServerMessage) => {
    if (conn === BOT_CONN) bot(message);
    else connections.get(conn)?.send(message);
  };

  const run = (effect: RoomEffect) => {
    switch (effect.kind) {
      case "send":
        return deliver(effect.conn, effect.message);
      case "broadcast":
        for (const conn of [BOT_CONN, ...connections.keys()]) {
          if (conn !== effect.except && (conn !== BOT_CONN || state.conns[BOT_CONN])) {
            deliver(conn, effect.message);
          }
        }
        return;
      case "close": {
        const connection = connections.get(effect.conn);
        connections.delete(effect.conn);
        connection?.close(effect.code);
        return;
      }
      case "timer": {
        timers.get(effect.timer)?.();
        timers.delete(effect.timer);
        if (effect.at === null) return;
        const timer = effect.timer;
        timers.set(
          timer,
          clock.setTimeout(
            () => {
              timers.delete(timer);
              step({ kind: "deadline", timer, now: clock.now() });
            },
            Math.max(0, effect.at - clock.now()),
          ),
        );
        return;
      }
      case "lobby":
        return lobby.update(code, effect.card);
      case "reserve": {
        const name = lobby.reserve(code);
        return step({
          kind: "reserved",
          conn: effect.conn,
          settings: effect.settings,
          name,
          now: clock.now(),
        });
      }
      case "result": {
        const { matchId, winnerId, standings } = effect.body;
        const credited = standings
          .filter((s) => s.linked)
          .map((s) => ({
            playerId: s.playerId,
            points:
              Math.floor(s.points / ROOM_POINTS_RATE) +
              (s.playerId === winnerId ? ROOM_WIN_BONUS : 0),
          }));
        later(() => step({ kind: "credited", matchId, credited }), CREDIT_DELAY_MS);
        return;
      }
      case "destroy":
        for (const cancel of timers.values()) cancel();
        timers.clear();
        return;
      case "void":
      case "persist":
        return;
    }
  };

  function step(input: RoomInput) {
    if (disposed) return;
    const result = stepRoom(state, input, deps);
    state = result.state;
    for (const effect of result.effects) run(effect);
  }

  const now = () => clock.now();

  return {
    join(connection, user) {
      connections.set(connection.id, connection);
      step({ kind: "join", conn: connection.id, user, now: now() });
      if (!state.conns[BOT_CONN] && state.phase === "lobby" && state.players.length === 1) {
        step({ kind: "join", conn: BOT_CONN, user: BOT, now: now() });
        step({
          kind: "message",
          conn: BOT_CONN,
          message: { type: "ready", ready: true },
          now: now(),
        });
      }
    },
    leave(connectionId) {
      connections.delete(connectionId);
      step({ kind: "leave", conn: connectionId, now: now() });
    },
    receive(connectionId, raw) {
      const read = readMessage(clientMessageSchema, raw);
      if (!read.ok) {
        step({ kind: "bad_frame", conn: connectionId, reason: read.reason, now: now() });
        return;
      }
      const message = read.message;
      if (message.type === "power_up") {
        const at = now();
        void checkProof(message.proof, proofKey, Date.now()).then((proof) =>
          step({ kind: "proof", conn: connectionId, turnId: message.turnId, proof, now: at }),
        );
        return;
      }
      step({ kind: "message", conn: connectionId, message, now: now() });
    },
    card: () => lobbyCardOf(state),
    view: () => ({
      code: state.code,
      name: state.name,
      hostId: state.hostId,
      settings: state.settings,
      phase: state.phase,
      players: state.players.map((p) => ({
        id: p.id,
        handle: p.handle,
        hearts: p.hearts,
        linked: p.linked,
      })),
    }),
    hasPlayer: (userId) => state.players.some((p) => p.id === userId),
    close: () => step({ kind: "admin", action: "close" }),
    kick: (userId) => step({ kind: "admin", action: "kick", userId, now: now() }),
    dispose() {
      disposed = true;
      for (const cancel of [...timers.values(), ...pending]) cancel();
      timers.clear();
      pending.clear();
    },
  };
}
