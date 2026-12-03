import { seededRandom } from "@repo/shared/contract";

export interface Bit {
  /** Sideways travel at the burst's peak, in px. */
  dx: number;
  /** Upward travel at the burst's peak, in px (negative is up). */
  dy: number;
  rotateDeg: number;
  /** Index into the six tier colours. */
  colourIndex: number;
  /** Start delay after the slam, in ms. Kept under 120 so every bit lands by CONFETTI_MS. */
  delayMs: number;
}

/** Confetti layout from a seed: the same seed and count always give the same bits. */
export function confettiFor(seed: string, count: number): Bit[] {
  const rand = seededRandom(seed);
  return Array.from({ length: count }, () => ({
    dx: (rand() * 2 - 1) * 170,
    dy: -50 + rand() * 80,
    rotateDeg: rand() * 720 - 360,
    colourIndex: Math.floor(rand() * 6),
    delayMs: rand() * 120,
  }));
}
