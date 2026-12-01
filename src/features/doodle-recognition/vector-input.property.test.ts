import { CANVAS_HEIGHT, CANVAS_WIDTH, type Point, type Stroke } from "@repo/shared/contract";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { MODEL_INPUT_SIZE, SCALE_TOLERANCE } from "./constants";
import { vectorInput } from "./vector-input";

const N = MODEL_INPUT_SIZE;

/** Ink strokes inside a box of `side` px with its corner at the origin; at least one has ink. */
const doodleArb = (side: number) =>
  fc
    .array(
      fc.record({
        color: fc.integer({ min: 0, max: 15 }),
        size: fc.constantFrom(2 as const, 5 as const),
        points: fc.array(
          fc.tuple(fc.integer({ min: 0, max: side }), fc.integer({ min: 0, max: side })),
          { minLength: 1, maxLength: 12 },
        ),
      }),
      { minLength: 1, maxLength: 5 },
    )
    .filter((strokes) => strokes.some((s) => s.color !== 0));

const toStrokes = (
  doodle: readonly { color: number; size: 2 | 5; points: readonly (readonly [number, number])[] }[],
  map: (x: number, y: number) => readonly [number, number],
): Stroke[] =>
  doodle.map((s) => ({
    color: s.color,
    size: s.size,
    points: s.points.map(([x, y], i): Point => [...map(x, y), i]),
  }));

const grid = (strokes: readonly Stroke[]) => vectorInput(strokes) as Float32Array;

describe("vectorInput properties", { timeout: 30_000 }, () => {
  it("P1: a whole-unit translation leaves the input identical", () => {
    fc.assert(
      fc.property(
        doodleArb(100),
        fc.integer({ min: 0, max: CANVAS_WIDTH - 101 }),
        fc.integer({ min: 0, max: CANVAS_HEIGHT - 101 }),
        (doodle, dx, dy) => {
          const base = grid(toStrokes(doodle, (x, y) => [x, y]));
          const moved = grid(toStrokes(doodle, (x, y) => [x + dx, y + dy]));
          expect(moved).toEqual(base);
        },
      ),
    );
  });

  it("P2: scaling by 0.5 to 2 about the box centre stays within the tolerance", () => {
    // Points sit on a lattice of 4 about the centre, so every factor k/4 lands on whole units.
    const lattice = fc.array(
      fc.record({
        color: fc.integer({ min: 1, max: 15 }),
        size: fc.constantFrom(2 as const, 5 as const),
        points: fc.array(
          fc.tuple(fc.integer({ min: -7, max: 7 }), fc.integer({ min: -7, max: 7 })),
          { minLength: 1, maxLength: 10 },
        ),
      }),
      { minLength: 1, maxLength: 4 },
    );
    fc.assert(
      fc.property(lattice, fc.integer({ min: 2, max: 8 }), (doodle, quarters) => {
        const at = (factor: number) =>
          grid(toStrokes(doodle, (x, y) => [160 + x * 4 * factor, 120 + y * 4 * factor]));
        const base = at(1);
        const scaled = at(quarters / 4);
        for (let i = 0; i < base.length; i++) {
          expect(Math.abs((base[i] as number) - (scaled[i] as number))).toBeLessThanOrEqual(
            SCALE_TOLERANCE,
          );
        }
      }),
    );
  });

  it("P3: colour and pen size of ink strokes never change the input", () => {
    fc.assert(
      fc.property(
        doodleArb(200),
        fc.integer({ min: 1, max: 15 }),
        fc.constantFrom(2 as const, 5 as const),
        (doodle, color, size) => {
          const strokes = toStrokes(doodle, (x, y) => [x, y]);
          const restyled = strokes.map((s) => (s.color === 0 ? s : { ...s, color, size }));
          expect(grid(restyled)).toEqual(grid(strokes));
        },
      ),
    );
  });

  it("P4: values lie in 0 to 1 and the ink box is centred within half a cell", () => {
    const inkOnly = doodleArb(200).map((doodle) =>
      doodle.map((s) => (s.color === 0 ? { ...s, color: 1 } : s)),
    );
    fc.assert(
      fc.property(inkOnly, (doodle) => {
        const input = grid(toStrokes(doodle, (x, y) => [x, y]));
        let minX = N;
        let maxX = -1;
        let minY = N;
        let maxY = -1;
        input.forEach((value, i) => {
          expect(value).toBeGreaterThanOrEqual(0);
          expect(value).toBeLessThanOrEqual(1);
          if (value === 0) return;
          const x = i % N;
          const y = Math.floor(i / N);
          minX = Math.min(minX, x);
          maxX = Math.max(maxX, x);
          minY = Math.min(minY, y);
          maxY = Math.max(maxY, y);
        });
        expect(Math.abs((minX + maxX + 1) / 2 - N / 2)).toBeLessThanOrEqual(0.5);
        expect(Math.abs((minY + maxY + 1) / 2 - N / 2)).toBeLessThanOrEqual(0.5);
      }),
    );
  });
});
