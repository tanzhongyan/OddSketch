import type { io } from "@tensorflow/tfjs-core";
import { MODEL_INPUT_SIZE } from "../constants";

export type ModelSource = string | io.IOHandler;
export type BackendName = "webgl" | "cpu";

export interface ModelSession {
  /** Class probabilities for one preprocessed 28x28 doodle. */
  predict(input: Float32Array): Promise<Float32Array>;
}

/**
 * Loads TF.js and the classifier on first call. Every TF.js import is dynamic so none of it
 * reaches a bundle that does not run the model (R1.8). Backends are tried in order.
 */
export async function createModelSession(
  source: ModelSource,
  backends: readonly BackendName[] = ["webgl", "cpu"],
): Promise<ModelSession> {
  const core = await import("@tensorflow/tfjs-core");
  await import("@tensorflow/tfjs-backend-cpu");
  if (backends.includes("webgl")) await import("@tensorflow/tfjs-backend-webgl").catch(() => null);
  const { loadLayersModel } = await import("@tensorflow/tfjs-layers");

  for (const name of backends) {
    if ((await core.setBackend(name).catch(() => false)) === true) break;
  }
  await core.ready();

  const model = await loadLayersModel(source);
  const shape: [number, number, number, number] = [1, MODEL_INPUT_SIZE, MODEL_INPUT_SIZE, 1];
  const run = async (input: Float32Array): Promise<Float32Array> => {
    const output = core.tidy(
      () => model.predict(core.tensor4d(input, shape)) as ReturnType<typeof core.tensor>,
    );
    try {
      return (await output.data()) as Float32Array;
    } finally {
      output.dispose();
    }
  };
  // Warm up so the first real guess does not pay for shader compilation.
  await run(new Float32Array(MODEL_INPUT_SIZE * MODEL_INPUT_SIZE));
  return { predict: run };
}
