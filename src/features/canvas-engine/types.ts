import type { Drawing, PaletteIndex, PenSize, Point, Stroke } from "@repo/shared/contract";

export type { Drawing, PaletteIndex, PenSize, Point, Stroke };
export type Tool = "pen" | "eraser";
export type LimitHit = "points" | "strokes" | "size";

export type CanvasOp =
  | { op: "points"; seq: number; color: PaletteIndex; size: PenSize; points: Point[] }
  | { op: "end"; seq: number }
  | { op: "undo"; seq: number }
  | { op: "clear"; seq: number };
