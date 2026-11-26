import { describe, expect, it } from "vitest";
import { LIMITS } from "../constants";
import type { Drawing, Point } from "../types";
import {
  canvasOpSchema,
  drawingByteSize,
  drawingSchema,
  pointBytes,
  strokeBaseBytes,
  validateDrawing,
} from "./drawing";

const oracleBytes = (d: unknown) => new TextEncoder().encode(JSON.stringify(d)).length;

const strokeWith = (points: unknown[], color = 1, size = 2) => ({ color, size, points });

describe("drawing schema", () => {
  it("accepts a minimal drawing and an empty one", () => {
    expect(validateDrawing([]).success).toBe(true);
    expect(validateDrawing([{ color: 1, size: 2, points: [[0, 0, 0]] }]).success).toBe(true);
  });

  it.each([
    ["x 320", [[320, 0, 0]]],
    ["y 240", [[0, 240, 0]]],
    ["x -1", [[-1, 0, 0]]],
    ["t 600001", [[0, 0, 600001]]],
    ["float", [[1.5, 0, 0]]],
    ["empty points", []],
  ])("rejects %s", (_name, points) => {
    expect(validateDrawing([strokeWith(points)]).success).toBe(false);
  });

  it("rejects colour 16, size 3 and an unknown stroke key", () => {
    expect(validateDrawing([strokeWith([[0, 0, 0]], 16)]).success).toBe(false);
    expect(validateDrawing([strokeWith([[0, 0, 0]], 1, 3)]).success).toBe(false);
    expect(validateDrawing([{ ...strokeWith([[0, 0, 0]]), extra: true }]).success).toBe(false);
  });

  it("rejects t that decreases inside a stroke and across strokes", () => {
    expect(
      validateDrawing([
        strokeWith([
          [0, 0, 10],
          [1, 1, 9],
        ]),
      ]).success,
    ).toBe(false);
    expect(validateDrawing([strokeWith([[0, 0, 10]]), strokeWith([[1, 1, 9]])]).success).toBe(
      false,
    );
  });

  it("accepts equal t values (duplicate timestamps)", () => {
    expect(
      validateDrawing([
        strokeWith([
          [0, 0, 5],
          [1, 1, 5],
        ]),
      ]).success,
    ).toBe(true);
  });

  it("rejects a stroke with 2001 points and accepts 2000", () => {
    const pts = (n: number) => Array.from({ length: n }, (_, i) => [i % 320, 0, i] as Point);
    expect(validateDrawing([strokeWith(pts(2000))]).success).toBe(true);
    expect(validateDrawing([strokeWith(pts(2001))]).success).toBe(false);
  });

  it("rejects 201 strokes and accepts 200", () => {
    const one = () => strokeWith([[0, 0, 0]]);
    expect(validateDrawing(Array.from({ length: 200 }, one)).success).toBe(true);
    expect(validateDrawing(Array.from({ length: 201 }, one)).success).toBe(false);
  });

  it("rejects the first drawing whose UTF-8 JSON passes 131072 bytes and accepts the one before", () => {
    const withLastStrokePoints = (m: number): Drawing => [
      ...Array.from({ length: 3 }, () =>
        strokeWith(
          Array.from({ length: 2000 }, () => [319, 239, LIMITS.maxT] as Point),
          15,
          5,
        ),
      ),
      strokeWith(
        Array.from({ length: m }, () => [319, 239, LIMITS.maxT] as Point),
        15,
        5,
      ),
    ];
    let m = 1;
    while (oracleBytes(withLastStrokePoints(m)) <= LIMITS.maxBytes) m++;
    expect(validateDrawing(withLastStrokePoints(m - 1)).success).toBe(true);
    const over = validateDrawing(withLastStrokePoints(m));
    expect(over.success).toBe(false);
    expect(over.error?.issues).toHaveLength(1);
  });

  it("keeps pointBytes and strokeBaseBytes consistent with drawingByteSize", () => {
    const d: Drawing = [
      {
        color: 1,
        size: 2,
        points: [
          [0, 0, 0],
          [319, 239, 600000],
        ],
      },
      { color: 15, size: 5, points: [[12, 34, 600000]] },
    ];
    const expected =
      2 +
      (d.length - 1) +
      d.reduce(
        (sum, s) =>
          sum +
          strokeBaseBytes(s.color, s.size) +
          s.points.reduce((p, pt) => p + pointBytes(pt), 0) +
          (s.points.length - 1),
        0,
      );
    expect(drawingByteSize(d)).toBe(expected);
    expect(expected).toBe(oracleBytes(d));
  });

  it("drawingSchema is exported as a zod schema that validateDrawing wraps", () => {
    expect(validateDrawing([]).success).toBe(drawingSchema.safeParse([]).success);
  });
});

describe("canvas op schema", () => {
  it("accepts the four ops", () => {
    expect(
      canvasOpSchema.safeParse({ op: "points", seq: 0, color: 1, size: 2, points: [[0, 0, 0]] })
        .success,
    ).toBe(true);
    expect(canvasOpSchema.safeParse({ op: "end", seq: 1 }).success).toBe(true);
    expect(canvasOpSchema.safeParse({ op: "undo", seq: 2 }).success).toBe(true);
    expect(canvasOpSchema.safeParse({ op: "clear", seq: 3 }).success).toBe(true);
  });

  it("rejects 101 points, negative seq, extra keys and empty points", () => {
    const pts = Array.from({ length: 101 }, () => [0, 0, 0]);
    expect(
      canvasOpSchema.safeParse({ op: "points", seq: 0, color: 1, size: 2, points: pts }).success,
    ).toBe(false);
    expect(canvasOpSchema.safeParse({ op: "end", seq: -1 }).success).toBe(false);
    expect(canvasOpSchema.safeParse({ op: "end", seq: 0, extra: 1 }).success).toBe(false);
    expect(
      canvasOpSchema.safeParse({ op: "points", seq: 0, color: 1, size: 2, points: [] }).success,
    ).toBe(false);
  });
});
