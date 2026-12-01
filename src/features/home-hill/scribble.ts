/** CSS pixels per crayon pixel. */
export const SCRIBBLE_PIXEL = 3;
export const SCRIBBLE_FADE_START_MS = 12_000;
export const SCRIBBLE_LIFETIME_MS = 14_000;
export const SCRIBBLE_MAX_STROKES = 60;
/** Percent of crayon pixels skipped for grain. */
export const SCRIBBLE_GRAIN_SKIP = 14;
export const SCRIBBLE_COLOURS = 5;

export interface Stroke {
  colour: 0 | 1 | 2 | 3 | 4;
  /** Page coordinates in crayon pixels. */
  points: [number, number][];
  /** When the last point was added, in ms. */
  lastAt: number;
}

/** 1 until the fade starts, then linear to 0; with reduced motion 1 until it vanishes. */
export function strokeAlpha(stroke: Stroke, now: number, reducedMotion: boolean): number {
  const age = now - stroke.lastAt;
  if (age >= SCRIBBLE_LIFETIME_MS) return 0;
  if (reducedMotion || age <= SCRIBBLE_FADE_START_MS) return 1;
  return 1 - (age - SCRIBBLE_FADE_START_MS) / (SCRIBBLE_LIFETIME_MS - SCRIBBLE_FADE_START_MS);
}

/** Whether a crayon pixel at page position (x, y) is left blank for grain. */
export function grainSkips(x: number, y: number): boolean {
  return (((x * 73856093) ^ (y * 19349663)) >>> 0) % 100 < SCRIBBLE_GRAIN_SKIP;
}

/** The crayon pixels of a stroke, one per step along each segment, shifted by the offset. */
export function rasterize(stroke: Stroke, offsetX: number, offsetY: number): [number, number][] {
  const out: [number, number][] = [];
  const { points } = stroke;
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    const q = points[i - 1] ?? p;
    if (!p || !q) continue;
    const steps = Math.max(1, Math.ceil(Math.hypot(p[0] - q[0], p[1] - q[1])));
    for (let k = 0; k < steps; k++) {
      const x = Math.round(q[0] + ((p[0] - q[0]) * k) / steps);
      const y = Math.round(q[1] + ((p[1] - q[1]) * k) / steps);
      if (!grainSkips(x, y)) out.push([x - offsetX, y - offsetY]);
    }
  }
  return out;
}

/** Adds a stroke and drops the oldest past the cap. */
export function addStroke(strokes: readonly Stroke[], stroke: Stroke): Stroke[] {
  return [...strokes, stroke].slice(-SCRIBBLE_MAX_STROKES);
}

const NO_SCRIBBLE =
  "a, button, input, textarea, select, label, [role], [data-no-scribble], h1, h2, p, li";

/** A stroke starts only on bare paper: inside `data-paper` and on no control, sign or text. */
export function canStart(target: Element): boolean {
  return target.closest("[data-paper]") !== null && target.closest(NO_SCRIBBLE) === null;
}
