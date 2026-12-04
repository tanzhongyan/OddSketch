import type {
  LobbyCard,
  Player,
  RoomSettings,
  RoomSnapshot,
  ServerMessage,
  Standing,
  Turn,
} from "@repo/shared/contract";
import { defaultSettings, FIXTURE_THEME_POOL, PROTOCOL_VERSION } from "@repo/shared/contract";
import { initialRoomState, type RoomState } from "../realtime/room-state";

/** Player ids u1 to u8 as the UUIDs the Room object hands out. */
export const ids = Object.fromEntries(
  Array.from({ length: 8 }, (_, i) => [
    `u${i + 1}`,
    `0000000${i + 1}-0000-4000-8000-00000000000${i + 1}`,
  ]),
) as Record<`u${1 | 2 | 3 | 4 | 5 | 6 | 7 | 8}`, string>;

const MATCH_ID = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";

export function makeSettings(over: Partial<RoomSettings> = {}): RoomSettings {
  return { ...defaultSettings(FIXTURE_THEME_POOL), ...over };
}

export function makePlayer(over: Partial<Player> & { id: string }): Player {
  return {
    handle: over.id,
    character: "ghost",
    pen: "plain-crayon",
    hearts: 2,
    points: 0,
    answers: 0,
    ready: false,
    out: false,
    connected: true,
    linked: true,
    joinedAt: 1_763_640_000_000,
    ...over,
  };
}

export const fixturePlayers: Player[] = [
  makePlayer({ id: ids.u1, handle: "Ada", ready: true }),
  makePlayer({ id: ids.u2, handle: "Bix" }),
  makePlayer({ id: ids.u3, handle: "Cy", linked: false }),
];

const FIXTURE_CLASSES = ["cat", "dog", "owl", "bat", "frog", "bear", "cow", "pig"];

export function makeTurn(over: Partial<Turn> = {}): Turn {
  return {
    turnId: "t1",
    holderId: ids.u1,
    themeId: "spk-witch",
    prompt: "Draw a pet or farm animal",
    classes: FIXTURE_CLASSES,
    lap: 0,
    fuseMs: 15000,
    seq: 1,
    powerUpUsed: false,
    ...over,
  };
}

export function makeSnapshot(over: Partial<RoomSnapshot> = {}): RoomSnapshot {
  return {
    code: "ABCD",
    name: "Creaky Attic",
    phase: "lobby",
    hostId: ids.u1,
    settings: makeSettings(),
    players: fixturePlayers,
    tombstones: [],
    turn: null,
    fuseRemainingMs: null,
    strokes: [],
    nextSeq: 0,
    wentPrivateWhenEmpty: false,
    ...over,
  };
}

export const standingAda: Standing = {
  playerId: ids.u1,
  handle: "Ada",
  place: 1,
  points: 240,
  answers: 2,
  linked: true,
};
export const standingBix: Standing = {
  playerId: ids.u2,
  handle: "Bix",
  place: 2,
  points: 100,
  answers: 1,
  linked: true,
};
export const standingCy: Standing = {
  playerId: ids.u3,
  handle: "Cy",
  place: 3,
  points: 0,
  answers: 0,
  linked: false,
};
export const fixtureStandings: Standing[] = [standingAda, standingBix, standingCy];

export const lobbyCards: LobbyCard[] = [
  {
    code: "ABCD",
    name: "Creaky Attic",
    hostHandle: "Ada",
    playerCount: 3,
    maxPlayers: 8,
    poolSize: 3,
    phase: "lobby",
  },
  {
    code: "WXYZ",
    name: "Foggy Crypt",
    hostHandle: "Moonlit Marmot",
    playerCount: 8,
    maxPlayers: 8,
    poolSize: 12,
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

/** A room state for stories and component tests, built by folding no messages. */
export function makeRoomState(over: Partial<RoomState> = {}): RoomState {
  return {
    ...initialRoomState(),
    status: "open",
    phase: "lobby",
    selfId: ids.u1,
    hostId: ids.u1,
    settings: makeSettings(),
    players: fixturePlayers,
    ...over,
  };
}

export const helloFor = (playerId: string, hostId = ids.u1): ServerMessage => ({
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
  { atMs: 0, message: helloFor(ids.u1) },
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
      points: { [ids.u1]: 140, [ids.u2]: 0, [ids.u3]: 0 },
      hearts: { [ids.u1]: 2, [ids.u2]: 2, [ids.u3]: 2 },
      out: [],
      standings: fixtureStandings,
    },
  },
  {
    atMs: 4000,
    message: { type: "turn_start", ...makeTurn({ turnId: "t2", holderId: ids.u2, seq: 2 }) },
  },
  {
    atMs: 8000,
    message: {
      type: "turn_result",
      turnId: "t2",
      outcome: "timed_out",
      tombstone: null,
      points: { [ids.u1]: 140, [ids.u2]: 0, [ids.u3]: 0 },
      hearts: { [ids.u1]: 2, [ids.u2]: 1, [ids.u3]: 2 },
      out: [],
      standings: fixtureStandings,
    },
  },
  {
    atMs: 8500,
    message: {
      type: "category_change",
      themeId: "spk-storm",
      prompt: "Draw a wild animal",
      classes: FIXTURE_CLASSES,
    },
  },
  {
    atMs: 9000,
    message: {
      type: "match_end",
      matchId: MATCH_ID,
      reason: "last_standing",
      winnerId: ids.u1,
      standings: fixtureStandings,
    },
  },
  {
    atMs: 9500,
    message: {
      type: "match_credited",
      matchId: MATCH_ID,
      credited: [
        { playerId: ids.u1, points: 24 },
        { playerId: ids.u2, points: 10 },
      ],
    },
  },
];

export const LONG_HANDLE = "Sir Reginald Fluffernutter the Third of Marshmallow Hollow";

export const eightPlayers: Player[] = Array.from({ length: 8 }, (_, i) =>
  makePlayer({
    id: ids[`u${i + 1}` as keyof typeof ids],
    handle: ["Ada", "Bix", "Cy", "Dot", "Eli", "Fay", "Gus", "Hal"][i] ?? `P${i}`,
    ready: i % 2 === 0,
  }),
);

/** A match in progress for stories: fuse starts at 0 on the caller's clock, two answers buried, a little chat. */
export function makePlayingState(over: Partial<RoomState> = {}): RoomState {
  return makeRoomState({
    phase: "playing",
    turn: { ...makeTurn(), startedAt: 0, endedAt: null, activePowerUp: null },
    tombstones: ["cat", "dog"],
    chat: [
      { id: 1, from: ids.u2, handle: "Bix", text: "that is a cat??" },
      { id: 2, from: ids.u3, handle: "Cy", text: "draw faster" },
    ],
    ...over,
  });
}
