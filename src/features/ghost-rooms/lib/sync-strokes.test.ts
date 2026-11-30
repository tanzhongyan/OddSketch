import { drawingByteSize } from "@repo/shared/contract";
import { describe, expect, it } from "vitest";
import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  type Drawing,
  LIMITS,
  makeFakeDrawing,
} from "~/features/canvas-engine";
import { parseSyncStrokes } from "./sync-strokes";

describe("parseSyncStrokes", () => {
  it("accepts a valid drawing with nextSeq 0 and nextSeq 17", () => {
    const drawing = makeFakeDrawing(42);

    const res0 = parseSyncStrokes({ strokes: drawing, nextSeq: 0 });
    expect(res0).toEqual({ strokes: drawing, nextSeq: 0 });

    const res17 = parseSyncStrokes({ strokes: drawing, nextSeq: 17 });
    expect(res17).toEqual({ strokes: drawing, nextSeq: 17 });
  });

  it.each([-1, 1.5, "3", null, undefined, Number.NaN, Number.POSITIVE_INFINITY])(
    "drops nextSeq %j",
    (badSeq) => {
      const drawing = makeFakeDrawing(42);
      expect(parseSyncStrokes({ strokes: drawing, nextSeq: badSeq })).toBeNull();
    },
  );

  it("drops the old field name: { strokes: [], seq: 0 } is null", () => {
    expect(parseSyncStrokes({ strokes: [], seq: 0 })).toBeNull();
  });

  it("drops a stroke with a point outside the canvas, a colour index of 16 and a drawing over LIMITS.maxBytes", () => {
    // Point outside canvas (CANVAS_WIDTH = 320, max x is 319)
    const outsideCanvas: Drawing = [
      {
        color: 1,
        size: 2,
        points: [[CANVAS_WIDTH, 100, 0]],
      },
    ];
    expect(parseSyncStrokes({ strokes: outsideCanvas, nextSeq: 0 })).toBeNull();

    // Colour index 16 (0..15 allowed)
    const badColor = [
      {
        color: 16,
        size: 2,
        points: [[100, 100, 0] as [number, number, number]],
      },
    ];
    expect(parseSyncStrokes({ strokes: badColor, nextSeq: 0 })).toBeNull();

    // Drawing over LIMITS.maxBytes (131072)
    // Make a drawing exceeding 128 KB
    const points: [number, number, number][] = [];
    for (let i = 0; i < 9000; i++) {
      points.push([i % (CANVAS_WIDTH - 1), i % (CANVAS_HEIGHT - 1), i * 10]);
    }
    const hugeDrawing: Drawing = [
      {
        color: 1,
        size: 2,
        points,
      },
    ];
    expect(drawingByteSize(hugeDrawing)).toBeGreaterThan(LIMITS.maxBytes);
    expect(parseSyncStrokes({ strokes: hugeDrawing, nextSeq: 0 })).toBeNull();
  });

  it.each([null, 3, "x", [], { strokes: "x", nextSeq: 0 }])(
    "drops %j without throwing",
    (badInput) => {
      expect(parseSyncStrokes(badInput)).toBeNull();
    },
  );

  it("undefined (a host reply) is an empty drawing at seq 0", () => {
    expect(parseSyncStrokes(undefined)).toEqual({ strokes: [], nextSeq: 0 });
  });
});
