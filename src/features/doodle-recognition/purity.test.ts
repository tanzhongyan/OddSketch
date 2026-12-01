import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const root = new URL(".", import.meta.url);
const read = (rel: string) => readFileSync(new URL(rel, root), "utf8");

const pureModules = [
  "constants.ts",
  "types.ts",
  "vector-input.ts",
  "bench/raster-input.ts",
  "top-guesses.ts",
  "inference-throttle.ts",
  "recognition-loop.ts",
  "model-labels.ts",
  "benchmark.ts",
];

describe("doodle-recognition layering", () => {
  it("keeps pure modules free of React, ~/server and worker globals", () => {
    for (const rel of pureModules) {
      const source = read(rel);
      expect(source, rel).not.toMatch(/from "react/);
      expect(source, rel).not.toMatch(/~\/server|server-only/);
      expect(source, rel).not.toMatch(/\bself\b|postMessage/);
    }
  });

  it("loads TF.js only through dynamic imports", () => {
    for (const rel of ["worker/model-session.ts", "worker/recognizer.worker.ts", "recognizer.ts"]) {
      expect(read(rel), rel).not.toMatch(/^import [^t].*@tensorflow/m);
    }
  });
});
