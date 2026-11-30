"use client";

import { useCallback, useRef, useState } from "react";
import { type ApplyStatus, applyOp, createRemoteState, type RemoteState } from "../live/receiver";
import type { Drawing, Stroke } from "../types";

/**
 * Builds a drawing from live ops. `apply` takes each network message as it arrives and
 * re-renders only when it was applied. `resetTo` replaces the drawing from a sync reply:
 * callers must run `validateDrawing` on network strokes first and pass an integer
 * `nextSeq >= 0`.
 */
export function useRemoteCanvas(): {
  strokes: readonly Stroke[];
  apply(op: unknown): ApplyStatus;
  resetTo(strokes: Drawing, nextSeq: number): void;
} {
  const stateRef = useRef<RemoteState | null>(null);
  stateRef.current ??= createRemoteState();
  const [, setVersion] = useState(0);

  const apply = useCallback((op: unknown): ApplyStatus => {
    const current = stateRef.current ?? createRemoteState();
    const result = applyOp(current, op);
    stateRef.current = result.state;
    if (result.status === "applied") setVersion((v) => v + 1);
    return result.status;
  }, []);

  const resetTo = useCallback((strokes: Drawing, nextSeq: number) => {
    stateRef.current = createRemoteState(strokes, nextSeq);
    setVersion((v) => v + 1);
  }, []);

  return { strokes: stateRef.current.strokes, apply, resetTo };
}
