import type { HomeDaily, HomeRequest, HomeRoom } from "./copy";

/**
 * Demo content for the home hill outside production, matching the approved prototype. The names
 * are fictional (decision S18). Production passes live data or nothing until those reads exist.
 */
export const DEMO_ROOMS: readonly HomeRoom[] = [
  { code: "WHLS", name: "Wheels of Doom", players: 5, maxPlayers: 8 },
  { code: "SNAK", name: "Spooky Snacks", players: 3, maxPlayers: 8 },
  { code: "MOON", name: "Moon Pie Club", players: 7, maxPlayers: 8 },
  { code: "NBUS", name: "Night Bus", players: 2, maxPlayers: 8 },
  { code: "BONE", name: "Bone Zone", players: 6, maxPlayers: 8 },
  { code: "CRPT", name: "Cozy Crypt", players: 4, maxPlayers: 8 },
  { code: "TOST", name: "Ghost Toast", players: 3, maxPlayers: 8 },
  { code: "INKW", name: "Inkwell Inn", players: 5, maxPlayers: 8 },
  { code: "BROM", name: "Broom Closet", players: 2, maxPlayers: 8 },
];

export const DEMO_DAILY: HomeDaily = { results: [1, 3], depthM: 19, layer: "Wormy Soil" };

export const DEMO_REQUEST: HomeRequest = {
  requester: "Grave Grounds Coffee",
  ask: "A cup of coffee with a friendly ghost in the steam.",
  endsIn: "3d 6h",
  moreOpen: 2,
  referenceSrc: "/home/coffee-ghost.svg",
  upNow: { src: "/home/skeleton-bike.svg", label: "a skeleton's bike", by: "@crypt_kitten" },
  reward: { name: "Espresso Auger", kind: "a digging tool" },
};

/** A fresh day: nothing dug yet. */
export const FRESH_DAILY: HomeDaily = { results: [], depthM: 0, layer: null };
