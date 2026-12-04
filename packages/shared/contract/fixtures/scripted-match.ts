import type { ServerMessage } from "../room-messages";
import { FIXTURE_IDS } from "./ids";
import {
  fixturePlayers,
  fixtureRoomSettings,
  fixtureStandings,
  fixtureTurn,
  serverMessageFixtures,
} from "./messages";

export type ScriptStep = { atMs: number; message: ServerMessage };

const { userA, userB, userC } = FIXTURE_IDS;

const kitchenTurn = {
  ...fixtureTurn,
  turnId: "turn-6",
  holderId: userC,
  themeId: "kitchen",
  prompt: "Something in the kitchen",
  classes: ["cup", "fork", "spoon", "knife", "teapot", "oven"],
  seq: 30,
};

/**
 * Player A's view of the end of a three-player match with one starting heart and a 500-point cap:
 * C times out and is out, the category moves on, A is rejected once, then buries a Moonstone
 * answer and passes the cap.
 */
export const scriptedMatch: readonly ScriptStep[] = [
  { atMs: 0, message: serverMessageFixtures.hello },
  {
    atMs: 0,
    message: {
      type: "snapshot",
      code: "ABCD",
      name: "Creaky Attic",
      phase: "playing",
      hostId: userA,
      settings: fixtureRoomSettings,
      players: [...fixturePlayers],
      tombstones: ["cup", "fork"],
      turn: null,
      fuseRemainingMs: null,
      strokes: [],
      nextSeq: 30,
      wentPrivateWhenEmpty: false,
    },
  },
  { atMs: 500, message: { type: "turn_start", ...kitchenTurn } },
  {
    atMs: 1500,
    message: {
      type: "stroke",
      turnId: "turn-6",
      seq: 30,
      ops: [{ op: "points", seq: 30, color: 1, size: 5, points: [[60, 60, 0]] }],
    },
  },
  {
    atMs: 2000,
    message: { type: "guess", turnId: "turn-6", label: "spoon", confidence: 0.31 },
  },
  {
    atMs: 13_500,
    message: {
      type: "turn_result",
      turnId: "turn-6",
      outcome: "timed_out",
      tombstone: null,
      points: { [userA]: 320, [userB]: 100, [userC]: 40 },
      hearts: { [userA]: 1, [userB]: 1, [userC]: 0 },
      out: [userC],
      standings: fixtureStandings([320, 100, 40]),
    },
  },
  { atMs: 16_500, message: serverMessageFixtures.category_change },
  { atMs: 16_500, message: { type: "turn_start", ...fixtureTurn } },
  { atMs: 17_000, message: serverMessageFixtures.stroke },
  {
    atMs: 18_000,
    message: { type: "guess", turnId: "turn-7", label: "cup", confidence: 0.4 },
  },
  { atMs: 18_200, message: serverMessageFixtures.submit_rejected },
  { atMs: 20_000, message: serverMessageFixtures.guess },
  { atMs: 20_300, message: serverMessageFixtures.turn_result },
  { atMs: 23_300, message: serverMessageFixtures.match_end },
  { atMs: 24_000, message: serverMessageFixtures.match_credited },
];
