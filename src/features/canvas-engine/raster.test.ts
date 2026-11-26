import { describe, expect, it, vi } from "vitest";
import { CANVAS_HEIGHT, CANVAS_WIDTH, PALETTE } from "./constants";
import {
  bresenham,
  indexBufferToRgba,
  rasterizeStroke,
  rasterizeStrokes,
  strokesToImageData,
  strokesToRgba,
} from "./raster";
import type { Stroke } from "./types";

const entry = (i: number) => {
  const e = PALETTE[i];
  if (!e) throw new Error(`no palette entry ${i}`);
  return e;
};
const at = (buf: Uint8Array, x: number, y: number) => buf[y * CANVAS_WIDTH + x] ?? -1;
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
describe("strokesToRgba and strokesToImageData", () => {
  const black = [0, 0, 0, 255];
  const white = [255, 255, 255, 255];
  const pixel = (rgba: Uint8ClampedArray, x: number, y: number) => {
    const i = (y * CANVAS_WIDTH + x) * 4;
    return [rgba[i], rgba[i + 1], rgba[i + 2], rgba[i + 3]];
  };

  it("paints ink white on background black by default", () => {
    const rgba = strokesToRgba([dot(4, 4, 2, 5)]);
    expect(rgba.length).toBe(CANVAS_WIDTH * CANVAS_HEIGHT * 4);
    expect(pixel(rgba, 4, 4)).toEqual(white);
    expect(pixel(rgba, 0, 0)).toEqual(black);
  });

  it("paints erased pixels as background", () => {
    const rgba = strokesToRgba([dot(4, 4, 2, 5), dot(4, 4, 2, 0)]);
    expect(pixel(rgba, 4, 4)).toEqual(black);
  });

  it("flattens every pen colour 1..15 to the same ink value", () => {
    for (let c = 1; c <= 15; c++) {
      expect(pixel(strokesToRgba([dot(2, 2, 2, c)]), 2, 2)).toEqual(white);
    }
  });

  it("swaps ink and background with invert: true", () => {
    const rgba = strokesToRgba([dot(4, 4, 2, 5)], { invert: true });
    expect(pixel(rgba, 4, 4)).toEqual(black);
    expect(pixel(rgba, 0, 0)).toEqual(white);
  });

  it("strokesToImageData wraps the rgba in a 320x240 ImageData", () => {
    class FakeImageData {
      constructor(
        public data: Uint8ClampedArray,
        public width: number,
        public height: number,
      ) {}
    }
    vi.stubGlobal("ImageData", FakeImageData);
    try {
      const img = strokesToImageData([dot(1, 1)]) as unknown as FakeImageData;
      expect(img).toBeInstanceOf(FakeImageData);
      expect(img.width).toBe(320);
      expect(img.height).toBe(240);
      expect(img.data.length).toBe(307200);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("indexBufferToRgba writes PALETTE[i].rgb with alpha 255", () => {
    const buf = new Uint8Array(CANVAS_WIDTH * CANVAS_HEIGHT);
    buf[0] = 3;
    const out = new Uint8ClampedArray(CANVAS_WIDTH * CANVAS_HEIGHT * 4);
    indexBufferToRgba(buf, out);
    expect([out[0], out[1], out[2], out[3]]).toEqual([...entry(3).rgb, 255]);
  });

  it("every alpha byte is 255 for any drawing", () => {
    const rgba = strokesToRgba([dot(9, 9, 5, 4), dot(30, 30, 2, 0)]);
    for (let i = 3; i < rgba.length; i += 4) expect(rgba[i]).toBe(255);
  });
});
