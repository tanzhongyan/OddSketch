export type BalloonStage = "calm" | "wobbling" | "worried" | "panicked";

/** Shares of the fuse used where the stage changes; the build-up swell starts at the second. */
const STAGE_AT = [0.4, 0.66, 0.85] as const;
const SWELL_FROM = STAGE_AT[1];

/** Where the fuse is, from the share used: face and motion change at 40%, 66% and 85%. */
export function balloonStage(share: number): BalloonStage {
  if (share < STAGE_AT[0]) return "calm";
  if (share < STAGE_AT[1]) return "wobbling";
  if (share < STAGE_AT[2]) return "worried";
  return "panicked";
}

/**
 * Display scale: 1.0 to 1.6 with the share used, plus up to 0.16 in the last third.
 * Under reduced motion the share steps every 10% and the extra swell is dropped.
 */
export function balloonScale(share: number, reducedMotion: boolean): number {
  const clamped = Math.min(1, Math.max(0, share));
  if (reducedMotion) return 1 + 0.6 * (Math.floor(clamped * 10) / 10);
  const k = Math.max(0, (clamped - SWELL_FROM) / (1 - SWELL_FROM));
  return 1 + 0.6 * clamped + 0.16 * k;
}

export interface InflateTrack {
  keyframes: { scale: number; offset: number }[];
  easing: string;
}

/**
 * The whole fuse's inflation as animation keyframes over the fuse length, matching
 * `balloonScale`: linear with a steeper swell from 66%, or ten instant steps under reduced motion.
 */
export function inflateTrack(reducedMotion: boolean): InflateTrack {
  if (reducedMotion) {
    return {
      keyframes: [
        { scale: 1, offset: 0 },
        { scale: balloonScale(1, true), offset: 1 },
      ],
      easing: "steps(10, jump-end)",
    };
  }
  return {
    keyframes: [0, SWELL_FROM, 1].map((offset) => ({
      scale: balloonScale(offset, false),
      offset,
    })),
    easing: "linear",
  };
}

/**
 * Milliseconds from `elapsedMs` into a fuse of `fuseMs` until what the fuse shows next changes:
 * the next stage, the fuse running out, or with `wholeSeconds` the next seconds number.
 * Null once the fuse has run out.
 */
export function nextFuseChangeMs(
  fuseMs: number,
  elapsedMs: number,
  wholeSeconds: boolean,
): number | null {
  if (elapsedMs >= fuseMs) return null;
  const marks = [...STAGE_AT, 1].map((share) => share * fuseMs).filter((at) => at > elapsedMs);
  let wait = Math.min(...marks) - elapsedMs;
  if (wholeSeconds) {
    const left = fuseMs - elapsedMs;
    wait = Math.min(wait, left - 1000 * (Math.ceil(left / 1000) - 1));
  }
  return wait;
}

/** Whole seconds left on a fuse of `fuseMs` after `share` of it has burnt. */
export function secondsLeft(fuseMs: number, share: number): number {
  return Math.max(0, Math.ceil((fuseMs * (1 - Math.min(1, Math.max(0, share)))) / 1000));
}

type Point = readonly [number, number];

/** The fuse cord in the pumpkin's 100x100 viewBox: from the stem tip, up and over to the right. */
const FUSE_FROM: Point = [55, 11];
const FUSE_BEND: Point = [86, -22];
const FUSE_TO: Point = [104, 4];

const round = (n: number) => Math.round(n * 100) / 100;
const mix = (a: Point, b: Point, t: number): Point => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
];
const pathOf = (from: Point, bend: Point, to: Point) =>
  `M${round(from[0])} ${round(from[1])}Q${round(bend[0])} ${round(bend[1])} ${round(to[0])} ${round(to[1])}`;

/** The whole cord, drawn faintly so the burnt part still shows. */
export const FUSE_FULL_PATH = pathOf(FUSE_FROM, FUSE_BEND, FUSE_TO);

/**
 * The cord still unburnt after `share` of the fuse, and where its spark sits. It burns from the
 * far end toward the stem, so the cord left is the curve from the stem cut at `1 - share`.
 */
export function fuseCord(share: number): { d: string; spark: Point } {
  const t = 1 - Math.min(1, Math.max(0, share));
  const bend = mix(FUSE_FROM, FUSE_BEND, t);
  const spark = mix(bend, mix(FUSE_BEND, FUSE_TO, t), t);
  return { d: pathOf(FUSE_FROM, bend, spark), spark: [round(spark[0]), round(spark[1])] };
}
