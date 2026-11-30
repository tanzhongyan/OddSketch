/**
 * Decides when an inference run may start (R2.2 to R2.4): never while one is pending, only when
 * the drawing changed since the last run, and never sooner than `intervalMs` after the last
 * start. The spacing survives clears, so the run count stays bounded for any input.
 */
export interface InferenceThrottle {
  /** True, and records the start, when a run may begin now. */
  tryStart(version: number, now: number): boolean;
  /** Marks the pending run as settled. */
  finish(): void;
}

export function createInferenceThrottle(intervalMs: number): InferenceThrottle {
  let pending = false;
  let lastVersion: number | null = null;
  let lastStart: number | null = null;
  return {
    tryStart(version, now) {
      if (pending || version === lastVersion) return false;
      if (lastStart !== null && now - lastStart < intervalMs) return false;
      pending = true;
      lastVersion = version;
      lastStart = now;
      return true;
    },
    finish() {
      pending = false;
    },
  };
}
