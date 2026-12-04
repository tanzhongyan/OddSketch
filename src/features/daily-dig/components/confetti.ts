import { seededRandom } from "@repo/shared/contract";

/** main: the burst from the origin. second: a smaller wave after it. cannon-*: big days only. */
export type Wave = "main" | "second" | "cannon-left" | "cannon-right";

export interface Bit {
  /** Sideways travel at the burst's peak, in px, from the origin. */
  dx: number;
  /** Vertical travel at the burst's peak, in px (negative is up). */
  dy: number;
  rotateDeg: number;
  /** Index into the six tier colours. */
  colourIndex: number;
  /** Start delay after the burst starts, in ms. Under 270 so every bit lands by CONFETTI_MS. */
  delayMs: number;
  widthPx: number;
  heightPx: number;
  /** Strips are 3 to 4 px wide; squares are as wide as they are tall. */
  strip: boolean;
  wave: Wave;
}

export interface ConfettiOptions {
  /** Largest peak distance for a main or second bit, in px. */
  spreadPx: number;
  /** A big day adds two cannons from the bottom corners. */
  big: boolean;
}

const MAIN_DELAY_MAX_MS = 120;
const SECOND_DELAY_MIN_MS = 150;
const SECOND_DELAY_MAX_MS = 270;
const SECOND_MIN = 25;
const SECOND_MAX = 35;
const CANNON_MIN = 30;
const CANNON_MAX = 40;

/**
 * Confetti layout from a seed: the same seed, count and options always give the same bits.
 * `count` is the main wave. The second wave and, on a big day, two cannons are added to it.
 */
export function confettiFor(seed: string, count: number, opts: ConfettiOptions): Bit[] {
  const rand = seededRandom(seed);
  const { spreadPx, big } = opts;

  const bit = (wave: Wave, dx: number, dy: number, delayMs: number): Bit => {
    const strip = rand() < 0.4;
    const long = 10 + Math.floor(rand() * 7);
    return {
      dx,
      dy,
      rotateDeg: rand() * 720 - 360,
      colourIndex: Math.floor(rand() * 6),
      delayMs,
      widthPx: strip ? 3 + Math.floor(rand() * 2) : long,
      heightPx: long,
      strip,
      wave,
    };
  };

  const main = Array.from({ length: count }, () => {
    const angle = rand() * 2 * Math.PI;
    const d = rand() * spreadPx;
    return bit("main", Math.cos(angle) * d, Math.sin(angle) * d, rand() * MAIN_DELAY_MAX_MS);
  });

  const secondCount = SECOND_MIN + Math.floor(rand() * (SECOND_MAX - SECOND_MIN + 1));
  const second = Array.from({ length: secondCount }, () => {
    const angle = rand() * 2 * Math.PI;
    const d = spreadPx * (0.4 + rand() * 0.3);
    const delay = SECOND_DELAY_MIN_MS + rand() * (SECOND_DELAY_MAX_MS - SECOND_DELAY_MIN_MS);
    return bit("second", Math.cos(angle) * d, Math.sin(angle) * d, delay);
  });

  if (!big) return [...main, ...second];

  // Each cannon shoots up and inward from its bottom corner.
  const cannon = (wave: "cannon-left" | "cannon-right", sign: 1 | -1) => {
    const n = CANNON_MIN + Math.floor(rand() * (CANNON_MAX - CANNON_MIN + 1));
    return Array.from({ length: n }, () =>
      bit(
        wave,
        sign * spreadPx * (1 + rand()),
        -spreadPx * (1.5 + rand() * 1.5),
        rand() * MAIN_DELAY_MAX_MS,
      ),
    );
  };

  return [...main, ...second, ...cannon("cannon-left", 1), ...cannon("cannon-right", -1)];
}
