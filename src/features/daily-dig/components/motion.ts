import { MAX_TOTAL_METRES } from "../layers";
import type { Tier } from "../run/model";

// Numbers from docs/design/motion-and-strata.md sections 1 to 5. Components read them from here.

/** Shaft scale: pixels per metre. */
export const SHAFT_PX_PER_METRE = 3;
export const SHAFT_VIEW_WIDTH = 300;
/** Ground the summary shaft and the share card draw below the total. */
export const SHAFT_EXTRA_METRES = 20;
/** The bottom of the world: the heart rock fills the shaft from the deepest total to here. */
export const SHAFT_FLOOR_METRES = MAX_TOTAL_METRES + 20;
/** One heartbeat of the heart rock. */
export const HEART_ROCK_PULSE_MS = 1200;
export const SHAFT_SCALE_STEP_METRES = 50;

/** Hard cap for any dig or fail beat. */
export const DIG_MAX_MS = 3000;
export const DIG_BLOCK_MS = 380;
export const DIG_SETTLE_MS = 300;
/** How long the finished dig stays up before the next screen, and after a skip. */
export const DIG_HOLD_MS = 900;
export const DIG_SKIP_HOLD_MS = 300;
/** Reduced motion: the shaft cross-fades and the badge fades in. */
export const RM_FADE_MS = 150;
export const RM_SHAFT_FADE_MS = 200;
export const LAYER_SWIPE_MS = 120;
export const BADGE_TILT_DEG = 4;

/** Hit effects (dig juice). Reduced motion turns all of them off. */
export const SWING_MS = 180;
/** The tool holds its contact pose this long before the burst starts (R1). */
export const HIT_STOP_MS = 60;
/** The shaft shakes down and fades within this time, peak `HIT_SHAKE_PX` scaled by build-up (R2). */
export const HIT_SHAKE_MS = 220;
export const HIT_SHAKE_PX = 4;
export const HIT_FLASH_MS = 80;
export const GEM_SPARKS = 20;
/** Dirt fountain: crumbs fly up, arc and fall within this time (R3). */
export const CRUMB_MS = 700;
/** Dust puff: the ring and clouds are gone within this time (R4). */
export const PUFF_MS = 400;
export const ROCK_MS = 600;
export const METRE_POP_MS = 500;
export const LAYER_POP_MS = 300;
/** Height of the equipped tool drawn at the dig face. */
export const TOOL_PX = 56;

export const BLOCKS_BY_TIER: Record<Tier, number> = {
  crumb: 2,
  pebble: 3,
  nugget: 4,
  crystal: 5,
  relic: 6,
  moonstone: 8,
};

/** How long the tier's reveal lasts after the last block. */
export const REVEAL_MS: Record<Tier, number> = {
  crumb: 350,
  pebble: 450,
  nugget: 600,
  crystal: 800,
  relic: 1000,
  moonstone: 1400,
};

export const FAIL_TOTAL_MS = 1200;
export const FAIL_SHAKE_PX = 6;
export const FAIL_SHAKE_PX_PHONE = 4;

/** Summary sequence (about 3,200 ms in all). */
export const SUMMARY = {
  cameraTopMs: 300,
  descendMs: 1800,
  totalMs: 600,
  crownMs: 300,
  buttonsMs: 200,
} as const;
export const SUMMARY_TOTAL_MS = 3200;
export const SUMMARY_CARD_TILT_DEG = 3;
