"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { replayDurationMs, shouldAnimateReplay, strokesAtReplayTime } from "../replay";
import type { Stroke } from "../types";

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

/**
 * Plays `strokes` back over 2 to 3 seconds and returns the frame to draw. With reduced motion,
 * or `playing` false, the final frame shows at once until `replay()` is called. Pass a stable
 * `strokes` reference: a new one restarts playback.
 */
export function useReplay(
  strokes: readonly Stroke[],
  opts: { playing?: boolean; onDone?: () => void } = {},
): { frame: readonly Stroke[]; replay(): void } {
  const { playing = true, onDone } = opts;
  const [frame, setFrame] = useState<readonly Stroke[]>(playing ? [] : strokes);
  const [run, setRun] = useState<{ id: number; requested: boolean }>({ id: 0, requested: false });
  const onDoneRef = useRef(onDone);
  useEffect(() => {
    onDoneRef.current = onDone;
  });

  const replay = useCallback(() => setRun((r) => ({ id: r.id + 1, requested: true })), []);

  // biome-ignore lint/correctness/useExhaustiveDependencies: run.id restarts playback
  useEffect(() => {
    const reduced = window.matchMedia(REDUCED_MOTION).matches;
    const wanted = playing || run.requested;
    if (!wanted || !shouldAnimateReplay(reduced, run.requested)) {
      setFrame(strokes);
      if (wanted) onDoneRef.current?.();
      return;
    }
    const duration = replayDurationMs(strokes);
    if (duration === 0) {
      setFrame([]);
      onDoneRef.current?.();
      return;
    }
    const start = performance.now();
    let handle = 0;
    const tick = (time: number) => {
      const elapsed = time - start;
      if (elapsed >= duration) {
        setFrame(strokes);
        onDoneRef.current?.();
        return;
      }
      setFrame(strokesAtReplayTime(strokes, Math.max(0, elapsed)));
      handle = requestAnimationFrame(tick);
    };
    handle = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(handle);
  }, [strokes, playing, run.id, run.requested]);

  return { frame, replay };
}
