import type { Stroke } from "@repo/shared/contract";
import { MODEL_INPUT_SIZE, QD_LINE_WIDTH, QD_PADDING, QD_SIDE, SUPERSAMPLE } from "./constants";

/** Palette index 0 is the paper colour: a stroke in it is an eraser stroke. */
const PAPER_COLOR = 0;

/** Side of the square the doodle is drawn in, in Quick, Draw! units. */
const SQUARE = QD_SIDE + 2 * QD_PADDING + QD_LINE_WIDTH;
/** Samples per side before the area average. */
const SAMPLES = MODEL_INPUT_SIZE * SUPERSAMPLE;
const UNITS_TO_SAMPLES = SAMPLES / SQUARE;
const RADIUS = (QD_LINE_WIDTH / 2) * UNITS_TO_SAMPLES;

type Mapped = { xs: Float64Array; ys: Float64Array };

const isInk = (stroke: Stroke): boolean => stroke.color !== PAPER_COLOR && stroke.points.length > 0;

/** True when at least one stroke is ink rather than eraser. */
export const hasInk = (strokes: readonly Stroke[]): boolean => strokes.some(isInk);

/** Sets every sample within `RADIUS` of the segment from (ax, ay) to (bx, by). */
function stamp(
  grid: Uint8Array,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  value: 0 | 1,
): void {
  const minX = Math.max(0, Math.floor(Math.min(ax, bx) - RADIUS));
  const maxX = Math.min(SAMPLES - 1, Math.ceil(Math.max(ax, bx) + RADIUS));
  const minY = Math.max(0, Math.floor(Math.min(ay, by) - RADIUS));
  const maxY = Math.min(SAMPLES - 1, Math.ceil(Math.max(ay, by) + RADIUS));
  const dx = bx - ax;
  const dy = by - ay;
  const length2 = dx * dx + dy * dy;
  const r2 = RADIUS * RADIUS;
  for (let sy = minY; sy <= maxY; sy++) {
    const py = sy + 0.5;
    for (let sx = minX; sx <= maxX; sx++) {
      const px = sx + 0.5;
      const along = length2 === 0 ? 0 : ((px - ax) * dx + (py - ay) * dy) / length2;
      const t = Math.min(1, Math.max(0, along));
      const ex = px - (ax + t * dx);
      const ey = py - (ay + t * dy);
      if (ex * ex + ey * ey <= r2) grid[sy * SAMPLES + sx] = value;
    }
  }
}

/** Maps canvas points to sample space: the ink box, scaled to `QD_SIDE` and centred. */
function mapStrokes(strokes: readonly Stroke[], ink: readonly Stroke[]): Mapped[] {
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  for (const stroke of ink) {
    for (const [x, y] of stroke.points) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  const longer = Math.max(maxX - minX, maxY - minY);
  const scale = longer === 0 ? 0 : (QD_SIDE / longer) * UNITS_TO_SAMPLES;
  const centreX = (minX + maxX) / 2;
  const centreY = (minY + maxY) / 2;
  const middle = SAMPLES / 2;
  return strokes.map((stroke) => {
    const xs = new Float64Array(stroke.points.length);
    const ys = new Float64Array(stroke.points.length);
    stroke.points.forEach(([x, y], i) => {
      xs[i] = (x - centreX) * scale + middle;
      ys[i] = (y - centreY) * scale + middle;
    });
    return { xs, ys };
  });
}

/**
 * The 28x28 model input, drawn from the strokes the way Quick, Draw! drew its training
 * bitmaps: the ink box scaled so its longer side spans `QD_SIDE` and centred with a margin,
 * every ink stroke a white `QD_LINE_WIDTH` line with round caps, every eraser stroke the same
 * in black, then an area average. Colour, pen size and times never matter. Null with no ink.
 */
export function vectorInput(strokes: readonly Stroke[]): Float32Array | null {
  const ink = strokes.filter(isInk);
  if (ink.length === 0) return null;

  const grid = new Uint8Array(SAMPLES * SAMPLES);
  const mapped = mapStrokes(strokes, ink);
  strokes.forEach((stroke, index) => {
    const { xs, ys } = mapped[index] as Mapped;
    const value = stroke.color === PAPER_COLOR ? 0 : 1;
    for (let i = 0; i < Math.max(1, xs.length - 1); i++) {
      const next = Math.min(i + 1, xs.length - 1);
      stamp(grid, xs[i] ?? 0, ys[i] ?? 0, xs[next] ?? 0, ys[next] ?? 0, value);
    }
  });

  const counts = new Uint8Array(MODEL_INPUT_SIZE * MODEL_INPUT_SIZE);
  for (let sy = 0; sy < SAMPLES; sy++) {
    const row = Math.floor(sy / SUPERSAMPLE) * MODEL_INPUT_SIZE;
    for (let sx = 0; sx < SAMPLES; sx++) {
      const at = row + Math.floor(sx / SUPERSAMPLE);
      if (grid[sy * SAMPLES + sx] === 1) counts[at] = (counts[at] ?? 0) + 1;
    }
  }
  const block = SUPERSAMPLE * SUPERSAMPLE;
  return Float32Array.from(counts, (count) => count / block);
}
