import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { MODEL_LABELS } from "./model-labels";
import { preprocessDoodle } from "./preprocess";
import { blankImage, linePoints, paintPoints, rectPoints } from "./testing/canvas-fixtures";
import { topGuesses } from "./top-guesses";
import { createModelSession } from "./worker/model-session";

const dir = new URL("../../../public/models/doodlenet/", import.meta.url);

/** Reads the vendored files with an IO handler, as the browser reads them over HTTP. */
const handler = {
  load: async () => {
    const json = JSON.parse(readFileSync(new URL("model.json", dir), "utf8"));
    const bin = readFileSync(new URL("group1-shard1of1.bin", dir));
    return {
      modelTopology: json.modelTopology,
      weightSpecs: json.weightsManifest[0].weights,
      weightData: bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength),
    };
  },
};

const session = createModelSession(handler, ["cpu"]);

describe("vendored DoodleNet", () => {
  it("lists 345 unique classes", () => {
    expect(MODEL_LABELS).toHaveLength(345);
    expect(new Set(MODEL_LABELS).size).toBe(345);
  });

  it.each([
    ["square", rectPoints(80, 40, 240, 200)],
    [
      "triangle",
      [
        ...linePoints([160, 30], [260, 200]),
        ...linePoints([260, 200], [60, 200]),
        ...linePoints([60, 200], [160, 30]),
      ],
    ],
  ])(
    "reads a drawn %s as itself",
    async (label, points) => {
      const input = preprocessDoodle(paintPoints(blankImage(), points, 2));
      const probabilities = await (await session).predict(input as Float32Array);
      expect(probabilities).toHaveLength(345);
      expect(topGuesses(probabilities, MODEL_LABELS, 3)[0]?.label).toBe(label);
    },
    30_000,
  );
});
