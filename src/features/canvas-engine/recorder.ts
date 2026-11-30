import { drawingByteSize, pointBytes, strokeBaseBytes } from "@repo/shared/contract";
import { LIMITS } from "./constants";
import type { LimitHit, PaletteIndex, PenSize, Point, Stroke } from "./types";

export type BeginResult = { ok: true } | { ok: false; limit: LimitHit };
export type ExtendResult = { ok: true; added: Point | null } | { ok: false; limit: LimitHit };
export type UndoClearResult = boolean;

// Owns the drawing while someone draws on it. Every add checks the three limits before it
// mutates, so given in-range integer input the stored drawing always passes validateDrawing. Time comes from the injected
// clock, relative to the first stroke of the drawing, and never decreases.
export class DrawingRecorder {
  private list: Stroke[] = [];
  private current: Stroke | null = null;
  private origin: number | null = null;
  private lastT = 0;
  private byteTotal = 2; // "[]"

  constructor(private readonly now: () => number) {}

  get strokes(): readonly Stroke[] {
    return this.list;
  }

  get open(): boolean {
    return this.current !== null;
  }

  get bytes(): number {
    return this.byteTotal;
  }

  private timeAt(origin: number): number {
    const rel = Math.floor(this.now() - origin);
    const t = Math.min(LIMITS.maxT, Math.max(0, rel));
    return Math.max(t, this.lastT);
  }

  begin(color: PaletteIndex, size: PenSize, x: number, y: number): BeginResult {
    this.end();
    if (this.list.length >= LIMITS.maxStrokes) return { ok: false, limit: "strokes" };
    const origin = this.origin ?? this.now();
    const p: Point = [x, y, this.timeAt(origin)];
    const added = (this.list.length > 0 ? 1 : 0) + strokeBaseBytes(color, size) + pointBytes(p);
    if (this.byteTotal + added > LIMITS.maxBytes) return { ok: false, limit: "size" };
    const stroke: Stroke = { color, size, points: [p] };
    this.origin = origin;
    this.list.push(stroke);
    this.current = stroke;
    this.byteTotal += added;
    this.lastT = p[2];
    return { ok: true };
  }

  extend(x: number, y: number): ExtendResult {
    const s = this.current;
    if (!s || this.origin === null) return { ok: true, added: null };
    const last = s.points[s.points.length - 1];
    if (last && last[0] === x && last[1] === y) return { ok: true, added: null };
    if (s.points.length >= LIMITS.maxPointsPerStroke) return { ok: false, limit: "points" };
    const p: Point = [x, y, this.timeAt(this.origin)];
    const added = 1 + pointBytes(p);
    if (this.byteTotal + added > LIMITS.maxBytes) return { ok: false, limit: "size" };
    s.points.push(p);
    this.byteTotal += added;
    this.lastT = p[2];
    return { ok: true, added: p };
  }

  end(): void {
    this.current = null;
  }

  undo(): UndoClearResult {
    if (this.current || this.list.length === 0) return false;
    this.list.pop();
    this.byteTotal = drawingByteSize(this.list);
    const last = this.list[this.list.length - 1];
    this.lastT = last?.points[last.points.length - 1]?.[2] ?? 0;
    if (this.list.length === 0) this.origin = null;
    return true;
  }

  clear(): UndoClearResult {
    if (this.current || this.list.length === 0) return false;
    this.list = [];
    this.byteTotal = 2;
    this.lastT = 0;
    this.origin = null;
    return true;
  }
}
