"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { beatAt, type DigBeat, type DigPlan, sameBeat } from "./dig-plan";

/**
 * Plays `plan` on the monotonic clock and returns its current beat. A frame loop reads the clock,
 * but React state changes only when a strike lands, the build-up starts or stops, or the dig ends,
 * so the scene redraws a few times per dig instead of every frame. `skip()` jumps to the end.
 */
export function useDigBeats(plan: DigPlan) {
  const [beat, setBeat] = useState<DigBeat>(() => beatAt(plan, 0));
  const skipped = useRef(false);

  useEffect(() => {
    if (skipped.current) {
      setBeat(beatAt(plan, 1));
      return;
    }
    let shown = beatAt(plan, 0);
    setBeat(shown);
    const startedAt = performance.now();
    let frame = 0;
    const step = (now: number) => {
      // A frame already queued when the player skipped must not pull the dig back.
      if (skipped.current) return;
      const p = Math.min(1, (now - startedAt) / plan.durationMs);
      const next = beatAt(plan, p);
      if (!sameBeat(next, shown)) {
        shown = next;
        setBeat(next);
      }
      if (p < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [plan]);

  const skip = useCallback(() => {
    skipped.current = true;
    setBeat(beatAt(plan, 1));
  }, [plan]);

  return { beat, skip };
}
