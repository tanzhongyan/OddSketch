export type PaletteIndex = number;
export type PenSize = 2 | 5;
export type Point = readonly [x: number, y: number, t: number];
export type Stroke = { color: PaletteIndex; size: PenSize; points: Point[] };
export type Drawing = Stroke[];
export type Tool = "pen" | "eraser";
export type LimitHit = "points" | "strokes" | "size";

export type CanvasOp =
  | { op: "points"; seq: number; color: PaletteIndex; size: PenSize; points: Point[] }
  | { op: "end"; seq: number }
  | { op: "undo"; seq: number }
  | { op: "clear"; seq: number };
