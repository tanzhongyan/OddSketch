import { existsSync, readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const root = new URL(".", import.meta.url);
const pureModules = [
  "raster.ts",
  "geometry.ts",
  "tool-state.ts",
  "recorder.ts",
  "replay.ts",
  "shortcuts.ts",
  "schemas/drawing.ts",
  "live/batcher.ts",
  "live/receiver.ts",
  "constants.ts",
  "types.ts",
];

// Non-test source files of the feature, relative to its root.
const sourceFiles = () =>
  (readdirSync(root, { recursive: true }) as string[]).filter(
    (f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f),
  );

const read = (rel: string) => readFileSync(new URL(rel, root), "utf8");

describe("canvas-engine purity", () => {
  it("keeps pure modules free of react, DOM globals and ~/server imports", () => {
    for (const rel of pureModules) {
      expect(existsSync(new URL(rel, root))).toBe(true);
      const src = read(rel);
      expect(src, rel).not.toMatch(/from ["']react["']/);
      expect(src, rel).not.toMatch(/\bdocument\./);
      expect(src, rel).not.toMatch(/\bwindow\./);
      expect(src, rel).not.toMatch(/HTMLCanvasElement/);
      expect(src, rel).not.toMatch(/~\/server/);
    }
  });

  it("has line drawing only in raster.ts", () => {
    for (const rel of sourceFiles()) {
      if (rel === "raster.ts") continue;
      const src = read(rel);
      expect(src, rel).not.toMatch(/\bbresenham\(/);
      expect(src, rel).not.toMatch(/\blineTo\b/);
    }
  });
});
