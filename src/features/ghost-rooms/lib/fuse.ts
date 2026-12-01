import type { RoomSettings } from "@repo/shared/contract";

/** The fuse never shrinks below this many milliseconds. */
const FUSE_FLOOR_MS = 6000;

/** Fuse length for a lap: the start fuse minus `fuseShrinkS` per lap, floored at 6 s. */
export function fuseMs(
  settings: Pick<RoomSettings, "startFuseS" | "fuseShrinkS">,
  lap: number,
): number {
  const ms = (settings.startFuseS - settings.fuseShrinkS * lap) * 1000;
  return Math.max(FUSE_FLOOR_MS, ms);
}

export interface FuseTimer {
  start(durationMs: number, elapsedMs?: number): void;
  remainingMs(): number;
  stop(): void;
}

/**
 * A countdown on the injected clock (`performance.now` in the browser). `elapsedMs` starts it
 * part-way, for a sync reply. `remainingMs` is 0 when stopped or past zero, never negative.
 */
export function createFuseTimer(now: () => number): FuseTimer {
  let deadline: number | null = null;
  return {
    start(durationMs, elapsedMs = 0) {
      deadline = now() + durationMs - elapsedMs;
    },
    remainingMs() {
      if (deadline === null) return 0;
      return Math.max(0, deadline - now());
    },
    stop() {
      deadline = null;
    },
  };
}
