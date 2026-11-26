import { describe, expect, it } from "vitest";
import { CANVAS_HEIGHT, CANVAS_WIDTH } from "./constants";
import { bresenham, rasterizeStroke, rasterizeStrokes } from "./raster";
import type { Stroke } from "./types";

const at = (buf: Uint8Array, x: number, y: number) => buf[y * CANVAS_WIDTH + x];
const lines = (x0: number, y0: number, x1: number, y1: number) => {
  const out: [number, number][] = [];
  bresenham(x0, y0, x1, y1, (x, y) => out.push([x, y]));
  return out;
};
const dot = (x: number, y: number, size: 2 | 5 = 2, color = 1): Stroke => ({
  color,
  size,
  points: [[x, y, 0]],
});
const filled = (buf: Uint8Array) => {
  const out: [number, number][] = [];
  for (let i = 0; i < buf.length; i++) {
    if (buf[i] !== 0) out.push([i % CANVAS_WIDTH, Math.floor(i / CANVAS_WIDTH)]);
  }
  return out;
};

describe("bresenham", () => {
  it("plots both endpoints of horizontal, 45-degree and steep lines", () => {
    expect(lines(0, 0, 3, 0)).toEqual([
      [0, 0],
      [1, 0],
      [2, 0],
      [3, 0],
    ]);
    const steep = lines(0, 0, 2, 5);
    expect(steep[0]).toEqual([0, 0]);
    expect(steep[steep.length - 1]).toEqual([2, 5]);
    expect(steep).toHaveLength(6);
    expect(lines(0, 0, 4, 4)).toHaveLength(5);
  });

  it("plots one pixel for a zero-length line", () => {
    expect(lines(7, 9, 7, 9)).toEqual([[7, 9]]);
  });

  it("plots the same pixel set for a line and its reverse", () => {
    const key = (p: [number, number]) => `${p[0]},${p[1]}`;
    const a = lines(1, 2, 9, 7).map(key).sort();
    const b = lines(9, 7, 1, 2).map(key).sort();
    expect(a).toEqual(b);
  });
});

describe("rasterizeStroke and rasterizeStrokes", () => {
  it("stamps a thin dot as a 2x2 square at offset 0", () => {
    const buf = rasterizeStrokes([dot(10, 10, 2)]);
    expect(filled(buf)).toEqual([
      [10, 10],
      [11, 10],
      [10, 11],
      [11, 11],
    ]);
  });

  it("stamps a thick dot as a 5x5 square at offset 2", () => {
    const buf = rasterizeStrokes([dot(10, 10, 5)]);
    expect(filled(buf)).toHaveLength(25);
    expect(at(buf, 8, 8)).toBe(1);
    expect(at(buf, 12, 12)).toBe(1);
    expect(at(buf, 7, 8)).toBe(0);
  });

  it("clips a thick dot at the top-left and bottom-right corners", () => {
    const tl = rasterizeStrokes([dot(0, 0, 5)]);
    expect(filled(tl)).toHaveLength(9);
    expect(at(tl, 2, 2)).toBe(1);
    expect(at(tl, 3, 0)).toBe(0);

    const br = rasterizeStrokes([dot(CANVAS_WIDTH - 1, CANVAS_HEIGHT - 1, 5)]);
    expect(at(br, CANVAS_WIDTH - 3, CANVAS_HEIGHT - 3)).toBe(1);
    expect(at(br, CANVAS_WIDTH - 3, CANVAS_HEIGHT - 2)).toBe(1);
    expect(filled(br)).toHaveLength(9);
  });

  it("lets a later stroke, including colour 0, overwrite an earlier one", () => {
    const buf = rasterizeStrokes([dot(5, 5, 2, 7), dot(5, 5, 2, 0)]);
    expect(at(buf, 5, 5)).toBe(0);
  });

  it("writes stroke.color into the index buffer", () => {
    const buf = rasterizeStrokes([dot(3, 3, 2, 12)]);
    expect(at(buf, 3, 3)).toBe(12);
  });

  it("rasterizeStrokes zero-fills a supplied buffer first and returns it", () => {
    const into = new Uint8Array(CANVAS_WIDTH * CANVAS_HEIGHT).fill(9);
    const out = rasterizeStrokes([], into);
    expect(out).toBe(into);
    expect(filled(out)).toHaveLength(0);
  });

  it("is deterministic: two runs give equal buffers", () => {
    const strokes: Stroke[] = [
      {
        color: 3,
        size: 5,
        points: [
          [1, 1, 0],
          [200, 120, 10],
          [319, 239, 20],
        ],
      },
    ];
    expect(rasterizeStrokes(strokes)).toEqual(rasterizeStrokes(strokes));
  });

  it("rasterizeStroke with fromPoint k paints only segments from k on", () => {
    const s: Stroke = {
      color: 4,
      size: 2,
      points: [
        [0, 0, 0],
        [20, 0, 1],
        [40, 30, 2],
        [60, 60, 3],
      ],
    };
    const full = new Uint8Array(CANVAS_WIDTH * CANVAS_HEIGHT);
    rasterizeStroke(full, s);
    const split = new Uint8Array(CANVAS_WIDTH * CANVAS_HEIGHT);
    rasterizeStroke(split, { ...s, points: s.points.slice(0, 2) });
    rasterizeStroke(split, s, 2);
    expect(split).toEqual(full);
  });
});
