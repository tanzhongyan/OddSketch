import { CANVAS_HEIGHT, CANVAS_WIDTH, PALETTE } from "./constants";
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
  const first = pts[0];
  if (!first) return;
  const plot = (x: number, y: number) => stamp(buf, x, y, stroke.size, stroke.color);
  if (fromPoint === 0) plot(first[0], first[1]);
  for (let i = Math.max(1, fromPoint); i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    if (a && b) bresenham(a[0], a[1], b[0], b[1], plot);
  }
}

export function rasterizeStrokes(strokes: readonly Stroke[], into?: IndexBuffer): IndexBuffer {
  const buf = into ?? new Uint8Array(CANVAS_WIDTH * CANVAS_HEIGHT);
  buf.fill(0);
  for (const stroke of strokes) rasterizeStroke(buf, stroke);
  return buf;
}

// Ink mask for the recognition input: 1 where any pen or eraser pixel is set, colour ignored.
function strokesToPixels(strokes: readonly Stroke[]) {
  const buf = rasterizeStrokes(strokes);
  return { width: CANVAS_WIDTH, height: CANVAS_HEIGHT, ink: buf.map((v) => (v !== 0 ? 1 : 0)) };
}

// Black-on-white is not used: default is white ink on black, as the CNN input expects.
// invert swaps the two.
export function strokesToRgba(
  strokes: readonly Stroke[],
  opts: { invert?: boolean } = {},
): Uint8ClampedArray<ArrayBuffer> {
  const { ink } = strokesToPixels(strokes);
  const out = new Uint8ClampedArray(ink.length * 4);
  for (let i = 0; i < ink.length; i++) {
    const v = (ink[i] === 1) !== Boolean(opts.invert) ? 255 : 0;
    out[i * 4] = v;
    out[i * 4 + 1] = v;
    out[i * 4 + 2] = v;
    out[i * 4 + 3] = 255;
  }
  return out;
}

export function strokesToImageData(
  strokes: readonly Stroke[],
  opts?: { invert?: boolean },
): ImageData {
  return new ImageData(strokesToRgba(strokes, opts), CANVAS_WIDTH, CANVAS_HEIGHT);
}

// Full-colour render of a palette-index buffer. out must hold 320 * 240 * 4 bytes.
export function indexBufferToRgba(buf: IndexBuffer, out: Uint8ClampedArray): void {
  for (let i = 0; i < buf.length; i++) {
    // Indexes are 0..15 by construction; an out-of-range value paints black rather than throwing.
    const [r, g, b] = PALETTE[buf[i] ?? 0]?.rgb ?? [0, 0, 0];
    out[i * 4] = r;
    out[i * 4 + 1] = g;
    out[i * 4 + 2] = b;
    out[i * 4 + 3] = 255;
  }
}
