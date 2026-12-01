import type { Point, Stroke } from "@repo/shared/contract";
import { describe, expect, it } from "vitest";
import { MODEL_INPUT_SIZE, SCALE_TOLERANCE } from "./constants";
import { vectorInput } from "./vector-input";

const N = MODEL_INPUT_SIZE;

const stroke = (points: readonly (readonly [number, number])[], color = 1, size: 2 | 5 = 2) =>
  ({ color, size, points: points.map(([x, y], i): Point => [x, y, i]) }) satisfies Stroke;

const grid = (strokes: readonly Stroke[]) => vectorInput(strokes) as Float32Array;
const cell = (input: Float32Array, x: number, y: number) => input[y * N + x] as number;
const column = (input: Float32Array, x: number) =>
  Array.from({ length: N }, (_, y) => cell(input, x, y)).reduce((a, b) => a + b, 0);
const maxDiff = (a: Float32Array, b: Float32Array) =>
  a.reduce((worst, value, i) => Math.max(worst, Math.abs(value - (b[i] as number))), 0);

describe("vectorInput", () => {
  it("gives no input without ink", () => {
    expect(vectorInput([])).toBeNull();
    expect(
      vectorInput([
        stroke(
          [
            [10, 10],
            [80, 80],
          ],
          0,
        ),
      ]),
    ).toBeNull();
  });

  it("draws a single dot as a round blob at the centre", () => {
    const input = grid([stroke([[100, 100]])]);
    for (const [x, y] of [
      [13, 13],
      [14, 13],
      [13, 14],
      [14, 14],
    ] as const) {
      expect(cell(input, x, y)).toBeGreaterThan(0.3);
    }
    expect(cell(input, 0, 0)).toBe(0);
    expect(cell(input, 12, 14)).toBe(0);
    expect(cell(input, 15, 14)).toBe(0);
    const total = input.reduce((a, b) => a + b, 0);
    expect(total).toBeGreaterThan(1.4);
    expect(total).toBeLessThanOrEqual(2);
  });

  it.each([
    [20, 2],
    [120, 2],
    [300, 5],
    [20, 5],
    [120, 5],
    [300, 2],
  ] as const)(
    "puts 1 to 2 units of ink in the middle column of a %i px line at pen size %i",
    (length, size) => {
      const input = grid([
        stroke(
          [
            [10, 50],
            [10 + length - 1, 50],
          ],
          3,
          size,
        ),
      ]);
      const sum = column(input, N / 2);
      expect(sum).toBeGreaterThanOrEqual(1);
      expect(sum).toBeLessThanOrEqual(2);
    },
  );

  it("removes the half of a line that an eraser stroke covers", () => {
    const line = stroke([
      [40, 120],
      [280, 120],
    ]);
    const eraser = stroke(
      [
        [160, 120],
        [280, 120],
      ],
      0,
      5,
    );
    const input = grid([line, eraser]);
    for (let x = 16; x < N; x++) expect(column(input, x), `column ${x}`).toBe(0);
    for (let x = 3; x < 13; x++) expect(column(input, x), `column ${x}`).toBeGreaterThan(1);
  });

  it("ignores colour and pen size", () => {
    const shape = [
      [30, 40],
      [90, 60],
      [60, 120],
    ] as const;
    expect(grid([stroke(shape, 4, 5)])).toEqual(grid([stroke(shape, 1, 2)]));
  });

  it("gives the same doodle at 40 px and at 200 px across within the tolerance", () => {
    const cat = [
      [
        [0, 8],
        [0, 0],
        [3, 3],
        [5, 3],
        [8, 0],
        [8, 8],
        [4, 8],
        [0, 8],
      ],
      [
        [2, 5],
        [3, 5],
      ],
      [
        [5, 5],
        [6, 5],
      ],
    ] as const;
    const at = (scale: number, ox: number, oy: number) =>
      grid(cat.map((points) => stroke(points.map(([x, y]) => [ox + x * scale, oy + y * scale]))));
    expect(maxDiff(at(5, 10, 10), at(25, 60, 20))).toBeLessThanOrEqual(SCALE_TOLERANCE);
  });

  it("keeps every value between 0 and 1", () => {
    const input = grid([
      stroke([
        [10, 10],
        [200, 200],
        [10, 200],
        [200, 10],
      ]),
      stroke([
        [100, 100],
        [101, 101],
      ]),
    ]);
    expect(input).toHaveLength(N * N);
    for (const value of input) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(1);
    }
  });
});
