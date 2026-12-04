/**
 * Hand-built sample drawings for the seeded Doodle Requests: simple crayon shapes that read as
 * the Request theme, so the Board and the vote duel look like real play. Deterministic per index.
 */

import { CANVAS_HEIGHT, CANVAS_WIDTH, type Drawing, drawingSchema } from "@repo/shared/contract";

type Xy = readonly [number, number];
type Pen = { color: number; size: 2 | 5 };

const INK = 1;
const MIST = 3;
const RED = 4;
const PINK = 13;
const BROWN = 14;
const PAPER = 0;

/** Collects strokes and stamps each point with a rising time, like a player drawing it. */
class Sketch {
  private readonly strokes: { color: number; size: 2 | 5; points: [number, number, number][] }[] =
    [];
  private clock = 0;

  stroke(pen: Pen, path: readonly Xy[]): this {
    this.clock += 180;
    const points = path.map(([x, y]) => {
      this.clock += 14;
      const px = Math.min(CANVAS_WIDTH - 1, Math.max(0, Math.round(x)));
      const py = Math.min(CANVAS_HEIGHT - 1, Math.max(0, Math.round(y)));
      return [px, py, this.clock] as [number, number, number];
    });
    this.strokes.push({ color: pen.color, size: pen.size, points });
    return this;
  }

  drawing(): Drawing {
    return drawingSchema.parse(this.strokes);
  }
}

function ellipse(cx: number, cy: number, rx: number, ry: number, from = 0, to = 360): Xy[] {
  const steps = Math.max(8, Math.round((Math.abs(to - from) / 360) * 32));
  const path: Xy[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const a = ((from + ((to - from) * i) / steps) * Math.PI) / 180;
    path.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a)]);
  }
  return path;
}

function line(a: Xy, b: Xy, steps = 6): Xy[] {
  const path: Xy[] = [];
  for (let i = 0; i <= steps; i += 1) {
    path.push([a[0] + ((b[0] - a[0]) * i) / steps, a[1] + ((b[1] - a[1]) * i) / steps]);
  }
  return path;
}

function wave(x: number, y: number, length: number, height: number): Xy[] {
  const path: Xy[] = [];
  for (let i = 0; i <= 12; i += 1) {
    path.push([x + (length * i) / 12, y + Math.sin((i / 12) * Math.PI * 3) * height]);
  }
  return path;
}

const MONSTER_COLORS = [12, 7, 9, 10, 5, 11] as const;

/** A grumpy monster on the left blowing a big pink bubble on the right. */
export function bubbleMonsterDrawing(index: number): Drawing {
  const body = MONSTER_COLORS[index % MONSTER_COLORS.length] ?? 12;
  const cx = 95 + (index % 3) * 8;
  const cy = 150 - (index % 2) * 10;
  const r = 50 + (index % 4) * 4;
  const bubble = 48 + ((index * 7) % 5) * 6;
  const bx = cx + r + bubble - 6;
  const by = cy - 20 - (index % 3) * 6;
  const sketch = new Sketch()
    .stroke({ color: body, size: 5 }, ellipse(cx, cy, r, r + 8))
    .stroke({ color: body, size: 5 }, line([cx - 22, cy + r + 4], [cx - 26, cy + r + 22], 3))
    .stroke({ color: body, size: 5 }, line([cx + 22, cy + r + 4], [cx + 26, cy + r + 22], 3))
    .stroke({ color: INK, size: 2 }, ellipse(cx - 18, cy - 18, 6, 6))
    .stroke({ color: INK, size: 2 }, ellipse(cx + 16, cy - 18, 6, 6))
    .stroke({ color: INK, size: 2 }, line([cx - 30, cy - 36], [cx - 8, cy - 28], 3))
    .stroke({ color: INK, size: 2 }, line([cx + 28, cy - 36], [cx + 6, cy - 28], 3))
    .stroke({ color: PINK, size: 5 }, ellipse(bx, by, bubble, bubble))
    .stroke({ color: PAPER, size: 5 }, ellipse(bx - bubble / 3, by - bubble / 3, 9, 6, 180, 300))
    .stroke({ color: PINK, size: 5 }, line([cx + r - 10, cy + 4], [bx - bubble, by + 8], 3));
  if (index % 2 === 0) {
    sketch.stroke({ color: RED, size: 2 }, line([cx - 10, cy + 20], [cx + 14, cy + 24], 4));
  }
  return sketch.drawing();
}

/** A wide-eyed loaf of bread running on tiny legs, trailing ghostly wisps. */
export function hauntedLoafDrawing(index: number): Drawing {
  const cx = 170 + (index % 3) * 10;
  const cy = 120 + (index % 2) * 8;
  const w = 70 + (index % 4) * 6;
  const h = 34 + (index % 3) * 4;
  const sketch = new Sketch()
    .stroke({ color: BROWN, size: 5 }, [
      ...ellipse(cx, cy, w, h, 180, 360),
      [cx + w, cy + 30],
      [cx - w, cy + 30],
      [cx - w, cy],
    ])
    .stroke({ color: INK, size: 2 }, ellipse(cx - 20, cy, 10, 12))
    .stroke({ color: INK, size: 2 }, ellipse(cx + 20, cy, 10, 12))
    .stroke({ color: INK, size: 5 }, ellipse(cx - 18 + (index % 2) * 4, cy + 2, 2, 2))
    .stroke({ color: INK, size: 5 }, ellipse(cx + 22 + (index % 2) * 4, cy + 2, 2, 2))
    .stroke({ color: INK, size: 2 }, ellipse(cx, cy + 20, 8, 5))
    .stroke({ color: INK, size: 2 }, line([cx - 30, cy + 30], [cx - 44, cy + 62], 4))
    .stroke({ color: INK, size: 2 }, line([cx + 30, cy + 30], [cx + 40, cy + 62], 4));
  for (let i = 0; i < 2 + (index % 2); i += 1) {
    sketch.stroke({ color: MIST, size: 2 }, wave(cx - w - 70, cy - 10 + i * 18, 60, 5));
  }
  return sketch.drawing();
}
