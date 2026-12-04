import { describe, expect, it } from "vitest";
import { RECONNECT_GRACE_MS } from "../rates";
import type { ClientMessage, ServerMessage } from "../room-messages";
import { defaultSettings, type RoomSettings } from "../room-settings";
import {
  checkProof,
  EMPTY_ROOM_CARD_MS,
  INVALID_FRAMES_MAX,
  initialRoomState,
  lobbyCardOf,
  MESSAGES_PER_SECOND_MAX,
  type ProofResult,
  type RoomEffect,
  type RoomInput,
  type RoomState,
  stepRoom,
  uuidFrom,
} from "./room-machine";
import type { RoomTheme } from "./room-themes";

const themes: RoomTheme[] = [
  {
    id: "garden",
    prompt: "Something in the garden",
    classes: ["flower", "bush", "snail", "tree", "rake", "bird", "worm", "pond"].map(
      (label, i) => ({
        label,
        tier: ([1, 1, 2, 3, 3, 4, 5, 6] as const)[i] ?? 1,
      }),
    ),
  },
  {
    id: "kitchen",
    prompt: "Something in the kitchen",
    classes: ["cup", "fork", "spoon", "knife", "teapot", "oven", "bowl", "pan"].map((label) => ({
      label,
      tier: 1,
    })),
  },
  {
    id: "tiny",
    prompt: "Tiny things",
    classes: ["ant", "bee", "pin", "dot", "key"].map((label) => ({ label, tier: 1 })),
  },
];

const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const C = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

const settingsOf = (over: Partial<RoomSettings> = {}): RoomSettings => ({
  ...defaultSettings(["garden", "kitchen"]),
  fuseSeconds: 15,
  visibility: "private",
  ...over,
});

function harness(over: Partial<RoomSettings> = {}, name: string | null = null) {
  let state: RoomState = initialRoomState("ABCD", settingsOf(over), A, name, 0);
  let now = 1000;
  let effects: RoomEffect[] = [];
  const deps = { random: () => 0, themes };
  const step = (input: RoomInput) => {
    const result = stepRoom(state, input, deps);
    state = result.state;
    effects.push(...result.effects);
    return result.effects;
  };
  const join = (
    conn: string,
    id: string,
    handle = conn,
    linked = true,
    looks: { character?: string; pen?: string } = {},
  ) => step({ kind: "join", conn, user: { id, handle, linked, ...looks }, now });
  const send = (conn: string, message: ClientMessage) =>
    step({ kind: "message", conn, message, now });
  const advance = (ms: number) => {
    now += ms;
    for (;;) {
      const due = Object.entries(state.timers)
        .filter(([, at]) => (at ?? Number.POSITIVE_INFINITY) <= now)
        .sort((a, b) => (a[1] ?? 0) - (b[1] ?? 0))[0];
      if (!due) return;
      step({ kind: "deadline", timer: due[0] as never, now });
    }
  };
  /** Messages a connection received, from sends and broadcasts. */
  const inbox = (conn: string): ServerMessage[] =>
    effects.flatMap((e) =>
      e.kind === "send" && e.conn === conn
        ? [e.message]
        : e.kind === "broadcast" && e.except !== conn
          ? [e.message]
          : [],
    );
  const last = <T extends ServerMessage["type"]>(conn: string, type: T) =>
    inbox(conn)
      .filter((m) => m.type === type)
      .at(-1) as Extract<ServerMessage, { type: T }> | undefined;
  const of = <K extends RoomEffect["kind"]>(kind: K) =>
    effects.filter((e) => e.kind === kind) as Extract<RoomEffect, { kind: K }>[];
  const startMatch = (...ready: string[]) => {
    for (const conn of ready) send(conn, { type: "ready", ready: true });
    send("a", { type: "start" });
    return last("a", "turn_start");
  };
  return {
    get state() {
      return state;
    },
    get now() {
      return now;
    },
    reset: () => {
      effects = [];
    },
    step,
    join,
    send,
    advance,
    inbox,
    last,
    of,
    startMatch,
  };
}

const proofFor = (
  turn: string,
  over: Partial<Extract<ProofResult, { ok: true }>["claims"]> = {},
): ProofResult => ({
  ok: true,
  claims: {
    sub: A,
    room: "ABCD",
    turn,
    pu: "hint",
    iat: 0,
    exp: 10_000_000,
    nonce: "AAECAwQFBgcICQoLDA0ODw",
    ...over,
  },
});

describe("joining", () => {
  it("seats a player with the looks the Worker passes, and the defaults without them", () => {
    const h = harness();
    h.join("a", A, "Ada", true, { character: "lil-cloud", pen: "comet-crayon" });
    h.join("b", B, "Bo");
    expect(h.state.players.find((p) => p.id === A)).toMatchObject({
      character: "lil-cloud",
      pen: "comet-crayon",
    });
    expect(h.state.players.find((p) => p.id === B)).toMatchObject({
      character: "ghost",
      pen: "plain-crayon",
    });
  });

  it("greets with hello then a snapshot, and broadcasts presence", () => {
    const h = harness();
    h.join("a", A, "Ada");
    expect(h.inbox("a").map((m) => m.type)).toEqual(["hello", "snapshot", "presence"]);
    expect(h.last("a", "hello")).toMatchObject({ protocolVersion: 1, playerId: A, hostId: A });
    expect(h.last("a", "snapshot")).toMatchObject({ code: "ABCD", name: null, phase: "lobby" });
  });

  it("replaces an older socket of the same user and keeps one player", () => {
    const h = harness();
    h.join("a1", A);
    h.join("a2", A);
    expect(h.of("close")).toEqual([{ kind: "close", conn: "a1", code: 4009 }]);
    expect(h.state.players).toHaveLength(1);
  });

  it("refuses a join past maxPlayers with room_full", () => {
    const h = harness({ maxPlayers: 2 });
    h.join("a", A);
    h.join("b", B);
    h.join("c", C);
    expect(h.last("c", "error")?.code).toBe("room_full");
    expect(h.state.players.map((p) => p.id)).toEqual([A, B]);
  });

  it("hands the host role on when the host leaves the lobby, and not back on return", () => {
    const h = harness();
    h.join("a", A);
    h.join("b", B);
    h.step({ kind: "leave", conn: "a", now: h.now });
    expect(h.state.hostId).toBe(B);
    h.join("a2", A);
    expect(h.state.hostId).toBe(B);
  });
});

describe("lobby rules", () => {
  it("lets only the host start, needs 2 players all ready, and a pool big enough", () => {
    const h = harness();
    h.join("a", A);
    h.send("a", { type: "start" });
    expect(h.last("a", "error")?.code).toBe("cannot_start");
    h.join("b", B);
    h.send("b", { type: "start" });
    expect(h.last("b", "error")?.code).toBe("not_host");
    h.send("a", { type: "start" });
    expect(h.last("a", "error")?.code).toBe("cannot_start");
    expect(h.startMatch("b")?.holderId).toBe(A);
  });

  it("refuses to start with only small themes and 3 players", () => {
    const h = harness({ categoryPool: ["tiny"] });
    h.join("a", A);
    h.join("b", B);
    h.join("c", C);
    h.startMatch("b", "c");
    expect(h.last("a", "error")?.code).toBe("pool_too_small");
    expect(h.state.phase).toBe("lobby");
  });

  it("validates settings, locks them during a match and broadcasts a change", () => {
    const h = harness();
    h.join("a", A);
    h.join("b", B);
    h.send("a", { type: "settings", settings: settingsOf({ categoryPool: ["nope"] }) });
    expect(h.last("a", "error")?.code).toBe("invalid_settings");
    h.send("a", { type: "settings", settings: settingsOf({ maxPlayers: 2, chatEnabled: false }) });
    expect(h.last("b", "settings")?.settings.chatEnabled).toBe(false);
    h.startMatch("b");
    h.send("a", { type: "settings", settings: settingsOf() });
    expect(h.last("a", "error")?.code).toBe("settings_locked");
  });

  it("asks the Lobby before going public and stays private when it is full", () => {
    const h = harness();
    h.join("a", A);
    const effects = h.send("a", {
      type: "settings",
      settings: settingsOf({ visibility: "public" }),
    });
    expect(effects.find((e) => e.kind === "reserve")).toBeDefined();
    expect(h.state.settings.visibility).toBe("private");
    h.step({
      kind: "reserved",
      conn: "a",
      settings: settingsOf({ visibility: "public" }),
      name: null,
      now: h.now,
    });
    expect(h.last("a", "error")?.code).toBe("public_rooms_full");
    expect(h.state.settings.visibility).toBe("private");
    expect(h.state.name).toBeNull();
  });

  it("lists a public room with its Room_Name and unlists it when it goes private", () => {
    const h = harness({ visibility: "public" }, "Creaky Attic");
    h.join("a", A, "Ada");
    expect(h.of("lobby").at(-1)?.card).toMatchObject({ name: "Creaky Attic", hostHandle: "Ada" });
    h.reset();
    h.send("a", { type: "settings", settings: settingsOf({ visibility: "private" }) });
    expect(h.of("lobby")).toEqual([{ kind: "lobby", card: null }]);
    expect(lobbyCardOf(h.state)).toBeNull();
  });

  it("updates the lobby card at most once per LOBBY_UPDATE_MS", () => {
    const h = harness({ visibility: "public" }, "Creaky Attic");
    h.join("a", A);
    h.reset();
    h.join("b", B);
    h.join("c", C);
    expect(h.of("lobby")).toHaveLength(0);
    h.advance(2000);
    expect(h.of("lobby").map((e) => e.card?.playerCount)).toEqual([3]);
  });
});

describe("a match", () => {
  it("rejects an off-theme submit, accepts a class at confidence 0 and scores its tier", () => {
    const h = harness();
    h.join("a", A);
    h.join("b", B);
    const turn = h.startMatch("b");
    if (!turn) throw new Error("no turn");
    expect(turn).toMatchObject({ themeId: "garden", lap: 0, fuseMs: 15000, powerUpUsed: false });
    h.send("a", { type: "submit", turnId: turn.turnId, label: "cup", confidence: 0.9 });
    expect(h.last("a", "submit_rejected")).toEqual({
      type: "submit_rejected",
      turnId: turn.turnId,
      reason: "off_theme",
    });
    expect(h.last("b", "submit_rejected")).toBeUndefined();
    h.send("a", { type: "submit", turnId: turn.turnId, label: "pond", confidence: 0 });
    expect(h.last("b", "turn_result")).toMatchObject({
      outcome: "confirmed",
      tombstone: "pond",
      points: { [A]: 300, [B]: 0 },
    });
    h.send("a", { type: "submit", turnId: turn.turnId, label: "bush", confidence: 1 });
    expect(h.state.tombstones).toEqual(["pond"]);
    h.advance(3000);
    expect(h.last("a", "turn_start")?.holderId).toBe(B);
  });

  it("burns the fuse, ends last_standing and posts the result, then returns to the lobby", () => {
    const h = harness({ startingLives: 1 });
    h.join("a", A, "Ada");
    h.join("b", B, "Bix", false);
    h.startMatch("b");
    h.advance(15000);
    expect(h.last("a", "turn_result")).toMatchObject({
      outcome: "timed_out",
      tombstone: null,
      hearts: { [A]: 0, [B]: 1 },
      out: [A],
    });
    expect(h.last("a", "match_end")).toMatchObject({ reason: "last_standing", winnerId: B });
    const result = h.of("result")[0]?.body;
    expect(result).toMatchObject({ roomCode: "ABCD", winnerId: B });
    expect(result?.standings.map((s) => [s.playerId, s.placement, s.linked])).toEqual([
      [A, 1, true],
      [B, 2, false],
    ]);
    expect(h.state.phase).toBe("lobby");
    expect(h.state.players.every((p) => !p.ready && !p.out)).toBe(true);
    h.step({
      kind: "credited",
      matchId: result?.matchId ?? "",
      credited: [{ playerId: A, points: 0 }],
    });
    expect(h.last("a", "match_credited")?.credited).toEqual([{ playerId: A, points: 0 }]);
  });

  it("moves to another category with category_change when the theme runs low", () => {
    const h = harness({ categoryPool: ["tiny", "kitchen"] });
    h.join("a", A);
    h.join("b", B);
    let turn = h.startMatch("b");
    for (const label of ["ant", "bee", "pin"]) {
      h.send(turn?.holderId === A ? "a" : "b", {
        type: "submit",
        turnId: turn?.turnId ?? "",
        label,
        confidence: 0.5,
      });
      h.advance(3000);
      turn = h.last("a", "turn_start");
    }
    expect(h.last("a", "category_change")).toMatchObject({ themeId: "kitchen" });
    expect(turn?.themeId).toBe("kitchen");
  });

  it("relays strokes and guesses from the Holder only and replays the drawing to a late joiner", () => {
    const h = harness();
    h.join("a", A);
    h.join("b", B);
    const turn = h.startMatch("b");
    const id = turn?.turnId ?? "";
    h.send("a", { type: "stroke", turnId: id, seq: 0, ops: [{ op: "end", seq: 0 }] });
    h.send("b", { type: "stroke", turnId: id, seq: 0, ops: [{ op: "end", seq: 0 }] });
    h.send("a", { type: "guess", turnId: id, label: "snail", confidence: 0.4 });
    expect(h.inbox("b").filter((m) => m.type === "stroke")).toHaveLength(1);
    expect(h.inbox("a").filter((m) => m.type === "stroke")).toHaveLength(0);
    expect(h.last("b", "guess")).toMatchObject({ label: "snail" });
    h.join("c", C);
    const snap = h.last("c", "snapshot");
    expect(snap).toMatchObject({ phase: "playing", fuseRemainingMs: 15000 });
    expect(snap?.players.find((p) => p.id === C)).toMatchObject({ out: true });
    expect(h.last("c", "stroke")?.ops).toEqual([{ op: "end", seq: 0 }]);
  });

  it("keeps a dropped player for the grace, restores them, then puts them out after it", () => {
    const h = harness();
    h.join("a", A);
    h.join("b", B);
    h.join("c", C);
    h.startMatch("b", "c");
    h.step({ kind: "leave", conn: "b", now: h.now });
    h.advance(19_000);
    h.join("b2", B);
    expect(h.state.players.find((p) => p.id === B)).toMatchObject({ out: false, connected: true });
    h.step({ kind: "leave", conn: "c", now: h.now });
    h.advance(20_000);
    expect(h.state.players.find((p) => p.id === C)).toMatchObject({ out: true, connected: false });
    expect(h.state.phase).toBe("playing");
  });

  it("ends last_standing when the other player is kicked mid-match", () => {
    const h = harness({ startingLives: 1 });
    h.join("a", A);
    h.join("b", B);
    h.startMatch("b");
    h.step({ kind: "admin", action: "kick", userId: B, now: h.now });
    expect(h.last("a", "match_end")).toMatchObject({ reason: "last_standing", winnerId: A });
  });

  it("saves no result when nobody is connected at the end", () => {
    const h = harness({ startingLives: 1 });
    h.join("a", A);
    h.join("b", B);
    h.startMatch("b");
    h.step({ kind: "leave", conn: "b", now: h.now });
    h.step({ kind: "leave", conn: "a", now: h.now });
    h.advance(15_000);
    const end = h.of("broadcast").find((e) => e.message.type === "match_end")?.message;
    expect(end).toMatchObject({ reason: "last_standing", winnerId: B });
    expect(h.of("result")).toHaveLength(0);
  });

  it("filters chat, keeps the interval and drops it when chat is off", () => {
    const h = harness();
    h.join("a", A, "Ada");
    h.send("a", { type: "chat", text: "what the fuck" });
    h.send("a", { type: "chat", text: "again" });
    expect(h.inbox("a").filter((m) => m.type === "chat")).toEqual([
      { type: "chat", from: A, handle: "Ada", text: "what the ****", at: 1000 },
    ]);
    const off = harness({ chatEnabled: false });
    off.join("a", A);
    off.send("a", { type: "chat", text: "hi" });
    expect(off.last("a", "chat")).toBeUndefined();
  });

  it("keeps each op once in the replay buffer when the holder resends its whole drawing", () => {
    const h = harness();
    h.join("a", A);
    h.join("b", B);
    const turn = h.startMatch("b");
    const turnId = turn?.turnId ?? "";
    const ends = (from: number, to: number) =>
      Array.from({ length: to - from }, (_, i) => ({ op: "end" as const, seq: from + i }));
    h.send("a", { type: "stroke", turnId, seq: 0, ops: ends(0, 3) });
    // Ops 3 to 5 were lost on the way; the holder reconnects and sends everything again.
    h.send("a", { type: "stroke", turnId, seq: 0, ops: ends(0, 8) });
    expect(h.state.ops.map((o) => o.seq)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  });

  it("restarts a turn with a full fuse and a blank canvas", () => {
    const h = harness();
    h.join("a", A);
    h.join("b", B);
    const turn = h.startMatch("b");
    h.send("a", {
      type: "stroke",
      turnId: turn?.turnId ?? "",
      seq: 0,
      ops: [{ op: "end", seq: 0 }],
    });
    h.advance(10_000);
    h.step({ kind: "restart", now: h.now });
    expect(h.last("b", "turn_start")).toMatchObject({ turnId: turn?.turnId, fuseMs: 15000 });
    expect(h.state.ops).toEqual([]);
    expect(h.state.turn?.deadline).toBe(h.now + 15000);
  });
});

describe("limits", () => {
  it("closes a connection past 30 messages a second or on an oversize frame, and counts bad frames", () => {
    const h = harness();
    h.join("a", A);
    h.join("b", B);
    for (let i = 0; i < 31; i++) h.send("a", { type: "ready", ready: true });
    expect(h.of("close")).toEqual([{ kind: "close", conn: "a", code: 4029 }]);
    h.step({ kind: "bad_frame", conn: "b", reason: "invalid", now: h.now });
    expect(h.state.dropped).toBe(1);
    h.step({ kind: "bad_frame", conn: "b", reason: "too_large", now: h.now });
    expect(h.of("close").at(-1)).toEqual({ kind: "close", conn: "b", code: 4008 });
  });

  it("removes a lobby player whose only connection sent an oversize frame", () => {
    const h = harness();
    h.join("a", A);
    h.join("b", B);
    h.step({ kind: "bad_frame", conn: "b", reason: "too_large", now: h.now });
    expect(h.state.players.map((p) => p.id)).toEqual([A]);
  });

  it("starts the grace timer for a mid-match player who sent an oversize frame", () => {
    const h = harness();
    h.join("a", A);
    h.join("b", B);
    h.startMatch("b");
    h.step({ kind: "bad_frame", conn: "a", reason: "too_large", now: h.now });
    expect(h.state.players.find((p) => p.id === A)?.connected).toBe(false);
  });

  it("counts power-up proofs and invalid frames against the per-second window", () => {
    const h = harness();
    h.join("a", A);
    h.join("b", B);
    const turn = h.startMatch("b");
    const turnId = turn?.turnId ?? "";
    for (let i = 0; i <= MESSAGES_PER_SECOND_MAX; i++) {
      h.step({ kind: "proof", conn: "a", turnId, proof: proofFor(turnId), now: h.now });
    }
    expect(h.of("close")).toEqual([{ kind: "close", conn: "a", code: 4029 }]);
    const c = harness();
    c.join("a", A);
    for (let i = 0; i < MESSAGES_PER_SECOND_MAX - 5; i++)
      c.send("a", { type: "ready", ready: true });
    for (let i = 0; i < 5; i++)
      c.step({ kind: "bad_frame", conn: "a", reason: "invalid", now: c.now });
    expect(c.of("close")).toEqual([]);
    c.step({ kind: "bad_frame", conn: "a", reason: "invalid", now: c.now });
    expect(c.of("close")).toEqual([{ kind: "close", conn: "a", code: 4029 }]);
  });

  it("closes a connection after its tenth invalid frame, however slow", () => {
    const h = harness();
    h.join("a", A);
    for (let i = 0; i < INVALID_FRAMES_MAX - 1; i++) {
      h.advance(2000);
      h.step({ kind: "bad_frame", conn: "a", reason: "invalid", now: h.now });
    }
    expect(h.of("close")).toEqual([]);
    h.step({ kind: "bad_frame", conn: "a", reason: "invalid", now: h.now });
    expect(h.of("close")).toEqual([{ kind: "close", conn: "a", code: 4029 }]);
  });

  it("answers sync_request at most once per 2 s", () => {
    const h = harness();
    h.join("a", A);
    h.reset();
    h.send("a", { type: "sync_request", fromSeq: 0 });
    h.advance(2000);
    h.send("a", { type: "sync_request", fromSeq: 0 });
    h.send("a", { type: "sync_request", fromSeq: 0 });
    expect(h.inbox("a").filter((m) => m.type === "snapshot")).toHaveLength(1);
  });
});

describe("power-ups", () => {
  const setup = () => {
    const h = harness();
    h.join("a", A);
    h.join("b", B);
    const turn = h.startMatch("b");
    return { h, turnId: turn?.turnId ?? "" };
  };

  it("resets the fuse to the full turn length and tells everyone, once per turn", () => {
    const { h, turnId } = setup();
    h.advance(9000);
    h.step({ kind: "proof", conn: "a", turnId, proof: proofFor(turnId), now: h.now });
    expect(h.last("b", "power_up_applied")).toMatchObject({
      turnId,
      playerId: A,
      powerUpId: "hint",
      fuseMs: 15000,
    });
    expect(h.state.turn).toMatchObject({ powerUpUsed: true, deadline: h.now + 15000 });
    h.step({
      kind: "proof",
      conn: "a",
      turnId,
      proof: proofFor(turnId, { nonce: "BBECAwQFBgcICQoLDA0ODw" }),
      now: h.now,
    });
    expect(h.last("a", "power_up_rejected")?.reason).toBe("power_up_limit");
    expect(h.of("void").map((e) => e.body)).toEqual([
      { nonce: "BBECAwQFBgcICQoLDA0ODw", reason: "power_up_limit" },
    ]);
  });

  it("rejects each failed check with its reason and voids only the refundable ones", () => {
    const cases: [ProofResult, string, boolean][] = [
      [{ ok: false, reason: "malformed", nonce: null }, "malformed", false],
      [{ ok: false, reason: "bad_signature", nonce: null }, "bad_signature", false],
      [{ ok: false, reason: "expired", nonce: "AAECAwQFBgcICQoLDA0ODw" }, "expired", true],
    ];
    for (const [proof, reason, voided] of cases) {
      const { h, turnId } = setup();
      h.step({ kind: "proof", conn: "a", turnId, proof, now: h.now });
      expect(h.last("a", "power_up_rejected")?.reason).toBe(reason);
      expect(h.last("b", "power_up_rejected")).toBeUndefined();
      expect(h.of("void").length > 0).toBe(voided);
    }
    const claims: [Parameters<typeof proofFor>[1], string, string][] = [
      [{ sub: B }, "wrong_player", "a"],
      [{ room: "WXYZ" }, "wrong_room", "a"],
      [{ turn: "old-turn" }, "wrong_turn", "a"],
      [{ sub: B }, "not_holder", "b"],
      [{ pu: "extra_time" }, "not_allowed", "a"],
    ];
    for (const [over, reason, conn] of claims) {
      const { h, turnId } = setup();
      h.step({ kind: "proof", conn, turnId, proof: proofFor(turnId, over), now: h.now });
      expect(h.last(conn, "power_up_rejected")?.reason, reason).toBe(reason);
      expect(h.of("void").map((e) => e.body.reason)).toEqual([reason]);
      expect(h.state.turn?.powerUpUsed).toBe(false);
    }
  });

  it("rejects a reused nonce as replayed with no void, and a proof after the fuse as wrong_turn", () => {
    const { h, turnId } = setup();
    h.step({ kind: "proof", conn: "a", turnId, proof: proofFor(turnId), now: h.now });
    h.step({ kind: "proof", conn: "a", turnId, proof: proofFor(turnId), now: h.now });
    expect(h.last("a", "power_up_rejected")?.reason).toBe("replayed");
    expect(h.of("void")).toEqual([]);
    const late = setup();
    late.h.advance(15_000);
    late.h.step({
      kind: "proof",
      conn: "a",
      turnId: late.turnId,
      proof: proofFor(late.turnId),
      now: late.h.now,
    });
    expect(late.h.last("a", "power_up_rejected")?.reason).toBe("wrong_turn");
    expect(late.h.of("void").map((e) => e.body.reason)).toEqual(["wrong_turn"]);
  });

  it("keeps the fuse running while no proof has arrived", () => {
    const { h } = setup();
    h.advance(15_000);
    expect(h.last("a", "turn_result")?.outcome).toBe("timed_out");
  });
});

describe("admin", () => {
  it("closes the room: room_closed to all, sockets closed, card removed, no result", () => {
    const h = harness();
    h.join("a", A);
    h.join("b", B);
    h.startMatch("b");
    h.step({ kind: "admin", action: "close" });
    expect(h.last("a", "error")?.code).toBe("room_closed");
    expect(h.of("close").map((e) => [e.conn, e.code])).toEqual([
      ["a", 4010],
      ["b", 4010],
    ]);
    expect(h.of("lobby").at(-1)).toEqual({ kind: "lobby", card: null });
    expect(h.of("destroy")).toHaveLength(1);
    expect(h.of("result")).toHaveLength(0);
  });

  it("kicks a player with 4003 and refuses them for the room's life", () => {
    const h = harness();
    h.join("a", A);
    h.join("b", B);
    h.step({ kind: "admin", action: "kick", userId: B, now: h.now });
    expect(h.of("close")).toEqual([{ kind: "close", conn: "b", code: 4003 }]);
    h.join("b2", B);
    expect(h.of("close").at(-1)).toEqual({ kind: "close", conn: "b2", code: 4003 });
    expect(h.state.players.map((p) => p.id)).toEqual([A]);
  });
});

describe("uuidFrom", () => {
  it("makes a v4 UUID", () => {
    expect(uuidFrom(Math.random)).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
  });
});

describe("checkProof", () => {
  it("verifies the fixture proof and keeps the nonce of an expired one", async () => {
    const { createProofKey } = await import("../power-ups");
    const { purchaseProofFixture: f } = await import("../fixtures/purchase-proof");
    const key = await createProofKey(f.secret);
    expect(await checkProof(f.token, key, f.now)).toEqual({ ok: true, claims: f.claims });
    expect(await checkProof(f.token, key, f.claims.exp)).toEqual({
      ok: false,
      reason: "expired",
      nonce: f.claims.nonce,
    });
    expect(await checkProof("x.y", key, f.now)).toEqual({
      ok: false,
      reason: "malformed",
      nonce: null,
    });
  });
});

describe("leave room", () => {
  it("frees a mid-match seat at once: out, no grace timer, the socket closes", () => {
    const h = harness();
    h.join("a", A);
    h.join("b", B);
    h.join("c", C);
    h.startMatch("b", "c");
    h.send("b", { type: "leave" });
    expect(h.state.players.find((p) => p.id === B)).toMatchObject({ out: true, connected: false });
    expect(h.state.timers[`grace:${B}`]).toBeUndefined();
    expect(h.of("timer").filter((e) => e.timer.startsWith("grace:"))).toEqual([]);
    expect(h.of("close")).toContainEqual({ kind: "close", conn: "b", code: 1000 });
    expect(h.state.phase).toBe("playing");
  });

  it("passes the host on when the host leaves mid-match", () => {
    const h = harness();
    h.join("a", A);
    h.join("b", B);
    h.join("c", C);
    h.startMatch("b", "c");
    h.send("a", { type: "leave" });
    expect(h.state.hostId).not.toBe(A);
    expect(h.state.players.find((p) => p.id === A)).toMatchObject({ out: true, connected: false });
  });

  it("removes a lobby player at once", () => {
    const h = harness();
    h.join("a", A);
    h.join("b", B);
    h.send("b", { type: "leave" });
    expect(h.state.players.map((p) => p.id)).toEqual([A]);
    expect(h.of("close")).toContainEqual({ kind: "close", conn: "b", code: 1000 });
  });

  it("lets a player who left join again, not on the kicked list", () => {
    const h = harness();
    h.join("a", A);
    h.join("b", B);
    h.send("b", { type: "leave" });
    h.join("b2", B);
    expect(h.state.kicked).toEqual([]);
    expect(h.state.players.map((p) => p.id)).toEqual([A, B]);
    expect(h.state.players.find((p) => p.id === B)).toMatchObject({ connected: true });
  });

  it("still gives a socket drop without leave the 20 s grace", () => {
    const h = harness();
    h.join("a", A);
    h.join("b", B);
    h.join("c", C);
    h.startMatch("b", "c");
    h.step({ kind: "leave", conn: "b", now: h.now });
    expect(h.state.timers[`grace:${B}`]).toBe(h.now + 20_000);
    expect(h.state.players.find((p) => p.id === B)).toMatchObject({ out: false, connected: false });
  });
});

describe("empty rooms", () => {
  it("lists no card for a room nobody is in, so a card never shows a stand-in host", () => {
    const h = harness({ visibility: "public" }, "Creaky Attic");
    expect(lobbyCardOf(h.state)).toBeNull();
    h.join("a", A, "Ada");
    expect(lobbyCardOf(h.state)).toMatchObject({ hostHandle: "Ada", playerCount: 1 });
  });

  it("closes the card at once when the last player leaves", () => {
    const h = harness({ visibility: "public" }, "Creaky Attic");
    h.join("a", A, "Ada");
    h.reset();
    h.send("a", { type: "leave" });
    expect(h.of("lobby")).toEqual([{ kind: "lobby", card: null }]);
    expect(h.state.name).toBeNull();
  });

  it("closes the card at once when the last player leaves mid-match", () => {
    const h = harness({ visibility: "public" }, "Creaky Attic");
    h.join("a", A);
    h.join("b", B);
    h.startMatch("b");
    h.send("b", { type: "leave" });
    h.reset();
    h.send("a", { type: "leave" });
    expect(h.of("lobby").at(-1)).toEqual({ kind: "lobby", card: null });
  });

  it("hides the card at once when the last socket drops, keeping the name held", () => {
    const h = harness({ visibility: "public" }, "Creaky Attic");
    h.join("a", A, "Ada");
    h.reset();
    h.step({ kind: "leave", conn: "a", now: h.now });
    expect(h.of("lobby")).toEqual([{ kind: "lobby", card: null, hold: true }]);
    expect(h.state.name).toBe("Creaky Attic");
    expect(h.state.settings.visibility).toBe("public");
  });

  it("relists under the same name when the host rejoins inside 30 s", () => {
    const h = harness({ visibility: "public" }, "Creaky Attic");
    h.join("a", A, "Ada");
    h.step({ kind: "leave", conn: "a", now: h.now });
    h.advance(EMPTY_ROOM_CARD_MS - 1);
    h.reset();
    h.join("a2", A, "Ada");
    expect(h.of("lobby")).toEqual([
      { kind: "lobby", card: expect.objectContaining({ name: "Creaky Attic", playerCount: 1 }) },
    ]);
    h.advance(EMPTY_ROOM_CARD_MS);
    expect(h.state.name).toBe("Creaky Attic");
  });

  it("does not let a throttled update re-add the card after the hide", () => {
    const h = harness({ visibility: "public" }, "Creaky Attic");
    h.join("a", A, "Ada");
    h.join("b", B, "Bo");
    h.step({ kind: "leave", conn: "b", now: h.now });
    h.reset();
    h.step({ kind: "leave", conn: "a", now: h.now });
    h.advance(10_000);
    const cards = h.of("lobby").filter((e) => e.card !== null);
    expect(cards).toEqual([]);
  });

  it("hides the card when a grace expires mid-match with nobody left", () => {
    const h = harness({ visibility: "public" }, "Creaky Attic");
    h.join("a", A);
    h.join("b", B);
    h.startMatch("b");
    h.step({ kind: "leave", conn: "b", now: h.now });
    h.step({ kind: "leave", conn: "a", now: h.now });
    h.reset();
    h.advance(RECONNECT_GRACE_MS);
    expect(h.of("lobby").at(-1)).toEqual({ kind: "lobby", card: null, hold: true });
  });

  it("closes the card after 30 s with no connected player, not before", () => {
    const h = harness({ visibility: "public" }, "Creaky Attic");
    h.join("a", A);
    h.step({ kind: "leave", conn: "a", now: h.now });
    h.reset();
    h.advance(29_999);
    expect(h.of("lobby")).toEqual([]);
    h.advance(1);
    expect(h.of("lobby")).toEqual([{ kind: "lobby", card: null }]);
    expect(h.state.name).toBeNull();
  });

  it("keeps the card while someone is still connected", () => {
    const h = harness({ visibility: "public" }, "Creaky Attic");
    h.join("a", A);
    h.join("b", B);
    h.send("b", { type: "leave" });
    h.advance(60_000);
    expect(h.state.name).toBe("Creaky Attic");
  });

  it("keeps a room off the list when a player rejoins it after it emptied", () => {
    const h = harness({ visibility: "public" }, "Creaky Attic");
    h.join("a", A, "Ada");
    h.send("a", { type: "leave" });
    h.reset();
    h.join("a2", A, "Ada");
    expect(h.of("reserve")).toEqual([]);
    expect(h.of("lobby")).toEqual([]);
    expect(h.state.name).toBeNull();
    expect(h.state.settings.visibility).toBe("private");
    expect(lobbyCardOf(h.state)).toBeNull();
  });

  it("keeps a room off the list when a player reconnects after the 30 s card timer", () => {
    const h = harness({ visibility: "public" }, "Creaky Attic");
    h.join("a", A, "Ada");
    h.step({ kind: "leave", conn: "a", now: h.now });
    h.advance(EMPTY_ROOM_CARD_MS);
    h.reset();
    h.join("a2", A, "Ada");
    expect(h.of("reserve")).toEqual([]);
    expect(h.state.name).toBeNull();
    expect(h.state.settings.visibility).toBe("private");
  });

  it("tells the host on return that the room went private because it emptied, until it is listed again", () => {
    const h = harness({ visibility: "public" }, "Creaky Attic");
    h.join("a", A, "Ada");
    h.send("a", { type: "leave" });
    h.join("a2", A, "Ada");
    expect(h.last("a2", "snapshot")?.wentPrivateWhenEmpty).toBe(true);
    const settings = { ...h.state.settings, visibility: "public" as const };
    h.send("a2", { type: "settings", settings });
    h.step({ kind: "reserved", conn: "a2", settings, name: "Creaky Attic", now: h.now });
    h.join("b", B, "Bo");
    expect(h.last("b", "snapshot")?.wentPrivateWhenEmpty).toBe(false);
  });

  it("never flags a room that was private all along", () => {
    const h = harness();
    h.join("a", A, "Ada");
    h.send("a", { type: "leave" });
    h.join("a2", A, "Ada");
    expect(h.last("a2", "snapshot")?.wentPrivateWhenEmpty).toBe(false);
  });

  it("relists an emptied room only when the host makes it public again", () => {
    const h = harness({ visibility: "public" }, "Creaky Attic");
    h.join("a", A, "Ada");
    h.send("a", { type: "leave" });
    h.join("a2", A, "Ada");
    h.reset();
    h.send("a2", { type: "settings", settings: { ...h.state.settings, visibility: "public" } });
    expect(h.of("reserve")).toHaveLength(1);
  });
});

describe("the empty-room timer against the reconnect grace", () => {
  it("runs longer than the grace, so a grace always ends before the card closes", () => {
    expect(EMPTY_ROOM_CARD_MS).toBeGreaterThan(RECONNECT_GRACE_MS);
  });

  it("keeps a match going for players who reconnect inside the grace after everyone dropped", () => {
    const h = harness({ visibility: "public", fuseSeconds: 60 }, "Creaky Attic");
    h.join("a", A);
    h.join("b", B);
    h.join("c", C);
    h.startMatch("b", "c");
    for (const conn of ["a", "b", "c"]) h.step({ kind: "leave", conn, now: h.now });
    h.advance(RECONNECT_GRACE_MS - 1000);
    h.join("a2", A);
    h.join("b2", B);
    h.reset();
    h.advance(EMPTY_ROOM_CARD_MS);
    expect(h.state.phase).toBe("playing");
    expect(h.state.players.find((p) => p.id === A)?.out).toBe(false);
    expect(h.state.players.find((p) => p.id === B)?.out).toBe(false);
    expect(h.state.players.find((p) => p.id === C)?.out).toBe(true);
    expect(h.state.name).toBe("Creaky Attic");
    expect(h.of("lobby").some((e) => e.card === null)).toBe(false);
  });

  it("keeps the room unlisted for a player who reconnects after the card closed", () => {
    const h = harness({ visibility: "public", fuseSeconds: 60 }, "Creaky Attic");
    h.join("a", A);
    h.join("b", B);
    h.startMatch("b");
    for (const conn of ["a", "b"]) h.step({ kind: "leave", conn, now: h.now });
    h.advance(EMPTY_ROOM_CARD_MS);
    expect(h.state.name).toBeNull();
    h.reset();
    h.join("a2", A);
    expect(h.of("reserve")).toEqual([]);
    expect(h.state.name).toBeNull();
    expect(lobbyCardOf(h.state)).toBeNull();
  });
});

describe("a mid-match leave", () => {
  it("updates the lobby card and every roster at once, inside the card throttle", () => {
    const h = harness({ visibility: "public" }, "Creaky Attic");
    h.join("a", A);
    h.join("b", B);
    h.join("c", C);
    h.startMatch("b", "c");
    h.advance(500);
    h.reset();
    h.send("c", { type: "leave" });
    expect(h.of("lobby").at(-1)?.card).toMatchObject({ playerCount: 2, phase: "playing" });
    const presence = h.last("a", "presence");
    expect(presence?.players.find((p) => p.id === C)).toMatchObject({ out: true });
  });

  it("passes the turn at once when the Holder leaves, with no heart change for anyone", () => {
    const h = harness({ fuseSeconds: 60 });
    h.join("a", A);
    h.join("b", B);
    h.join("c", C);
    const turn = h.startMatch("b", "c");
    expect(turn?.holderId).toBe(A);
    h.reset();
    h.send("a", { type: "leave" });
    expect(h.last("b", "turn_result")).toMatchObject({
      turnId: turn?.turnId,
      outcome: "timed_out",
      hearts: { [B]: 2, [C]: 2 },
    });
    h.advance(3000);
    expect(h.last("b", "turn_start")?.holderId).toBe(B);
  });

  it("passes the turn when the Holder's grace runs out, before the fuse would burn", () => {
    const h = harness({ fuseSeconds: 60 });
    h.join("a", A);
    h.join("b", B);
    h.join("c", C);
    const turn = h.startMatch("b", "c");
    h.step({ kind: "leave", conn: "a", now: h.now });
    h.reset();
    h.advance(20_000);
    expect(h.last("b", "turn_result")).toMatchObject({
      turnId: turn?.turnId,
      outcome: "timed_out",
    });
    h.advance(3000);
    expect(h.last("b", "turn_start")?.holderId).toBe(B);
  });

  it("leaves the turn running when a watcher leaves", () => {
    const h = harness({ fuseSeconds: 60 });
    h.join("a", A);
    h.join("b", B);
    h.join("c", C);
    h.startMatch("b", "c");
    h.reset();
    h.send("c", { type: "leave" });
    expect(h.last("a", "turn_result")).toBeUndefined();
  });
});

describe("renaming", () => {
  const handleOf = (h: ReturnType<typeof harness>, id: string) =>
    h.state.players.find((p) => p.id === id)?.handle;

  it("cleans the new name, applies it and shows it to everyone in the lobby", () => {
    const h = harness();
    h.join("a", A, "Ada");
    h.join("b", B, "Bo");
    h.reset();
    h.send("b", { type: "rename", handle: "  Bo\u0007 Peep " });
    expect(handleOf(h, B)).toBe("Bo Peep");
    expect(h.last("a", "presence")?.players.find((p) => p.id === B)?.handle).toBe("Bo Peep");
    expect(h.of("persist")).toHaveLength(1);
  });

  it("refuses a name the chat filter masks, a too long or a blank one, and keeps the old one", () => {
    const h = harness();
    h.join("a", A, "Ada");
    h.reset();
    h.send("a", { type: "rename", handle: "big shit" });
    h.send("a", { type: "rename", handle: "x".repeat(41) });
    h.send("a", { type: "rename", handle: " \u0007 " });
    expect(handleOf(h, A)).toBe("Ada");
    expect(h.inbox("a").filter((m) => m.type === "error")).toEqual([
      { type: "error", code: "invalid_name" },
      { type: "error", code: "invalid_name" },
      { type: "error", code: "invalid_name" },
    ]);
    expect(h.last("a", "presence")).toBeUndefined();
  });

  it("takes one rename per player every 5 s, says so, and a reconnect does not reset it", () => {
    const h = harness();
    h.join("a", A, "Ada");
    h.join("b", B, "Bo");
    h.send("a", { type: "rename", handle: "Ada One" });
    h.reset();
    h.step({ kind: "leave", conn: "a", now: h.now });
    h.join("a2", A, "Ada One");
    h.advance(4999);
    h.send("a2", { type: "rename", handle: "Ada Two" });
    expect(handleOf(h, A)).toBe("Ada One");
    expect(h.last("a2", "error")).toEqual({ type: "error", code: "rename_too_soon" });
    h.advance(1);
    h.send("a2", { type: "rename", handle: "Ada Three" });
    expect(handleOf(h, A)).toBe("Ada Three");
  });

  it("refuses another seat's name in any case, but lets a player recase their own", () => {
    const h = harness();
    h.join("a", A, "Ada");
    h.join("b", B, "Bo");
    h.reset();
    h.send("b", { type: "rename", handle: "ADA" });
    expect(handleOf(h, B)).toBe("Bo");
    expect(h.last("b", "error")).toEqual({ type: "error", code: "name_taken" });
    h.send("a", { type: "rename", handle: "ADA" });
    expect(handleOf(h, A)).toBe("ADA");
  });

  it("numbers a newcomer whose name a seated player already shows", () => {
    const h = harness();
    h.join("a", A, "Moody Teapot 4821");
    h.join("b", B, "moody teapot 4821");
    h.join("c", C, "Moody Teapot 4821");
    expect(h.state.players.map((p) => p.handle)).toEqual([
      "Moody Teapot 4821",
      "moody teapot 4821 2",
      "Moody Teapot 4821 3",
    ]);
  });

  it("updates the public lobby card when the host renames", () => {
    const h = harness({ visibility: "public" }, "Creaky Attic");
    h.join("a", A, "Ada");
    h.advance(5000);
    h.send("a", { type: "rename", handle: "Ada Lovelace" });
    expect(h.of("lobby").at(-1)?.card).toMatchObject({ hostHandle: "Ada Lovelace" });
  });

  it("refuses a rename mid-match and takes it again once the match has ended", () => {
    const h = harness({ startingLives: 1 });
    h.join("a", A, "Ada");
    h.join("b", B, "Bo");
    h.startMatch("b");
    h.reset();
    h.send("a", { type: "rename", handle: "Ada Mid Turn" });
    expect(handleOf(h, A)).toBe("Ada");
    expect(h.last("a", "error")).toEqual({ type: "error", code: "rename_locked" });
    expect(h.inbox("b")).toEqual([]);
    h.advance(15_000);
    expect(h.last("a", "match_end")).toBeDefined();
    expect(h.state.phase).toBe("lobby");
    h.send("a", { type: "rename", handle: "Ada After" });
    expect(handleOf(h, A)).toBe("Ada After");
  });
});
