import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { MODEL_LABELS } from "./model-labels";
import { topGuesses } from "./top-guesses";
import { vectorInput } from "./vector-input";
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
    [
      "square",
      [
        [80, 40],
        [240, 40],
        [240, 200],
        [80, 200],
        [80, 40],
      ],
    ],
    [
      "triangle",
      [
        [160, 30],
        [260, 200],
        [60, 200],
        [160, 30],
      ],
    ],
  ] as const)(
    "reads a drawn %s as itself",
    async (label, points) => {
      const input = vectorInput([
        { color: 1, size: 2, points: points.map(([x, y], t) => [x, y, t] as const) },
      ]);
      const probabilities = await (await session).predict(input as Float32Array);
      expect(probabilities).toHaveLength(345);
      expect(topGuesses(probabilities, MODEL_LABELS, 3)[0]?.label).toBe(label);
    },
    30_000,
  );
});
