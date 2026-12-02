import type { LobbyCard } from "@repo/shared/contract";
import type { HomeDaily, HomeRequest } from "./copy";

const ROOM_POOL: ReadonlyArray<{
  code: string;
  name: string;
  playerCount: number;
  maxPlayers: number;
  phase: LobbyCard["phase"];
}> = [
  { code: "WHLS", name: "Wheels of Doom", playerCount: 5, maxPlayers: 8, phase: "lobby" },
  { code: "SNAK", name: "Spooky Snacks", playerCount: 3, maxPlayers: 8, phase: "lobby" },
  { code: "MOON", name: "Moon Pie Club", playerCount: 8, maxPlayers: 8, phase: "lobby" },
  { code: "NBUS", name: "Night Bus", playerCount: 2, maxPlayers: 8, phase: "lobby" },
  { code: "BONE", name: "Bone Zone", playerCount: 6, maxPlayers: 8, phase: "playing" },
  { code: "CRPT", name: "Cozy Crypt", playerCount: 4, maxPlayers: 8, phase: "lobby" },
  { code: "TOST", name: "Ghost Toast", playerCount: 3, maxPlayers: 8, phase: "lobby" },
  { code: "INKW", name: "Inkwell Inn", playerCount: 5, maxPlayers: 8, phase: "playing" },
  { code: "BROM", name: "Broom Closet", playerCount: 2, maxPlayers: 8, phase: "lobby" },
  { code: "LANT", name: "Lantern Lane", playerCount: 4, maxPlayers: 8, phase: "lobby" },
  { code: "MIST", name: "Misty Attic", playerCount: 7, maxPlayers: 8, phase: "lobby" },
  { code: "CRAY", name: "Crayon Barn", playerCount: 5, maxPlayers: 8, phase: "lobby" },
  { code: "PUMK", name: "Pumpkin Patch", playerCount: 6, maxPlayers: 8, phase: "playing" },
  { code: "MOSS", name: "Mossy Porch", playerCount: 3, maxPlayers: 8, phase: "lobby" },
  { code: "ACRN", name: "Acorn Loft", playerCount: 4, maxPlayers: 8, phase: "lobby" },
  { code: "KETT", name: "Kettle House", playerCount: 8, maxPlayers: 8, phase: "playing" },
  { code: "BELL", name: "Bell Tower", playerCount: 2, maxPlayers: 8, phase: "lobby" },
  { code: "DUSK", name: "Dusk Diner", playerCount: 5, maxPlayers: 8, phase: "lobby" },
  { code: "MOTH", name: "Moth Ballroom", playerCount: 6, maxPlayers: 8, phase: "lobby" },
  { code: "PLUM", name: "Plum Gazebo", playerCount: 3, maxPlayers: 8, phase: "lobby" },
];

/** Builds `count` deterministic demo rooms (0 to 20), mixing open, mid-match and full states. */
export function makeDemoRooms(count: number): LobbyCard[] {
  return ROOM_POOL.slice(0, count).map((room, i) => ({
    ...room,
    hostHandle: `Ghost${i + 1}`,
    poolSize: 12,
  }));
}

/**
 * Demo content for the home hill stories and fixtures. The names are fictional (decision S18).
 */
export const DEMO_ROOMS: readonly LobbyCard[] = makeDemoRooms(9);

export const DEMO_DAILY: HomeDaily = { results: [1, 3], depthM: 19, layer: "Wormy Soil" };

const futureIso = (hoursFromNow: number) =>
  new Date(Date.now() + hoursFromNow * 60 * 60 * 1000).toISOString();

export const DEMO_REQUEST: HomeRequest = {
  id: "0b6f1c1e-3c7e-4f0a-9d53-1a1a1a1a0001",
  requesterName: "Grave Grounds Coffee",
  description: "A cup of coffee with a friendly ghost in the steam.",
  phase: "drawing",
  endsAt: futureIso(78),
  moreOpen: 2,
  referenceImage: {
    url: "/home/coffee-ghost.svg",
    alt: "A pink coffee mug with a cheerful little ghost rising from the steam.",
  },
  prizes: { entryPoints: 50, topThree: ["Espresso Auger"] },
  drawHref: "/board/0b6f1c1e-3c7e-4f0a-9d53-1a1a1a1a0001/draw",
  voteHref: "/board/0b6f1c1e-3c7e-4f0a-9d53-1a1a1a1a0001/vote",
};

export const DEMO_VOTING_REQUEST: HomeRequest = {
  id: "0b6f1c1e-3c7e-4f0a-9d53-1a1a1a1a0002",
  requesterName: "Bonebreak Bikes",
  description: "A wide-eyed loaf of bread running away on tiny legs.",
  phase: "voting",
  endsAt: futureIso(26),
  moreOpen: 1,
  referenceImage: null,
  prizes: { entryPoints: 50, topThree: ["Spoke Pick"] },
  drawHref: "/board/0b6f1c1e-3c7e-4f0a-9d53-1a1a1a1a0002/draw",
  voteHref: "/board/0b6f1c1e-3c7e-4f0a-9d53-1a1a1a1a0002/vote",
};

/** A fresh day: nothing dug yet. */
export const FRESH_DAILY: HomeDaily = { results: [], depthM: 0, layer: null };
