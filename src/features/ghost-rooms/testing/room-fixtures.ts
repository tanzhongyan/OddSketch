import { initialRoomState, type RoomState } from "../realtime/room-state";
import type {
  LobbyCard,
  Player,
  RoomSettings,
  RoomSnapshot,
  ServerMessage,
  Standing,
  Turn,
} from "../room-protocol";
import { defaultRoomSettings, PROTOCOL_VERSION } from "../room-protocol";

const FIXTURE_POOL = ["spk-witch", "spk-wings", "spk-storm"];

export function makeSettings(over: Partial<RoomSettings> = {}): RoomSettings {
  return { ...defaultRoomSettings(FIXTURE_POOL), ...over };
}

export function makePlayer(over: Partial<Player> & { id: string }): Player {
  return {
    handle: over.id,
    character: "ghost",
    hearts: 2,
    points: 0,
    answers: 0,
    ready: false,
    out: false,
    connected: true,
    linked: true,
    ...over,
  };
}

export const fixturePlayers: Player[] = [
  makePlayer({ id: "u1", handle: "Ada", ready: true }),
  makePlayer({ id: "u2", handle: "Bix" }),
  makePlayer({ id: "u3", handle: "Cy", linked: false }),
];

const FIXTURE_CLASSES = ["cat", "dog", "owl", "bat", "frog", "bear", "cow", "pig"];

export function makeTurn(over: Partial<Turn> = {}): Turn {
  return {
    turnId: "t1",
    holderId: "u1",
    themeId: "spk-witch",
    prompt: "Draw a pet or farm animal",
    classes: FIXTURE_CLASSES,
    lap: 0,
    fuseMs: 15000,
    seq: 1,
    ...over,
  };
}

export function makeSnapshot(over: Partial<RoomSnapshot> = {}): RoomSnapshot {
  return {
    code: "ABCD",
    phase: "lobby",
    hostId: "u1",
    settings: makeSettings(),
    players: fixturePlayers,
    tombstones: [],
    turn: null,
    fuseRemainingMs: null,
    strokes: [],
    nextSeq: 0,
    ...over,
  };
}

export const standingAda: Standing = {
  playerId: "u1",
  handle: "Ada",
  place: 1,
  points: 240,
  answers: 2,
  linked: true,
};
export const standingBix: Standing = {
  playerId: "u2",
  handle: "Bix",
  place: 2,
  points: 100,
  answers: 1,
  linked: true,
};
export const standingCy: Standing = {
  playerId: "u3",
  handle: "Cy",
  place: 3,
  points: 0,
  answers: 0,
  linked: false,
};
export const fixtureStandings: Standing[] = [standingAda, standingBix, standingCy];

export const lobbyCards: LobbyCard[] = [
  { code: "ABCD", hostHandle: "Ada", playerCount: 3, maxPlayers: 8, poolSize: 3, phase: "lobby" },
  {
    code: "WXYZ",
    hostHandle: "Moonlit Marmot",
    playerCount: 8,
    maxPlayers: 8,
    poolSize: 12,
    phase: "playing",
  },
  { code: "QRST", hostHandle: "Bix", playerCount: 2, maxPlayers: 4, poolSize: 1, phase: "lobby" },
];

/** A room state for stories and component tests, built by folding no messages. */
export function makeRoomState(over: Partial<RoomState> = {}): RoomState {
  return {
    ...initialRoomState(),
    status: "open",
    phase: "lobby",
    selfId: "u1",
    hostId: "u1",
    settings: makeSettings(),
    players: fixturePlayers,
    ...over,
  };
}

export const helloFor = (playerId: string, hostId = "u1"): ServerMessage => ({
  type: "hello",
  protocolVersion: PROTOCOL_VERSION,
  playerId,
  hostId,
});

/**
 * A short match as the server would send it, for the fake channel and the mock server:
 * a rejected submit, a confirmed turn, a burnt turn, a category change and the end.
 */
export const scriptedMatch: { atMs: number; message: ServerMessage }[] = [
  { atMs: 0, message: helloFor("u1") },
  { atMs: 0, message: { type: "snapshot", ...makeSnapshot() } },
  { atMs: 500, message: { type: "turn_start", ...makeTurn() } },
  { atMs: 1500, message: { type: "submit_rejected", turnId: "t1", reason: "off_theme" } },
  {
    atMs: 3000,
    message: {
      type: "turn_result",
      turnId: "t1",
      outcome: "confirmed",
      tombstone: "cat",
      points: { u1: 140, u2: 0, u3: 0 },
      hearts: { u1: 2, u2: 2, u3: 2 },
      out: [],
      standings: fixtureStandings,
    },
  },
  {
    atMs: 4000,
    message: { type: "turn_start", ...makeTurn({ turnId: "t2", holderId: "u2", seq: 2 }) },
  },
  {
    atMs: 8000,
    message: {
      type: "turn_result",
      turnId: "t2",
      outcome: "timed_out",
      tombstone: null,
      points: { u1: 140, u2: 0, u3: 0 },
      hearts: { u1: 2, u2: 1, u3: 2 },
      out: [],
      standings: fixtureStandings,
    },
  },
  {
    atMs: 8500,
    message: {
      type: "category_change",
      themeId: "spk-wings",
      prompt: "Draw a wild animal",
      classes: FIXTURE_CLASSES,
    },
  },
  {
    atMs: 9000,
    message: {
      type: "match_end",
      matchId: "m1",
      reason: "last_standing",
      winnerId: "u1",
      standings: fixtureStandings,
    },
  },
  {
    atMs: 9500,
    message: { type: "match_credited", matchId: "m1", credited: { u1: 240, u2: 100 } },
  },
];

export const LONG_HANDLE = "Sir Reginald Fluffernutter the Third of Marshmallow Hollow";

export const eightPlayers: Player[] = Array.from({ length: 8 }, (_, i) =>
  makePlayer({
    id: `u${i + 1}`,
    handle: ["Ada", "Bix", "Cy", "Dot", "Eli", "Fay", "Gus", "Hal"][i] ?? `P${i}`,
    ready: i % 2 === 0,
  }),
);

/** A match in progress for stories: fuse starts at 0 on the caller's clock, two answers buried, a little chat. */
export function makePlayingState(over: Partial<RoomState> = {}): RoomState {
  return makeRoomState({
    phase: "playing",
    turn: { ...makeTurn(), startedAt: 0, endedAt: null },
    tombstones: ["cat", "dog"],
    chat: [
      { id: 1, from: "u2", handle: "Bix", text: "that is a cat??" },
      { id: 2, from: "u3", handle: "Cy", text: "draw faster" },
    ],
    ...over,
  });
}
