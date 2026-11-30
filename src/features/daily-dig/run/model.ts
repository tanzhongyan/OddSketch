import type { Drawing } from "~/features/canvas-engine";

// The seven-round run as the frontend reads it (spec daily-dig, design "Data flow of one run").
// The backend `daily` router still serves the earlier single-round shape, so these types are the
// frontend's own contract. `DailyRunPort` (./port) is the one place that maps to the server.

export const ROUNDS_PER_RUN = 7;

export const TIERS = ["crumb", "pebble", "nugget", "crystal", "relic", "moonstone"] as const;
export type Tier = (typeof TIERS)[number];

export const TIER_METRES: Record<Tier, number> = {
  crumb: 4,
  pebble: 8,
  nugget: 15,
  crystal: 28,
  relic: 45,
  moonstone: 70,
};

export const TIER_NAMES: Record<Tier, string> = {
  crumb: "Crumb",
  pebble: "Pebble",
  nugget: "Nugget",
  crystal: "Crystal",
  relic: "Relic",
  moonstone: "Moonstone",
};

/** Largest possible total: seven Moonstones. */
export const MAX_TOTAL_METRES = ROUNDS_PER_RUN * TIER_METRES.moonstone;

export const LAYER_IDS = [
  "sunny-lawn",
  "wormy-soil",
  "root-tangle",
  "junk-drawer",
  "clay-cellar",
  "bone-attic",
  "gem-pocket",
  "gold-vein",
  "candy-core",
] as const;
export type LayerId = (typeof LAYER_IDS)[number];

export interface Layer {
  id: LayerId;
  name: string;
  /** 1 to 9: picks the `stratum-n` colour tokens. */
  index: number;
  fromMetres: number;
}

export const LAYERS: readonly Layer[] = [
  { id: "sunny-lawn", name: "Sunny Lawn", index: 1, fromMetres: 0 },
  { id: "wormy-soil", name: "Wormy Soil", index: 2, fromMetres: 10 },
  { id: "root-tangle", name: "Root Tangle", index: 3, fromMetres: 40 },
  { id: "junk-drawer", name: "Junk Drawer", index: 4, fromMetres: 80 },
  { id: "clay-cellar", name: "Clay Cellar", index: 5, fromMetres: 130 },
  { id: "bone-attic", name: "Bone Attic", index: 6, fromMetres: 190 },
  { id: "gem-pocket", name: "Gem Pocket", index: 7, fromMetres: 250 },
  { id: "gold-vein", name: "Gold Vein", index: 8, fromMetres: 310 },
  { id: "candy-core", name: "Candy Core", index: 9, fromMetres: 400 },
];

/** The metres at which the core starts and the tool breaks. */
export const CORE_METRES = 400;

export function layerOf(totalMetres: number): Layer {
  let found = LAYERS[0] as Layer;
  for (const layer of LAYERS) {
    if (totalMetres >= layer.fromMetres) found = layer;
  }
  return found;
}

export function layerById(id: LayerId): Layer {
  return LAYERS.find((layer) => layer.id === id) ?? (LAYERS[0] as Layer);
}

export interface RunResult {
  date: string;
  dayNumber: number;
  round: number;
  valid: boolean;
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
}

export interface RunSummary {
  date: string;
  dayNumber: number;
  rounds: RunSummaryRound[];
  totalMetres: number;
  layer: LayerId;
  streak: number;
  beatPercent: number | null;
}

export type LoadStatus = "pending" | "error" | "success";
