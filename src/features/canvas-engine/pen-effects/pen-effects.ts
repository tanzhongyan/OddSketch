import { PALETTE } from "../constants";
import type { Point, Stroke } from "../types";

/**
 * A pen effect is a list of dots drawn over the base drawing. Marks are pure data: the same
 * strokes always give the same marks, so every viewer and replay shows the same effect. The
 * base raster (and so the Ghost's guess and scoring) never reads these marks.
 */
export type Mark = { x: number; y: number; r: number; colour: string; alpha: number };

/** Most marks one stroke adds. Keeps a 3,000-point drawing smooth on phones. */
export const MARKS_PER_STROKE = 40;

// Shortcut: effects are fixed dots with no motion, so reduced motion always gets the still
// frame. Upgrade if an effect has to move; then pass a reduced-motion flag in here.

type Painter = (stroke: Stroke, rand: () => number) => Mark[];

// Palette colours by name, so no raw hex is written here. A name missing from the palette gives
// an empty colour, which the canvas ignores: the effect is skipped, never drawn in a wrong colour.
const swatch = (name: string): string => PALETTE.find((s) => s.name === name)?.hex ?? "";

const strokeColour = (stroke: Stroke): string => PALETTE[stroke.color]?.hex ?? "";

// Rainbow and confetti cycle through the pens (palette 1 to 15); index 0 is the eraser's paper.
const cycle = PALETTE.slice(1);

/** Up to `count` points spread evenly along the stroke, so long strokes stay under the cap. */
function anchors(points: readonly Point[], count: number): Point[] {
  const stride = Math.max(1, Math.ceil(points.length / count));
  const out: Point[] = [];
  for (let i = 0; i < points.length; i += stride) {
    const point = points[i];
    if (point) out.push(point);
  }
  return out;
}

/** A seeded random source (mulberry32), so one stroke always draws the same specks. */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const last = (points: readonly Point[]) => points[points.length - 1];

const EFFECTS: Record<string, Painter> = {
  crumbs: (stroke, rand) =>
    anchors(stroke.points, MARKS_PER_STROKE).map(([x, y]) => ({
      x: x + (rand() - 0.5) * stroke.size * 3,
      y: y + 2 + rand() * 6,
      r: 1.2,
      colour: swatch("Gold"),
      alpha: 1,
    })),

  "rainbow-smear": (stroke) =>
    anchors(stroke.points, MARKS_PER_STROKE).map(([x, y], k) => ({
      x,
      y,
      r: stroke.size,
      colour: cycle[k % cycle.length]?.hex ?? "",
      alpha: 0.7,
    })),

  "wobble-worm": (stroke) =>
    anchors(stroke.points, MARKS_PER_STROKE).map(([x, y], k) => ({
      x,
      y: y + Math.sin(k) * 3,
      r: stroke.size + 2,
      colour: strokeColour(stroke),
      alpha: 0.8,
    })),

  "hourglass-pencil": (stroke, rand) =>
    anchors(stroke.points, MARKS_PER_STROKE).map(([x, y]) => ({
      x,
      y: y + 4 + rand() * 14,
      r: 1,
      colour: swatch("Gold"),
      alpha: 0.9,
    })),

  "confetti-pop": (stroke, rand) => {
    const end = last(stroke.points);
    if (!end) return [];
    return Array.from({ length: 20 }, (_, k) => {
      const angle = rand() * Math.PI * 2;
      const reach = 4 + rand() * 8;
      return {
        x: end[0] + Math.cos(angle) * reach,
        y: end[1] + Math.sin(angle) * reach,
        r: 1.5,
        colour: cycle[k % cycle.length]?.hex ?? "",
        alpha: 1,
      };
    });
  },

  "comet-crayon": (stroke) => {
    const end = last(stroke.points);
    if (!end) return [];
    const tail = stroke.points.slice(-7, -1).reverse();
    return [
      { x: end[0], y: end[1], r: 2, colour: swatch("Gold"), alpha: 1 },
      ...tail.map(([x, y], k) => ({
        x,
        y,
        r: 2 - k * 0.2,
        colour: swatch("Gold"),
        alpha: 0.8 - k * 0.1,
      })),
    ];
  },

  "glow-snail": (stroke) => {
    const end = last(stroke.points);
    if (!end) return [];
    const halos = anchors(stroke.points, MARKS_PER_STROKE - 1).map(([x, y]) => ({
      x,
      y,
      r: stroke.size + 3,
      colour: swatch("Lime"),
      alpha: 0.2,
    }));
    return [
      { x: end[0], y: end[1], r: stroke.size + 1, colour: swatch("Lime"), alpha: 1 },
      ...halos,
    ];
  },

  "moonbeam-chalk": (stroke, rand) =>
    anchors(stroke.points, 20).flatMap(([x, y]) => [
      { x, y, r: stroke.size + 2, colour: swatch("Purple"), alpha: 0.25 },
      {
        x: x + (rand() - 0.5) * 14,
        y: y + (rand() - 0.5) * 14,
        r: 1.5,
        colour: swatch("Mist"),
        alpha: 0.9,
      },
    ]),

  "gold-leaf-crayon": (stroke, rand) =>
    anchors(stroke.points, MARKS_PER_STROKE).map(([x, y]) => ({
      x: x + (rand() - 0.5) * stroke.size * 2,
      y: y + (rand() - 0.5) * stroke.size * 2,
      r: 1,
      colour: swatch("Gold"),
      alpha: 0.9,
    })),

  "bat-trail": (stroke) =>
    anchors(stroke.points, 20).flatMap(([x, y]) => [
      { x: x - 2, y: y - 2, r: 1, colour: swatch("Ink"), alpha: 0.8 },
      { x: x + 2, y: y - 2, r: 1, colour: swatch("Ink"), alpha: 0.8 },
    ]),
};

/** The marks for every stroke of a drawing under one equipped pen. Unknown ids and the starter pen give none. */
export function penMarks(pen: string, strokes: readonly Stroke[]): Mark[] {
  const painter = Object.hasOwn(EFFECTS, pen) ? EFFECTS[pen] : undefined;
  if (!painter) return [];
  return strokes.flatMap((stroke, index) => {
    if (stroke.color === 0 || stroke.points.length === 0) return [];
    const rand = seeded(index * 9973 + 1);
    return painter(stroke, rand).slice(0, MARKS_PER_STROKE);
  });
}
