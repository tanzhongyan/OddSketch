import { TIER_METRES as FIXED_TIER_METRES, type PowerUpId } from "@repo/shared/contract";
import type { Drawing } from "~/features/canvas-engine";
import type { LayerId } from "../layers";
import type { Outcome } from "../validity";

// The seven-round run as the frontend reads it (spec daily-dig, design "Data flow of one run").
// The backend `daily` router still serves the earlier single-round shape, so these types are the
// frontend's own contract. `DailyRunPort` (./port) is the one place that maps to the server.

export const ROUNDS_PER_RUN = 7;

export const TIERS = ["crumb", "pebble", "nugget", "crystal", "relic", "moonstone"] as const;
export type Tier = (typeof TIERS)[number];

export const TIER_METRES: Record<Tier, number> = {
  crumb: FIXED_TIER_METRES[1],
  pebble: FIXED_TIER_METRES[2],
  nugget: FIXED_TIER_METRES[3],
  crystal: FIXED_TIER_METRES[4],
  relic: FIXED_TIER_METRES[5],
  moonstone: FIXED_TIER_METRES[6],
};

export const TIER_NAMES: Record<Tier, string> = {
  crumb: "Crumb",
  pebble: "Pebble",
  nugget: "Nugget",
  crystal: "Crystal",
  relic: "Relic",
  moonstone: "Moonstone",
};

export interface RunResult {
  date: string;
  dayNumber: number;
  round: number;
  valid: boolean;
  /** How the round ended, as the server judged it. */
  outcome: Outcome;
  label: string | null;
  tier: Tier | null;
  metres: number;
  totalMetres: number;
  layer: LayerId;
  streak: number;
  points: { depth: number; streakBonus: number };
}

export interface RunTheme {
  round: number;
  themeId: string;
  prompt: string;
  classes: string[];
}

export interface RunToday {
  date: string;
  dayNumber: number;
  themes: RunTheme[];
  challenge: boolean;
  /** ISO timestamp: the next 00:00 UTC. */
  nextPromptAt: string;
  rounds: RunResult[];
}

export interface RunSubmitInput {
  date: string;
  round: number;
  drawing: Drawing;
  label: string | null;
  confidence: number;
}

export interface RunDistribution {
  date: string;
  round: number;
  themeId: string;
  total: number;
  top: { label: string; count: number; percent: number }[];
  other: { count: number; percent: number };
}

export interface RunSummaryRound {
  round: number;
  drawing: Drawing | null;
  label: string | null;
  tier: Tier | null;
  metres: number;
  /** The power-up used in this round, if any. */
  powerUp: PowerUpId | null;
  /** The artist's frame when the round was entered; null or absent means Doodle Box. */
  frame?: string | null;
  /** The pen the round was drawn with; null or absent means Plain Crayon. */
  pen?: string | null;
}

export interface RunSummary {
  date: string;
  dayNumber: number;
  rounds: RunSummaryRound[];
  totalMetres: number;
  layer: LayerId;
  streak: number;
  /** True when any round used a power-up: the run is "Dug with help". */
  assisted: boolean;
  beatPercent: number | null;
}

export type LoadStatus = "pending" | "error" | "success";
