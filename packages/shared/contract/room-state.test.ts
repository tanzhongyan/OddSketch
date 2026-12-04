import { describe, expect, it } from "vitest";
import {
  defaultSettings,
  FIXTURE_THEME_POOL,
  lobbyCardSchema,
  playerSchema,
  roomPhaseSchema,
  roomSnapshotSchema,
  standingSchema,
  turnSchema,
} from "./index";

const USER = "11111111-1111-4111-8111-111111111111";

const player = {
  id: USER,
  handle: "Moody Teapot 4821",
  character: "blobby",
  pen: "plain-crayon",
  hearts: 2,
  points: 0,
  answers: 0,
  ready: true,
  connected: true,
  out: false,
  joinedAt: 1_763_640_000_000,
  linked: false,
};

const turn = {
  turnId: "turn-1",
  holderId: USER,
  themeId: "kitchen",
  prompt: "Something in the kitchen",
  classes: ["cup", "fork"],
  lap: 0,
  fuseMs: 15_000,
  seq: 4,
  powerUpUsed: false,
};

const snapshot = {
  code: "ABCD",
  name: "Creaky Attic",
  phase: "playing",
  hostId: USER,
  settings: defaultSettings(FIXTURE_THEME_POOL),
  players: [player],
  tombstones: ["spoon"],
  turn,
  fuseRemainingMs: 9000,
  strokes: [],
  nextSeq: 5,
  wentPrivateWhenEmpty: false,
};

describe("room state", () => {
  it("has the three phases and no pick phase", () => {
    expect(roomPhaseSchema.options).toEqual(["lobby", "playing", "ended"]);
  });

  it("parses a player, a turn, a standing, a snapshot and a lobby card", () => {
    expect(playerSchema.parse(player)).toEqual(player);
    expect(turnSchema.parse(turn)).toEqual(turn);
    const standing = {
      playerId: USER,
      handle: "Moody",
      place: 1,
      points: 300,
      answers: 2,
      linked: true,
    };
    expect(standingSchema.parse(standing)).toEqual(standing);
    expect(roomSnapshotSchema.parse(snapshot)).toEqual(snapshot);
    const card = {
      code: "ABCD",
      name: "Creaky Attic",
      hostHandle: "Moody",
      playerCount: 3,
      maxPlayers: 8,
      poolSize: 4,
      phase: "lobby",
    };
    expect(lobbyCardSchema.parse(card)).toEqual(card);
  });

  it.each([
    ["six hearts", { ...player, hearts: 6 }],
    ["a non-uuid id", { ...player, id: "bob" }],
    ["an extra key", { ...player, admin: true }],
    ["a fractional point", { ...player, points: 1.5 }],
  ])("rejects a player with %s", (_name, value) => {
    expect(playerSchema.safeParse(value).success).toBe(false);
  });

  it("rejects a snapshot with nine players or a bad code", () => {
    const nine = Array.from({ length: 9 }, () => player);
    expect(roomSnapshotSchema.safeParse({ ...snapshot, players: nine }).success).toBe(false);
    expect(roomSnapshotSchema.safeParse({ ...snapshot, code: "abcd" }).success).toBe(false);
  });

  it("accepts a lobby snapshot with no turn and no fuse", () => {
    const lobby = { ...snapshot, phase: "lobby", turn: null, fuseRemainingMs: null };
    expect(roomSnapshotSchema.safeParse(lobby).success).toBe(true);
  });

  it("gives a private room no name and caps a name at 18 characters", () => {
    expect(roomSnapshotSchema.safeParse({ ...snapshot, name: null }).success).toBe(true);
    expect(roomSnapshotSchema.safeParse({ ...snapshot, name: "x".repeat(19) }).success).toBe(false);
  });

  it("rejects a turn with no classes", () => {
    expect(turnSchema.safeParse({ ...turn, classes: [] }).success).toBe(false);
  });
});
