import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import * as api from "./index";

describe("canvas-engine public barrel", () => {
  it("exports every name the design's Frontend contract lists for server-safe code", () => {
    const names = [
      "drawingSchema",
      "strokeSchema",
      "canvasOpSchema",
      "validateDrawing",
      "drawingByteSize",
      "rasterizeStrokes",
      "rasterizeStroke",
      "strokesToImageData",
      "indexBufferToRgba",
      "replayDurationMs",
      "strokesAtReplayTime",
      "shouldAnimateReplay",
      "createOpBatcher",
      "createRemoteState",
      "applyOp",
      "LIMITS",
      "PEN_SIZES",
      "PALETTE",
      "REPLAY",
      "CANVAS_WIDTH",
      "CANVAS_HEIGHT",
      "makeFakeDrawing",
      "DrawingRecorder",
      "keyToAction",
      "initialToolState",
      "selectTool",
      "selectColor",
      "selectSize",
      "strokeColor",
      "pointToLogical",
      "fitScale",
    ];
    for (const name of names) expect(api).toHaveProperty(name);
  });

  it("does not export the internal rasteriser helpers", () => {
    expect(api).not.toHaveProperty("strokesToPixels");
    expect(api).not.toHaveProperty("bresenham");
  });

  it("keeps the UI exports marker line in the barrel", () => {
    const src = readFileSync(new URL("./index.ts", import.meta.url), "utf8");
    expect(src).toContain("// UI exports");
  });
});
