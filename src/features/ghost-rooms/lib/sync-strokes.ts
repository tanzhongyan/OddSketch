import type { Drawing } from "~/features/canvas-engine";
import { validateDrawing } from "~/features/canvas-engine";

export interface SyncStrokes {
  strokes: Drawing;
  nextSeq: number;
}

/**
 * Validates strokes from a sync_reply payload before they reach the receiver.
 * Returns null unless validateDrawing(strokes).success and nextSeq is an integer >= 0.
 * A host reply carries no strokes: undefined gives { strokes: [], nextSeq: 0 }.
 * Never throws.
 */
export function parseSyncStrokes(raw: unknown): SyncStrokes | null {
  if (raw === undefined) {
    return { strokes: [], nextSeq: 0 };
  }
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) {
    return null;
  }
  if (!("strokes" in raw) || !("nextSeq" in raw)) {
    return null;
  }
  const candidate = raw as { strokes: unknown; nextSeq: unknown };
  if (
    typeof candidate.nextSeq !== "number" ||
    !Number.isInteger(candidate.nextSeq) ||
    candidate.nextSeq < 0
  ) {
    return null;
  }
  const result = validateDrawing(candidate.strokes);
  if (!result.success) {
    return null;
  }
  return {
    strokes: result.data,
    nextSeq: candidate.nextSeq,
  };
}
