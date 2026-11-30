export type BalloonStage = "calm" | "wobbling" | "worried" | "panicked";

/** Where the fuse is, from the share used: face and motion change at 40%, 66% and 85%. */
export function balloonStage(share: number): BalloonStage {
  if (share < 0.4) return "calm";
  if (share < 0.66) return "wobbling";
  if (share < 0.85) return "worried";
  return "panicked";
}

/**
 * Display scale: 1.0 to 1.6 with the share used, plus up to 0.16 in the last third.
 * Under reduced motion the share steps every 10% and the extra swell is dropped.
 */
export function balloonScale(share: number, reducedMotion: boolean): number {
  const clamped = Math.min(1, Math.max(0, share));
  if (reducedMotion) return 1 + 0.6 * (Math.floor(clamped * 10) / 10);
  const k = Math.max(0, (clamped - 0.66) / 0.34);
  return 1 + 0.6 * clamped + 0.16 * k;
}

/** Whole seconds left on a fuse of `fuseMs` after `share` of it has burnt. */
export function secondsLeft(fuseMs: number, share: number): number {
  return Math.max(0, Math.ceil((fuseMs * (1 - Math.min(1, Math.max(0, share)))) / 1000));
}
