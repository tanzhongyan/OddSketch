import { VOTE_MIN_DUELS, VOTE_POINTS, VOTE_POINTS_DAILY_MAX } from "@repo/shared/contract";
import { AD_ROUND_MS } from "./schemas/ad-bounties";

const SECONDS = AD_ROUND_MS / 1000;

/** The lead of one Board screen: a headline, one line and the steps behind "How it works". */
export interface BoardIntroCopy {
  headline: string;
  lead: string;
  steps: readonly string[];
}

const playSteps = [
  "Pick an open Request.",
  `Draw it in ${SECONDS} seconds.`,
  "Vote on other players' drawings.",
  "Winners earn points and cosmetics, never cash.",
] as const;

/**
 * Board copy. Player copy never uses the words ad, ads, advert, sponsor, brand or bounty
 * (decision S58); only the advertiser card speaks to brands.
 */
export const BOARD_COPY = {
  board: {
    headline: "Draw what they ask. Win the vote.",
    lead: `Pick a Request, draw it in ${SECONDS} seconds, then vote on the best.`,
    steps: playSteps,
  },
  request: {
    headline: "Draw it, then vote on it.",
    lead: `You get ${SECONDS} seconds to draw. When drawing closes, everyone votes.`,
    steps: playSteps,
  },
  draw: {
    headline: `You get ${SECONDS} seconds.`,
    lead: "Press Start, then draw what the Request asks for.",
    steps: [
      "Press Start to begin the clock.",
      "Draw what the Request asks for.",
      "Send it before time runs out.",
      "We check every drawing before it goes up.",
    ],
  },
  vote: {
    headline: "Pick the drawing you like more.",
    lead: "Tap or click a drawing to vote. Skip a pair if you cannot choose.",
    steps: [
      "Sides are shuffled. You never see your own drawing or the same pair twice.",
      `Every drawing gets ${VOTE_MIN_DUELS} duels first. Steady wins rank higher than lucky ones.`,
      "Always picking the same side voids your votes.",
      `Each counted vote earns ${VOTE_POINTS} points when the Request closes, up to ${VOTE_POINTS_DAILY_MAX} a day.`,
    ],
  },
  howItWorks: "How it works",
  pinnedNote: "Past winners. Tap or click one to replay it.",
  advertiser: {
    title: "Put your brand on the board",
    line: "Post a Doodle Request and players draw your brand, then vote on the best.",
    action: "Partner with us",
    href: "/sponsor#advertise",
  },
} as const satisfies Record<"board" | "request" | "draw" | "vote", BoardIntroCopy> &
  Record<string, unknown>;

/** The advertiser section on `/sponsor`, the target of the Board's "Partner with us" button. */
export const ADVERTISER_COPY = {
  title: "Put your brand on the board",
  line: "Post a Doodle Request. Players draw it, vote on the best, and the winners stay pinned on the board.",
  points: [
    "Your name and link on the Request",
    "Your reference picture beside every canvas",
    "Winning drawings pinned on the public wall",
  ],
  action: "Email us",
  subject: "Doodle Request partnership",
} as const;
