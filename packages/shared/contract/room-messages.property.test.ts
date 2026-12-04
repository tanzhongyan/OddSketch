import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  type ClientMessage,
  clientMessageSchema,
  defaultSettings,
  FIXTURE_THEME_POOL,
  type LobbyCard,
  type LobbyMessage,
  lobbyMessageSchema,
  MATCH_END_REASONS,
  type MessageOf,
  type Player,
  POWER_UP_IDS,
  POWER_UP_REJECT_REASONS,
  parseMessage,
  ROOM_ERROR_CODES,
  type ServerMessage,
  type Standing,
  serverMessageSchema,
  type Turn,
} from "./index";

const id = fc.uuid();
const label = fc.string({ minLength: 1, maxLength: 24 });
const confidence = fc.double({ min: 0, max: 1, noNaN: true });
const count = fc.nat({ max: 1_000_000 });
const turnId = fc.string({ minLength: 1, maxLength: 64 });
const code = fc.stringMatching(/^[A-Z]{4}$/);
const handle = fc.string({ minLength: 1, maxLength: 40 });

const point = fc.tuple(fc.nat({ max: 319 }), fc.nat({ max: 239 }), fc.nat({ max: 600_000 }));
const op = fc.oneof(
  fc.record({
    op: fc.constant("points" as const),
    seq: count,
    color: fc.nat({ max: 15 }),
    size: fc.constantFrom(2 as const, 5 as const),
    points: fc.array(point, { minLength: 1, maxLength: 5 }),
  }),
  fc.record({ op: fc.constantFrom("end" as const, "undo" as const, "clear" as const), seq: count }),
);

const player: fc.Arbitrary<Player> = fc.record({
  id,
  handle,
  character: label,
  pen: label,
  hearts: fc.nat({ max: 5 }),
  points: count,
  answers: count,
  ready: fc.boolean(),
  connected: fc.boolean(),
  out: fc.boolean(),
  joinedAt: count,
  linked: fc.boolean(),
});
const turn: fc.Arbitrary<Turn> = fc.record({
  turnId,
  holderId: id,
  themeId: label,
  prompt: fc.string({ minLength: 1, maxLength: 60 }),
  classes: fc.array(label, { minLength: 1, maxLength: 6 }),
  lap: count,
  fuseMs: fc.integer({ min: 1, max: 30_000 }),
  seq: count,
  powerUpUsed: fc.boolean(),
});
const standing: fc.Arbitrary<Standing> = fc.record({
  playerId: id,
  handle,
  place: fc.integer({ min: 1, max: 8 }),
  points: count,
  answers: count,
  linked: fc.boolean(),
});
const roomName = fc.string({ minLength: 1, maxLength: 18 });
const card: fc.Arbitrary<LobbyCard> = fc.record({
  code,
  name: roomName,
  hostHandle: handle,
  playerCount: fc.nat({ max: 8 }),
  maxPlayers: fc.integer({ min: 2, max: 8 }),
  poolSize: fc.integer({ min: 1, max: 20 }),
  phase: fc.constantFrom("lobby" as const, "playing" as const, "ended" as const),
});
const byPlayer = fc.dictionary(id, count, { maxKeys: 4 });
const guess = fc.oneof(
  fc.record({ type: fc.constant("guess" as const), turnId, label, confidence }),
  fc.record({ type: fc.constant("guess" as const), turnId, cleared: fc.constant(true as const) }),
);
const stroke = fc.record({
  type: fc.constant("stroke" as const),
  turnId,
  seq: count,
  ops: fc.array(op, { minLength: 1, maxLength: 4 }),
});
const settings = fc.constant(defaultSettings(FIXTURE_THEME_POOL));

const clientMessage: fc.Arbitrary<ClientMessage> = fc.oneof(
  fc.record({ type: fc.constant("ready" as const), ready: fc.boolean() }),
  fc.record({ type: fc.constant("settings" as const), settings }),
  fc.constant({ type: "start" as const }),
  stroke,
  guess,
  fc.record({ type: fc.constant("submit" as const), turnId, label, confidence }),
  fc.record({
    type: fc.constant("chat" as const),
    text: fc.string({ minLength: 1, maxLength: 140 }),
  }),
  fc.record({ type: fc.constant("sync_request" as const), fromSeq: count }),
  fc.record({
    type: fc.constant("power_up" as const),
    turnId,
    proof: fc.string({ minLength: 1, maxLength: 512 }),
  }),
  fc.record({
    type: fc.constant("rename" as const),
    handle: fc.string({ minLength: 1, maxLength: 40 }),
  }),
);

const snapshot: fc.Arbitrary<MessageOf<ServerMessage, "snapshot">> = fc.record({
  type: fc.constant("snapshot" as const),
  code,
  name: fc.option(roomName, { nil: null }),
  phase: fc.constantFrom("lobby" as const, "playing" as const, "ended" as const),
  hostId: id,
  settings,
  players: fc.array(player, { maxLength: 3 }),
  tombstones: fc.array(label, { maxLength: 3 }),
  turn: fc.option(turn, { nil: null }),
  fuseRemainingMs: fc.option(count, { nil: null }),
  strokes: fc.constant([]),
  nextSeq: count,
  wentPrivateWhenEmpty: fc.boolean(),
});

const serverMessage: fc.Arbitrary<ServerMessage> = fc.oneof(
  fc.record({
    type: fc.constant("hello" as const),
    protocolVersion: fc.integer({ min: 1, max: 9 }),
    playerId: id,
    hostId: id,
  }),
  snapshot,
  fc.record({
    type: fc.constant("presence" as const),
    players: fc.array(player, { maxLength: 3 }),
    hostId: id,
  }),
  fc.record({ type: fc.constant("settings" as const), settings }),
  turn.map((value) => ({ type: "turn_start" as const, ...value })),
  stroke,
  guess,
  fc.record({
    type: fc.constant("chat" as const),
    from: id,
    handle,
    text: fc.string({ minLength: 1, maxLength: 140 }),
    at: count,
  }),
  fc.record({
    type: fc.constant("submit_rejected" as const),
    turnId,
    reason: fc.constant("off_theme" as const),
  }),
  fc.record({
    type: fc.constant("turn_result" as const),
    turnId,
    outcome: fc.constantFrom("confirmed" as const, "timed_out" as const),
    tombstone: fc.option(label, { nil: null }),
    points: byPlayer,
    hearts: byPlayer,
    out: fc.array(id, { maxLength: 3 }),
    standings: fc.array(standing, { maxLength: 3 }),
  }),
  fc.record({
    type: fc.constant("category_change" as const),
    themeId: label,
    prompt: fc.string({ minLength: 1, maxLength: 60 }),
    classes: fc.array(label, { minLength: 1, maxLength: 6 }),
  }),
  fc.record({
    type: fc.constant("match_end" as const),
    matchId: id,
    reason: fc.constantFrom(...MATCH_END_REASONS),
    winnerId: fc.option(id, { nil: null }),
    standings: fc.array(standing, { maxLength: 3 }),
  }),
  fc.record({
    type: fc.constant("match_credited" as const),
    matchId: id,
    credited: fc.array(fc.record({ playerId: id, points: count }), { maxLength: 3 }),
  }),
  fc.record({
    type: fc.constant("power_up_applied" as const),
    turnId,
    playerId: id,
    powerUpId: fc.constantFrom(...POWER_UP_IDS),
    fuseMs: fc.integer({ min: 1, max: 30_000 }),
    seq: count,
  }),
  fc.record({
    type: fc.constant("power_up_rejected" as const),
    turnId,
    reason: fc.constantFrom(...POWER_UP_REJECT_REASONS),
  }),
  fc.record({ type: fc.constant("error" as const), code: fc.constantFrom(...ROOM_ERROR_CODES) }),
);

const lobbyMessage: fc.Arbitrary<LobbyMessage> = fc.oneof(
  fc.record({
    type: fc.constant("hello" as const),
    protocolVersion: fc.integer({ min: 1, max: 9 }),
  }),
  fc.record({ type: fc.constant("lobby_cards" as const), cards: fc.array(card, { maxLength: 4 }) }),
  fc.record({ type: fc.constant("lobby_card" as const), card }),
  fc.record({ type: fc.constant("lobby_remove" as const), code }),
);

describe("P1 message round-trip", () => {
  it.each([
    ["client", clientMessageSchema, clientMessage],
    ["server", serverMessageSchema, serverMessage],
    ["lobby", lobbyMessageSchema, lobbyMessage],
  ] as const)("a %s message survives JSON and parseMessage", (_name, union, arbitrary) => {
    fc.assert(
      fc.property(arbitrary as fc.Arbitrary<unknown>, (message) => {
        expect(parseMessage(union, JSON.stringify(message))).toEqual(message);
      }),
      { numRuns: 300 },
    );
  });
});

describe("P2 parseMessage never throws", () => {
  it.each([
    ["client", clientMessageSchema],
    ["server", serverMessageSchema],
    ["lobby", lobbyMessageSchema],
  ] as const)("returns a %s message or null for any JSON value", (_name, union) => {
    fc.assert(
      fc.property(fc.jsonValue(), (value) => {
        const result = parseMessage(union, JSON.stringify(value));
        expect(result === null || typeof result === "object").toBe(true);
      }),
      { numRuns: 300 },
    );
  });

  it("returns null for any non-JSON text or non-string input", () => {
    fc.assert(
      fc.property(fc.oneof(fc.string(), fc.anything()), (raw) => {
        const result = parseMessage(serverMessageSchema, raw);
        expect(result === null || typeof result === "object").toBe(true);
      }),
      { numRuns: 300 },
    );
  });
});
