import type { ClientMessage, LobbyMessage, MessageOf, ServerMessage } from "../room-messages";
import { defaultSettings, type RoomSettings } from "../room-settings";
import type { LobbyCard, Player, Standing, Turn } from "../room-state";
import { FIXTURE_IDS } from "./ids";
import { purchaseProofFixture } from "./purchase-proof";
import { FIXTURE_THEME_POOL } from "./room-themes";
import { fixtureDrawing } from "./routes";

const { userA, userB, userC, match } = FIXTURE_IDS;

/** One starting heart and a 500-point cap, so the scripted match ends in a few turns. */
export const fixtureRoomSettings: RoomSettings = {
  ...defaultSettings(FIXTURE_THEME_POOL),
  startingLives: 1,
  maxPoints: 500,
};

export const fixturePlayers: readonly Player[] = [
  {
    id: userA,
    handle: "Moody Teapot 4821",
    character: "blobby",
    pen: "plain-crayon",
    hearts: 1,
    points: 320,
    answers: 2,
    ready: true,
    connected: true,
    out: false,
    joinedAt: 1_763_640_000_000,
    linked: true,
  },
  {
    id: userB,
    handle: "Soggy Biscuit 17",
    character: "sprout",
    pen: "plain-crayon",
    hearts: 1,
    points: 100,
    answers: 1,
    ready: true,
    connected: true,
    out: false,
    joinedAt: 1_763_640_005_000,
    linked: false,
  },
  {
    id: userC,
    handle: "Lumpy Ghost 302",
    character: "blobby",
    pen: "glow-snail",
    hearts: 1,
    points: 40,
    answers: 0,
    ready: true,
    connected: true,
    out: false,
    joinedAt: 1_763_640_009_000,
    linked: true,
  },
];

export const fixtureTurn: Turn = {
  turnId: "turn-7",
  holderId: userA,
  themeId: "garden",
  prompt: "Something in the garden",
  classes: ["flower", "bush", "snail", "tree", "rake", "bird"],
  lap: 2,
  fuseMs: 13_000,
  seq: 40,
  powerUpUsed: false,
};

export const fixtureStandings = (points: [number, number, number]): Standing[] => [
  {
    playerId: userA,
    handle: "Moody Teapot 4821",
    place: 1,
    points: points[0],
    answers: 3,
    linked: true,
  },
  {
    playerId: userB,
    handle: "Soggy Biscuit 17",
    place: 2,
    points: points[1],
    answers: 1,
    linked: false,
  },
  {
    playerId: userC,
    handle: "Lumpy Ghost 302",
    place: 3,
    points: points[2],
    answers: 0,
    linked: true,
  },
];

export const fixtureLobbyCard: LobbyCard = {
  code: "ABCD",
  name: "Creaky Attic",
  hostHandle: "Moody Teapot 4821",
  playerCount: 3,
  maxPlayers: 8,
  poolSize: 4,
  phase: "playing",
};

type ByType<M extends { type: string }> = { [T in M["type"]]: MessageOf<M, T> };

/** One client message per type, as the browser sends it. */
export const clientMessageFixtures: ByType<ClientMessage> = {
  ready: { type: "ready", ready: true },
  settings: { type: "settings", settings: fixtureRoomSettings },
  start: { type: "start" },
  leave: { type: "leave" },
  stroke: { type: "stroke", turnId: "turn-7", seq: 41, ops: [{ op: "end", seq: 41 }] },
  guess: { type: "guess", turnId: "turn-7", label: "flower", confidence: 0.62 },
  submit: { type: "submit", turnId: "turn-7", label: "flower", confidence: 0.62 },
  chat: { type: "chat", text: "that is a lovely snail" },
  sync_request: { type: "sync_request", fromSeq: 38 },
  power_up: { type: "power_up", turnId: "turn-7", proof: purchaseProofFixture.token },
  rename: { type: "rename", handle: "Moody Teapot" },
};

/** The cleared form of `guess`: the Holder wiped the canvas. */
export const clearedGuessFixture: MessageOf<ClientMessage, "guess"> = {
  type: "guess",
  turnId: "turn-7",
  cleared: true,
};

/** One server message per type, as the Room object sends it. */
export const serverMessageFixtures: ByType<ServerMessage> = {
  hello: { type: "hello", protocolVersion: 1, playerId: userA, hostId: userA },
  snapshot: {
    type: "snapshot",
    code: "ABCD",
    name: "Creaky Attic",
    phase: "playing",
    hostId: userA,
    settings: fixtureRoomSettings,
    players: [...fixturePlayers],
    tombstones: ["cup", "fork"],
    turn: fixtureTurn,
    fuseRemainingMs: 9000,
    strokes: fixtureDrawing,
    nextSeq: 42,
    wentPrivateWhenEmpty: false,
  },
  presence: { type: "presence", players: [...fixturePlayers], hostId: userA },
  settings: { type: "settings", settings: fixtureRoomSettings },
  turn_start: { type: "turn_start", ...fixtureTurn },
  stroke: {
    type: "stroke",
    turnId: "turn-7",
    seq: 41,
    ops: [{ op: "points", seq: 41, color: 4, size: 5, points: [[20, 20, 0]] }],
  },
  guess: { type: "guess", turnId: "turn-7", label: "flower", confidence: 0.62 },
  chat: {
    type: "chat",
    from: userB,
    handle: "Soggy Biscuit 17",
    text: "that is a lovely snail",
    at: 1_763_640_100_000,
  },
  submit_rejected: { type: "submit_rejected", turnId: "turn-7", reason: "off_theme" },
  turn_result: {
    type: "turn_result",
    turnId: "turn-7",
    outcome: "confirmed",
    tombstone: "flower",
    points: { [userA]: 620, [userB]: 100, [userC]: 40 },
    hearts: { [userA]: 1, [userB]: 1, [userC]: 0 },
    out: [],
    standings: fixtureStandings([620, 100, 40]),
  },
  category_change: {
    type: "category_change",
    themeId: "garden",
    prompt: "Something in the garden",
    classes: fixtureTurn.classes,
  },
  match_end: {
    type: "match_end",
    matchId: match,
    reason: "max_points",
    winnerId: userA,
    standings: fixtureStandings([620, 100, 40]),
  },
  match_credited: {
    type: "match_credited",
    matchId: match,
    credited: [
      { playerId: userA, points: 87 },
      { playerId: userC, points: 4 },
    ],
  },
  power_up_applied: {
    type: "power_up_applied",
    turnId: "turn-7",
    playerId: userA,
    powerUpId: "hint",
    fuseMs: 13_000,
    seq: 44,
  },
  power_up_rejected: { type: "power_up_rejected", turnId: "turn-7", reason: "expired" },
  error: { type: "error", code: "not_host" },
};

/** One lobby message per type. */
export const lobbyMessageFixtures: ByType<LobbyMessage> = {
  hello: { type: "hello", protocolVersion: 1 },
  lobby_cards: { type: "lobby_cards", cards: [fixtureLobbyCard] },
  lobby_card: { type: "lobby_card", card: { ...fixtureLobbyCard, playerCount: 4 } },
  lobby_remove: { type: "lobby_remove", code: "ABCD" },
};
