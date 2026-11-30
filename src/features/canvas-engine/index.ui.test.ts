import { describe, expect, it } from "vitest";

describe("canvas-engine UI exports", () => {
  it("exports the UI names of the design's Frontend contract", async () => {
    const api = await import("./index");
    for (const name of [
      "useDrawingCanvas",
      "useRemoteCanvas",
      "useReplay",
      "useShortcuts",
      "DrawingCanvas",
      "ToolDock",
      "StaticCanvas",
      "ReplayCanvas",
    ]) {
      expect(api).toHaveProperty(name);
    }
  });
});
