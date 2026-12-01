import {
  type ClientMessage,
  type LobbyCard,
  type MessageOf,
  type Player,
  PROTOCOL_VERSION,
  type RoomErrorCode,
  type RoomPhase,
  type RoomSettings,
  roomSettingsSchema,
  type ServerMessage,
  type Standing,
  TURN_PAUSE_MS,
  type Turn,
} from "@repo/shared/contract";
import type { Clock } from "../realtime/clock";
import { makeSettings } from "./room-fixtures";

/** Themes the mock deals from; the real Worker reads the committed prompt data instead. */
const MOCK_THEMES = [
  {
    id: "spk-witch",
    prompt: "What's in the witch's cupboard?",
    classes: ["broom", "mushroom", "cat", "owl", "hat", "hourglass", "key", "teapot", "spider"],
  },
  {
    id: "spk-storm",
    prompt: "Stormy night out there",
    classes: ["moon", "star", "lightning", "cloud", "tornado", "rain", "mountain", "tree"],
  },
] as const;

const BOT_THINK_MS = 2500;
const BOT_ID = "b0b0b0b0-0000-4000-8000-00000000b0b0";
const RESULTS_HOLD_MS = 6000;

export interface MockConnection {
  id: string;
  send(message: ServerMessage): void;
}

export interface MockRoom {
  join(connection: MockConnection, handle: string): void;
  leave(id: string): void;
  receive(id: string, message: ClientMessage): void;
  card(): LobbyCard;
  /** Calls `listener` whenever the lobby card may have changed. */
  onChange(listener: () => void): void;
  dispose(): void;
}

interface Slot extends Player {
  bot: boolean;
}

/**
 * A small in-memory stand-in for one Room_DO: lobby, hot-potato turns with a fuse, hearts,
 * rejected submits, results and the credit message. It speaks the room protocol only, so the
 * real transport and screens run against it unchanged. Bots fill a room to three players.
 */
export function createMockRoom(options: {
  code: string;
  clock: Clock;
  settings?: RoomSettings;
}): MockRoom {
  const { code, clock } = options;
  let settings = options.settings ?? makeSettings();
  const connections = new Map<string, MockConnection>();
  const slots: Slot[] = [];
  let hostId = "";
  let phase: RoomPhase = "lobby";
  let tombstones: string[] = [];
  let turn: (Turn & { ended: boolean }) | null = null as (Turn & { ended: boolean }) | null;
  let turnNo = 0;
  let order: string[] = [];
  let opLog: MessageOf<ClientMessage, "stroke">["ops"] = [];
  let fuseStarted = 0;
  let matchNo = 0;
  const cancels: (() => void)[] = [];
  const changeListeners: (() => void)[] = [];

  const changed = () => {
    for (const l of changeListeners) l();
  };
  const later = (fn: () => void, ms: number) => cancels.push(clock.setTimeout(fn, ms));
  const broadcast = (message: ServerMessage, except?: string) => {
    for (const c of connections.values()) if (c.id !== except) c.send(message);
  };
  const players = (): Player[] => slots.map(({ bot: _bot, ...p }) => p);
  const slot = (id: string) => slots.find((s) => s.id === id);
  const presence = () => {
    broadcast({ type: "presence", players: players(), hostId });
    changed();
  };
  const fail = (id: string, errorCode: RoomErrorCode) =>
    connections.get(id)?.send({ type: "error", code: errorCode });

  const snapshot = (): ServerMessage => ({
    type: "snapshot",
    code,
    name: settings.visibility === "public" ? "Creaky Attic" : null,
    phase,
    hostId,
    settings,
    players: players(),
    tombstones,
    turn,
    fuseRemainingMs:
      turn && !turn.ended ? Math.max(0, turn.fuseMs - (clock.now() - fuseStarted)) : null,
    strokes: [],
    nextSeq: 0,
  });

  const standings = (): Standing[] =>
    [...slots]
      .sort((a, b) => b.points - a.points || b.hearts - a.hearts)
      .map((s, i) => ({
        playerId: s.id,
        handle: s.handle,
        place: i + 1,
        points: s.points,
        answers: s.answers,
        linked: s.linked,
      }));

  const living = () => order.filter((id) => (slot(id)?.hearts ?? 0) > 0);

  const endMatch = (reason: "last_standing" | "max_points" | "pool_exhausted") => {
    phase = "ended";
    const table = standings();
    const matchId = `match-${++matchNo}`;
    broadcast({
      type: "match_end",
      matchId,
      reason,
      winnerId: table[0]?.playerId ?? null,
      standings: table,
    });
    later(() => {
      const credited = slots
        .filter((s) => s.linked && !s.bot)
        .map((s) => ({ playerId: s.id, points: Math.floor(s.points / 10) }));
      broadcast({ type: "match_credited", matchId, credited });
    }, 300);
    later(() => {
      phase = "lobby";
      turn = null;
      for (const s of slots) {
        s.ready = s.bot;
        s.out = false;
      }
      broadcast(snapshot());
      changed();
    }, RESULTS_HOLD_MS);
    changed();
  };

  const settle = (outcome: "confirmed" | "timed_out", label: string | null) => {
    if (!turn || turn.ended) return;
    turn.ended = true;
    const holder = slot(turn.holderId);
    if (holder) {
      if (outcome === "confirmed" && label) {
        const bonus = Math.min(200, (turn.classes.indexOf(label) % 6) * 40);
        holder.points += 100 + bonus;
        holder.answers += 1;
        tombstones = [...tombstones, label];
      } else {
        holder.hearts = Math.max(0, holder.hearts - 1);
        holder.out = holder.hearts === 0;
      }
    }
    broadcast({
      type: "turn_result",
      turnId: turn.turnId,
      outcome,
      tombstone: outcome === "confirmed" ? label : null,
      points: Object.fromEntries(slots.map((s) => [s.id, s.points])),
      hearts: Object.fromEntries(slots.map((s) => [s.id, s.hearts])),
      out: slots.filter((s) => s.out).map((s) => s.id),
      standings: standings(),
    });
    const capped = settings.maxPoints !== null && (holder?.points ?? 0) >= settings.maxPoints;
    if (living().length <= 1 || capped) {
      later(() => endMatch(capped ? "max_points" : "last_standing"), TURN_PAUSE_MS);
    } else {
      later(nextTurn, TURN_PAUSE_MS);
    }
  };

  const nextTurn = () => {
    const alive = living();
    if (phase !== "playing" || alive.length === 0) return;
    const previous = turn?.holderId;
    const start = previous ? order.indexOf(previous) : -1;
    let holderId = alive[0] as string;
    for (let step = 1; step <= order.length; step++) {
      const candidate = order[(start + step) % order.length] as string;
      if (alive.includes(candidate)) {
        holderId = candidate;
        break;
      }
    }
    const wrapped = previous !== undefined && order.indexOf(holderId) <= start;
    const lap = (turn?.lap ?? 0) + (wrapped ? 1 : 0);
    const theme = MOCK_THEMES[Math.floor(turnNo / 4) % MOCK_THEMES.length] ?? MOCK_THEMES[0];
    if (turnNo > 0 && turnNo % 4 === 0) {
      broadcast({
        type: "category_change",
        themeId: theme.id,
        prompt: theme.prompt,
        classes: [...theme.classes],
      });
    }
    const fuseMs = Math.max(6, settings.fuseSeconds - settings.fuseShrinkSeconds * lap) * 1000;
    turnNo += 1;
    turn = {
      turnId: `turn-${turnNo}`,
      holderId,
      themeId: theme.id,
      prompt: theme.prompt,
      classes: [...theme.classes],
      lap,
      fuseMs,
      seq: turnNo,
      powerUpUsed: false,
      ended: false,
    };
    opLog = [];
    fuseStarted = clock.now();
    const { ended: _ended, ...wire } = turn;
    broadcast({ type: "turn_start", ...wire });
    const id = turn.turnId;
    later(() => {
      if (turn?.turnId === id) settle("timed_out", null);
    }, fuseMs);
    if (slot(holderId)?.bot) {
      later(() => {
        if (turn?.turnId !== id || turn.ended) return;
        const free = turn.classes.filter((c) => !tombstones.includes(c));
        settle("confirmed", free[0] ?? null);
      }, BOT_THINK_MS);
    }
    changed();
  };

  const start = (id: string) => {
    if (id !== hostId) return fail(id, "not_host");
    if (phase !== "lobby") return fail(id, "settings_locked");
    const humans = slots.filter((s) => !s.bot);
    if (humans.some((s) => !s.ready && s.id !== hostId) || slots.length < 2) {
      return fail(id, "cannot_start");
    }
    for (const s of slots) {
      s.hearts = settings.startingLives;
      s.points = 0;
      s.answers = 0;
      s.out = false;
    }
    tombstones = [];
    order = slots.map((s) => s.id);
    turn = null;
    turnNo = 0;
    phase = "playing";
    broadcast(snapshot());
    nextTurn();
  };

  return {
    join(connection, handle) {
      if (slots.filter((s) => s.connected).length >= settings.maxPlayers) {
        connection.send({ type: "error", code: "room_full" });
        return;
      }
      connections.set(connection.id, connection);
      if (!slot(connection.id)) {
        slots.push({
          id: connection.id,
          handle,
          character: "ghost",
          pen: "plain-crayon",
          hearts: settings.startingLives,
          points: 0,
          answers: 0,
          joinedAt: clock.now(),
          ready: false,
          out: false,
          connected: true,
          linked: true,
          bot: false,
        });
      }
      if (!hostId) hostId = connection.id;
      if (slots.length === 1) {
        slots.push({
          id: BOT_ID,
          handle: "Bix",
          character: "ghost",
          pen: "plain-crayon",
          joinedAt: clock.now(),
          hearts: settings.startingLives,
          points: 0,
          answers: 0,
          ready: true,
          out: false,
          connected: true,
          linked: false,
          bot: true,
        });
      }
      connection.send({
        type: "hello",
        protocolVersion: PROTOCOL_VERSION,
        playerId: connection.id,
        hostId,
      });
      connection.send(snapshot());
      if (turn && !turn.ended && opLog.length > 0) {
        connection.send({ type: "stroke", turnId: turn.turnId, seq: 0, ops: opLog.slice(0, 64) });
      }
      presence();
    },
    leave(id) {
      connections.delete(id);
      const s = slot(id);
      if (phase === "lobby") slots.splice(slots.indexOf(s as Slot), 1);
      else if (s) s.connected = false;
      if (id === hostId) {
        hostId = slots.find((p) => !p.bot && p.connected)?.id ?? "";
      }
      presence();
    },
    receive(id, message) {
      const sender = slot(id);
      if (!sender) return;
      switch (message.type) {
        case "ready":
          sender.ready = message.ready;
          presence();
          break;
        case "settings": {
          if (id !== hostId) return fail(id, "not_host");
          if (phase !== "lobby") return fail(id, "settings_locked");
          const parsed = roomSettingsSchema.safeParse(message.settings);
          if (!parsed.success || parsed.data.maxPlayers < slots.length) {
            return fail(id, "invalid_settings");
          }
          settings = parsed.data;
          broadcast({ type: "settings", settings });
          changed();
          break;
        }
        case "start":
          start(id);
          break;
        case "stroke":
          if (turn && !turn.ended && turn.turnId === message.turnId && turn.holderId === id) {
            opLog.push(...message.ops);
            broadcast(message, id);
          }
          break;
        case "guess":
          if (turn && !turn.ended && turn.turnId === message.turnId && turn.holderId === id) {
            broadcast(message, id);
          }
          break;
        case "submit": {
          if (!turn || turn.ended || turn.turnId !== message.turnId || turn.holderId !== id) return;
          const ok = turn.classes.includes(message.label) && !tombstones.includes(message.label);
          if (ok) settle("confirmed", message.label);
          else
            connections
              .get(id)
              ?.send({ type: "submit_rejected", turnId: turn.turnId, reason: "off_theme" });
          break;
        }
        case "chat":
          if (settings.chatEnabled) {
            broadcast({
              type: "chat",
              from: id,
              handle: sender.handle,
              text: message.text,
              at: clock.now(),
            });
          }
          break;
        case "sync_request":
          connections.get(id)?.send(snapshot());
          if (turn && !turn.ended && opLog.length > 0) {
            connections
              .get(id)
              ?.send({ type: "stroke", turnId: turn.turnId, seq: 0, ops: opLog.slice(0, 64) });
          }
          break;
      }
    },
    card() {
      return {
        code,
        name: "Creaky Attic",
        hostHandle: slot(hostId)?.handle ?? "Host",
        playerCount: slots.filter((s) => s.connected).length,
        maxPlayers: settings.maxPlayers,
        poolSize: settings.categoryPool.length,
        phase: phase === "lobby" ? "lobby" : "playing",
      };
    },
    onChange(listener) {
      changeListeners.push(listener);
    },
    dispose() {
      for (const cancel of cancels) cancel();
      cancels.length = 0;
    },
  };
}
