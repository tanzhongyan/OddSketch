import { seededRandom } from "@repo/shared/contract";
import type { RunSummary } from "../run/model";
import { SUMMARY } from "./motion";

// Numbers for the completion page's ending. They sit beside motion.ts, which dig-juice owns.

/** When the count-up ends: the total slams, shakes and throws confetti from here. */
export const SUMMARY_SLAM_AT_MS = 2700;
const SUMMARY_SLAM_MS = 250;
const SUMMARY_SLAM_SCALE = 1.6;
export const SUMMARY_SHAKE_PX = 8;
const SUMMARY_SHAKE_MS = 300;
/** The whole burst, from the first bit to the last one landing. */
export const CONFETTI_MS = 1600;
const CARD_POP_MS = 300;
const CROWN_DROP_PX = 28;
/** The shaft window: 60% of the screen height, never taller than this. */
export const SUMMARY_VIEW_MAX_PX = 720;

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

/** Scale of the total while it slams in: 1.6 at the hit, easing to 1 by SUMMARY_SLAM_MS. */
export function slamScale(msSinceSlam: number): number {
  const p = clamp01(msSinceSlam / SUMMARY_SLAM_MS);
  return 1 + (SUMMARY_SLAM_SCALE - 1) * (1 - p) ** 2;
}

/** Sideways page offset during the shake: a damped wobble, zero outside the 300 ms. */
export function shakeOffsetPx(msSinceSlam: number): number {
  if (msSinceSlam < 0 || msSinceSlam >= SUMMARY_SHAKE_MS) return 0;
  const p = msSinceSlam / SUMMARY_SHAKE_MS;
  return SUMMARY_SHAKE_PX * Math.sin(p * Math.PI * 6) * (1 - p);
}

/** Round card scale: 0, up to 1.25 at mid-pop, then settling to 1. */
export function cardPopScale(msSinceShown: number): number {
  const p = clamp01(msSinceShown / CARD_POP_MS);
  return p < 0.5 ? 2.5 * p : 1.5 - 0.5 * p;
}

/** Vertical offset of the "Best find" tag: it drops from above and overshoots once. */
export function crownDropPx(msSinceCrown: number): number {
  const p = clamp01(msSinceCrown / SUMMARY.crownMs);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  const eased = 1 + c3 * (p - 1) ** 3 + c1 * (p - 1) ** 2;
  return -CROWN_DROP_PX * (1 - eased);
}

/**
 * Main-wave confetti bits for the summary: 70 to 100 on a normal day. On a big day (a moonstone
 * round, or deeper than 90% of diggers) the main wave doubles, capped at 200. No metres, no confetti.
 */
export function confettiCount(summary: RunSummary): number {
  if (summary.totalMetres === 0) return 0;
  const base = 70 + Math.floor(seededRandom(summary.date)() * 31);
  const big =
    summary.rounds.some((r) => r.tier === "moonstone") || (summary.beatPercent ?? 0) >= 90;
  return big ? Math.min(200, base * 2) : base;
}
