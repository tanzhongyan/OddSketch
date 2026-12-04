import { MAX_TOTAL_METRES } from "../layers";
import type { Tier } from "../run/model";

// Numbers from DESIGN.md "Motion and strata" sections 1 to 5. Components read them from here.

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

/** Hard cap for any dig or fail beat: the strikes, the build-up and the reveal. */
export const DIG_MAX_MS = 4700;
/** The wind-up before the first strike lands: the slowest beat of the tempo ramp. */
export const DIG_BLOCK_MS = 380;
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
/** Smallest size of the equipped tool drawn at the dig face. */
export const TOOL_PX = 56;
/** The tool's size as a share of the shaft view's width: as wide as the hole. */
export const TOOL_SHAFT_SHARE = 0.4;
/** The camera glides to each new dig face in this time (transform only). */
export const CAMERA_STEP_MS = 180;
/** The shaft trembles this far sideways during a build-up beat. */
export const RUMBLE_PX = 1.5;
export const RUMBLE_STEP_MS = 90;

export const BLOCKS_BY_TIER: Record<Tier, number> = {
  crumb: 2,
  pebble: 3,
  nugget: 4,
  crystal: 5,
  relic: 6,
  moonstone: 8,
};

/** The payoff of one tier. Every field grows with rarity. */
export interface TierPayoff {
  /** Gap between the last strikes: the fastest beat of the tempo ramp. */
  fastMs: number;
  /** A held beat before the final strike, tool raised and the shaft rumbling. 0 for tiers 1 to 3. */
  buildUpMs: number;
  /** Shake of the final strike; the first strike shakes `STRIKE_SHAKE_MIN_PX`. */
  shakePx: number;
  /** Extra dirt on the final strike, multiplied into its build-up power. */
  burst: number;
  /** Line shown during the build-up. */
  buildUpLine: string | null;
  /** Big line when the final strike lands. */
  cheer: string | null;
  /** Confetti bits over the shaft on the reveal; 0 for none. */
  confetti: number;
  /** The rarest tier's own moment: a slow-motion final swing, the gem flash and a louder reveal. */
  finale: boolean;
}

export const STRIKE_SHAKE_MIN_PX = 2;
/** The slow-motion final swing of the finale plays this many times slower. */
export const FINALE_SLOW_FACTOR = 3;
/** The gem flash that fills the shaft on the finale. */
export const FINALE_FLASH_MS = 700;

export const TIER_PAYOFF: Record<Tier, TierPayoff> = {
  crumb: {
    fastMs: 300,
    buildUpMs: 0,
    shakePx: 2,
    burst: 1,
    buildUpLine: null,
    cheer: null,
    confetti: 0,
    finale: false,
  },
  pebble: {
    fastMs: 285,
    buildUpMs: 0,
    shakePx: 2.5,
    burst: 1.05,
    buildUpLine: null,
    cheer: null,
    confetti: 0,
    finale: false,
  },
  nugget: {
    fastMs: 270,
    buildUpMs: 0,
    shakePx: 3,
    burst: 1.15,
    buildUpLine: null,
    cheer: "Nice find!",
    confetti: 0,
    finale: false,
  },
  crystal: {
    fastMs: 250,
    buildUpMs: 320,
    shakePx: 4,
    burst: 1.3,
    buildUpLine: "Something glints below...",
    cheer: "Rare find!",
    confetti: 0,
    finale: false,
  },
  relic: {
    fastMs: 250,
    buildUpMs: 480,
    shakePx: 5,
    burst: 1.45,
    buildUpLine: "Something big is down there...",
    cheer: "Very rare!",
    confetti: 60,
    finale: false,
  },
  moonstone: {
    fastMs: 250,
    buildUpMs: 720,
    shakePx: 6,
    burst: 1.6,
    buildUpLine: "The ground is humming...",
    cheer: "MOONSTONE!",
    confetti: 140,
    finale: true,
  },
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
