import type { BalloonStage } from "./balloon";

/** Milliseconds between fuse ticks, by stage. */
export const TICK_GAP_MS: Record<BalloonStage, number> = {
  calm: 1000,
  wobbling: 500,
  worried: 250,
  panicked: 120,
};

/** Cracks showing at each stage. They grow in order and stay once drawn. */
export const CRACKS_BY_STAGE: Record<BalloonStage, number> = {
  calm: 0,
  wobbling: 0,
  worried: 2,
  panicked: 4,
};

/** Crack paths in a 100x100 viewBox, on the pumpkin lobes. */
export const CRACK_PATHS = [
  "M43 34l-5 8 6 5",
  "M61 38l5 8-4 6",
  "M36 62l-6 5 4 6",
  "M66 64l6 3-2 7",
] as const;

/** How long one crack takes to draw in. */
export const CRACK_DRAW_MS = 400;

/** The explosion timeline: a short swell, then a flash and chunks flying out. Under 900 ms in all. */
export const BURST = {
  windUpMs: 140,
  swell: 1.12,
  flashMs: 280,
  boxShakeMs: 200,
  pieceCount: 8,
  seedCount: 6,
  flyMs: 560,
  fadeMs: 180,
} as const;

/** When the pumpkin bursts, after the swell. */
export const BURST_AT_MS = BURST.windUpMs;
/** The pieces fade over the last `fadeMs` of their flight; the POP label goes a beat later. */
export const BURST_END_MS = BURST_AT_MS + BURST.flyMs + 80;
