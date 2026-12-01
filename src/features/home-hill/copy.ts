import { ROUND_MS } from "~/features/daily-dig";

/** Home copy. It never uses the words ad, ads, advert, sponsor, brand or bounty (decision S58). */
export const HOME_COPY = {
  title: "Pick a spot on the",
  titleMark: "crayon hill",
  intro: "Three ways to play. Pick a place on the hill and start drawing.",
  daily: {
    title: "Daily Dig",
    line: `Draw 7 things, ${ROUND_MS / 1000} seconds each. Rarer answers dig deeper.`,
    facts: ["Just you", "About 5 min", "Once a day"],
    href: "/daily",
  },
  multiplayer: {
    title: "Ghost Rooms",
    line: "Every house is a live room. Pass the pumpkin and draw before it pops.",
    players: "2 to 8 players",
    create: "Create room",
    join: "Join by code",
    quick: "Quick join",
    href: "/rooms",
  },
  draw: {
    title: "Doodle Requests",
    line: "Someone asked for a drawing. Draw it, others vote, the best goes up on the board.",
    facts: ["Just you, then everyone votes", "30 s"],
    action: "Draw it",
    vote: "Vote on drawings",
    href: "/board",
  },
} as const;

/** Today's Daily Dig as the home dig tag shows it. */
export interface HomeDaily {
  /** Tier (1 to 6) of each finished round, or null for a failed round. */
  results: (number | null)[];
  depthM: number;
  /** The layer the dig has reached, for example "Wormy Soil". */
  layer: string | null;
}

export type DailyStage = "fresh" | "progress" | "done";

export function dailyStage(daily: HomeDaily): DailyStage {
  if (daily.results.length === 0) return "fresh";
  return daily.results.length >= 7 ? "done" : "progress";
}

/** The top line of the dig tag and the label of the big Daily button. */
export function dailyCopy(daily: HomeDaily): { status: string; action: string } {
  const stage = dailyStage(daily);
  if (stage === "fresh") return { status: "Not started yet", action: "Start today's dig" };
  if (stage === "done") return { status: "All 7 rounds done", action: "See today's dig" };
  const round = daily.results.length + 1;
  return { status: `Round ${round} of 7`, action: `Continue round ${round}` };
}

/** One live public room, drawn as a house on the hill. */
export interface HomeRoom {
  code: string;
  name: string;
  players: number;
  maxPlayers: number;
}

/** "9 rooms live · 37 players", or the empty line. */
export function roomsLine(rooms: readonly HomeRoom[]): { lead: string; rest: string | null } {
  if (rooms.length === 0) return { lead: "No rooms live yet", rest: null };
  const players = rooms.reduce((sum, room) => sum + room.players, 0);
  return {
    lead: `${rooms.length} room${rooms.length === 1 ? "" : "s"} live`,
    rest: `${players} player${players === 1 ? "" : "s"}`,
  };
}

/** The Request pinned on the home notice board. */
export interface HomeRequest {
  requester: string;
  ask: string;
  endsIn: string;
  moreOpen: number;
  referenceSrc: string | null;
  upNow: { src: string; label: string; by: string } | null;
  reward: { name: string; kind: string };
}

export const BANNED_WORDS = /\b(ads?|advert\w*|sponsors?|sponsored|brands?|bount(?:y|ies))\b/i;
