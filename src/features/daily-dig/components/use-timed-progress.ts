"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Progress from 0 to 1 over `durationMs` on the monotonic clock, driven by animation frames.
 * `instant` (reduced motion, or a skip) jumps to the end. `skip()` jumps there on demand.
 */
export function useTimedProgress(durationMs: number, instant = false) {
  const [progress, setProgress] = useState(instant ? 1 : 0);
  const skipped = useRef(false);

  useEffect(() => {
    if (instant || skipped.current) {
      setProgress(1);
      return;
    }
    setProgress(0);
    const startedAt = performance.now();
    let frame = 0;
    const step = (now: number) => {
      const p = Math.min(1, (now - startedAt) / durationMs);
      setProgress(p);
      if (p < 1 && !skipped.current) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [durationMs, instant]);

  const skip = useCallback(() => {
    skipped.current = true;
    setProgress(1);
  }, []);

  return { progress, done: progress >= 1, skip };
}
