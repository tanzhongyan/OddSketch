import { LIMITS } from "../constants";
import type { CanvasOp, PaletteIndex, PenSize, Point } from "../types";

export type OpBatcher = {
  point(color: PaletteIndex, size: PenSize, p: Point): void;
  end(): void;
  undo(): void;
  clear(): void;
  dispose(): void;
};

// Queues points and sends them in one interval tick. Every message gets the next seq, so the
// receiver can detect gaps and duplicates. Points of one colour and size share a message.
export function createOpBatcher(opts: {
  send: (op: CanvasOp) => void;
  intervalMs?: number;
  setIntervalFn?: typeof setInterval;
  clearIntervalFn?: typeof clearInterval;
}): OpBatcher {
  const {
    send,
    intervalMs = 50,
    setIntervalFn = setInterval,
    clearIntervalFn = clearInterval,
  } = opts;
  let seq = 0;
  let disposed = false;
  let timer: ReturnType<typeof setInterval> | null = null;
  const pending: Point[] = [];
  let color: PaletteIndex = 0;
  let size: PenSize = 2;

  const flush = () => {
    while (pending.length > 0) {
      const points = pending.splice(0, LIMITS.maxBatchPoints);
      send({ op: "points", seq: seq++, color, size, points });
    }
  };

  return {
    point(c, s, p) {
      if (disposed) return;
      // A colour or size change starts a new message, so each message is one stroke's style.
      if (pending.length > 0 && (c !== color || s !== size)) flush();
      color = c;
      size = s;
      pending.push(p);
      timer ??= setIntervalFn(() => {
        if (!disposed) flush();
      }, intervalMs);
    },
    end() {
      if (disposed) return;
      flush();
      send({ op: "end", seq: seq++ });
    },
    undo() {
      if (disposed) return;
      flush();
      send({ op: "undo", seq: seq++ });
    },
    clear() {
      if (disposed) return;
      flush();
      send({ op: "clear", seq: seq++ });
    },
    dispose() {
      if (disposed) return;
      flush();
      disposed = true;
      if (timer !== null) clearIntervalFn(timer);
      timer = null;
    },
  };
}
