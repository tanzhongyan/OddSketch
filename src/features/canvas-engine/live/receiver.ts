import {
  canvasOpSchema,
  drawingByteSize,
  pointBytes,
  strokeBaseBytes,
} from "@repo/shared/contract";
import { LIMITS } from "../constants";
import type { Drawing, Stroke } from "../types";

export type RemoteState = { strokes: Stroke[]; open: boolean; nextSeq: number; bytes: number };
export type ApplyStatus = "applied" | "gap" | "stale" | "rejected";

// The strokes passed in are trusted and typed. A caller holding network data runs
// validateDrawing first.
export function createRemoteState(strokes: Drawing = [], nextSeq = 0): RemoteState {
  return {
    strokes: strokes.slice(),
    open: false,
    nextSeq,
    bytes: drawingByteSize(strokes),
  };
}

const lastT = (strokes: readonly Stroke[]): number => {
  const last = strokes[strokes.length - 1];
  return last?.points[last.points.length - 1]?.[2] ?? 0;
};

// Returns the next state, or null when the op would break a drawing limit or the t order.
// Copy-on-write: the input state and its strokes are never mutated.
function step(state: RemoteState, op: ReturnType<typeof canvasOpSchema.parse>): RemoteState | null {
  const seq = state.nextSeq + 1;
  switch (op.op) {
    case "end":
      return { ...state, open: false, nextSeq: seq };
    case "undo": {
      const strokes = state.strokes.slice(0, -1);
      return { strokes, open: false, nextSeq: seq, bytes: drawingByteSize(strokes) };
    }
    case "clear":
      return { strokes: [], open: false, nextSeq: seq, bytes: 2 };
    case "points": {
      const batch = op.points;
      let prev = lastT(state.strokes);
      for (const pt of batch) {
        if (pt[2] < prev) return null;
        prev = pt[2];
      }
      const current = state.open ? state.strokes[state.strokes.length - 1] : undefined;
      if (current) {
        if (current.color !== op.color || current.size !== op.size) return null;
        if (current.points.length + batch.length > LIMITS.maxPointsPerStroke) return null;
        // Each added point brings one comma and its own JSON.
        const added = batch.reduce((sum, pt) => sum + 1 + pointBytes(pt), 0);
        if (state.bytes + added > LIMITS.maxBytes) return null;
        const extended: Stroke = { ...current, points: [...current.points, ...batch] };
        return {
          strokes: [...state.strokes.slice(0, -1), extended],
          open: true,
          nextSeq: seq,
          bytes: state.bytes + added,
        };
      }
      if (state.strokes.length >= LIMITS.maxStrokes) return null;
      const added =
        (state.strokes.length > 0 ? 1 : 0) +
        strokeBaseBytes(op.color, op.size) +
        batch.reduce((sum, pt) => sum + pointBytes(pt), 0) +
        (batch.length - 1);
      if (state.bytes + added > LIMITS.maxBytes) return null;
      const stroke: Stroke = { color: op.color, size: op.size, points: batch };
      return {
        strokes: [...state.strokes, stroke],
        open: true,
        nextSeq: seq,
        bytes: state.bytes + added,
      };
    }
  }
}

// Applies one live op. Schema failures and limit or order violations return the same state
// object with status "rejected" and do not advance nextSeq. An op with a seq below nextSeq is
// "stale" (already applied); one above it is "gap" (an op was missed).
export function applyOp(
  state: RemoteState,
  input: unknown,
): { state: RemoteState; status: ApplyStatus } {
  const parsed = canvasOpSchema.safeParse(input);
  if (!parsed.success) return { state, status: "rejected" };
  const op = parsed.data;
  if (op.seq < state.nextSeq) return { state, status: "stale" };
  if (op.seq > state.nextSeq) return { state, status: "gap" };
  const next = step(state, op);
  if (!next) return { state, status: "rejected" };
  return { state: next, status: "applied" };
}
