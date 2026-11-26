import { CANVAS_HEIGHT, CANVAS_WIDTH } from "../constants";
import type { Drawing, Point } from "../types";

// Small seeded PRNG (mulberry32). Same seed, same sequence.
const seeded = (seed: number) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const clamp = (v: number, max: number) => Math.min(max, Math.max(0, v));

// A sample drawing for frontend work: 3 to 6 strokes as smooth random walks inside the canvas,
// with t rising 8 to 20 ms per point. Deterministic per seed.
export function makeFakeDrawing(seed: number): Drawing {
  const rnd = seeded(seed);
  const int = (lo: number, hi: number) => lo + Math.floor(rnd() * (hi - lo + 1));
  const strokeCount = int(3, 6);
  const out: Drawing = [];
  let clock = 0;
  for (let s = 0; s < strokeCount; s++) {
    let color = int(1, 15);
    // The first stroke's colour differs from the second's, so the drawing always has two colours.
    if (s === 1 && color === out[0]?.color) color = (color % 15) + 1;
    const size = rnd() < 0.5 ? 2 : 5;
    let x = int(0, CANVAS_WIDTH - 1);
    let y = int(0, CANVAS_HEIGHT - 1);
    const n = int(12, 30);
    const points: Point[] = [];
    for (let i = 0; i < n; i++) {
      x = clamp(x + int(-12, 12), CANVAS_WIDTH - 1);
      y = clamp(y + int(-12, 12), CANVAS_HEIGHT - 1);
      clock += int(8, 20);
      points.push([x, y, clock]);
    }
    out.push({ color, size, points });
  }
  return out;
}
