import { REPLAY } from "./constants";
import type { Stroke } from "./types";

const lastT = (strokes: readonly Stroke[]): number => {
  const last = strokes[strokes.length - 1];
  return last?.points[last.points.length - 1]?.[2] ?? 0;
};

// Playback length: the drawing's own duration clamped to 2 to 3 s. An empty drawing has none.
export function replayDurationMs(strokes: readonly Stroke[]): number {
  if (strokes.length === 0) return 0;
  return Math.min(REPLAY.maxMs, Math.max(REPLAY.minMs, lastT(strokes)));
}

// Points with t <= sourceT. Strokes left with no points are dropped. Input is not mutated.
export function truncateAt(strokes: readonly Stroke[], sourceT: number): Stroke[] {
  const out: Stroke[] = [];
  for (const s of strokes) {
    const points = s.points.filter((p) => p[2] <= sourceT);
    if (points.length > 0) out.push({ color: s.color, size: s.size, points });
  }
  return out;
}

// Maps wall-clock time onto the drawing's own timeline. Past the duration every point shows.
export function strokesAtReplayTime(strokes: readonly Stroke[], elapsedMs: number): Stroke[] {
  const duration = replayDurationMs(strokes);
  if (duration === 0) return [];
  const sourceT = (elapsedMs * lastT(strokes)) / duration;
  return truncateAt(strokes, sourceT);
}

// Reduced motion shows the final frame unless the viewer pressed replay.
export function shouldAnimateReplay(prefersReducedMotion: boolean, requested: boolean): boolean {
  return !prefersReducedMotion || requested;
}
