import { CANVAS_HEIGHT, CANVAS_WIDTH } from "./constants";
import type { Stroke } from "./types";

export type IndexBuffer = Uint8Array;

// The only line drawing in the feature. Integer error term, both endpoints included.
export function bresenham(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  plot: (x: number, y: number) => void,
): void {
  // Plain Bresenham is not symmetric: a line and its reverse can plot different pixels. Always
  // draw from the endpoint with the smaller x (then y), so both directions give the same set.
  if (x0 > x1 || (x0 === x1 && y0 > y1)) {
    [x0, y0, x1, y1] = [x1, y1, x0, y0];
  }
  const dx = Math.abs(x1 - x0);
  const sx = x0 < x1 ? 1 : -1;
  const dy = -Math.abs(y1 - y0);
  const sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  let x = x0;
  let y = y0;
  for (;;) {
    plot(x, y);
    if (x === x1 && y === y1) return;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y += sy;
    }
  }
}

// Square brush centred on (x, y): offset 0 for size 2, offset 2 for size 5. Clipped to the canvas.
function stamp(buf: IndexBuffer, x: number, y: number, size: number, color: number): void {
  const o = Math.floor((size - 1) / 2);
  for (let j = 0; j < size; j++) {
    const py = y - o + j;
    if (py < 0 || py >= CANVAS_HEIGHT) continue;
    for (let i = 0; i < size; i++) {
      const px = x - o + i;
      if (px < 0 || px >= CANVAS_WIDTH) continue;
      buf[py * CANVAS_WIDTH + px] = color;
    }
  }
}

// Paints one stroke into buf. With fromPoint k > 0, paints only the segments that start at
// point k-1 or later, so a live stroke can be extended without repainting its start.
export function rasterizeStroke(buf: IndexBuffer, stroke: Stroke, fromPoint = 0): void {
  const pts = stroke.points;
  const plot = (x: number, y: number) => stamp(buf, x, y, stroke.size, stroke.color);
  if (fromPoint === 0) plot(pts[0][0], pts[0][1]);
  for (let i = Math.max(1, fromPoint); i < pts.length; i++) {
    bresenham(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1], plot);
  }
}

export function rasterizeStrokes(strokes: readonly Stroke[], into?: IndexBuffer): IndexBuffer {
  const buf = into ?? new Uint8Array(CANVAS_WIDTH * CANVAS_HEIGHT);
  buf.fill(0);
  for (const stroke of strokes) rasterizeStroke(buf, stroke);
  return buf;
}
