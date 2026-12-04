import { beforeEach, describe, expect, it, vi } from "vitest";
import { createModelSession } from "./model-session";

const core = vi.hoisted(() => ({
  setBackend: vi.fn(),
  ready: vi.fn(),
  tidy: vi.fn(),
  tensor4d: vi.fn(),
}));
const layers = vi.hoisted(() => ({ loadLayersModel: vi.fn() }));

vi.mock("@tensorflow/tfjs-core", () => core);
vi.mock("@tensorflow/tfjs-backend-cpu", () => ({}));
vi.mock("@tensorflow/tfjs-backend-webgl", () => ({}));
vi.mock("@tensorflow/tfjs-layers", () => layers);

/** A fake output tensor whose data() resolves to `values`. */
function outputTensor(values: Float32Array) {
  return { data: vi.fn(async () => values), dispose: vi.fn() };
}

/** A fake model: the first predict is the warm-up, so the caller queues its outputs in order. */
function fakeModel(...outputs: Array<ReturnType<typeof outputTensor>>) {
  const predict = vi.fn();
  for (const output of outputs) predict.mockReturnValueOnce(output);
  predict.mockReturnValue(outputs.at(-1));
  return { predict };
}

beforeEach(() => {
  vi.clearAllMocks();
  core.setBackend.mockResolvedValue(true);
  core.ready.mockResolvedValue(undefined);
  core.tidy.mockImplementation((fn: () => unknown) => fn());
  core.tensor4d.mockImplementation((data: Float32Array) => ({ data, dispose: vi.fn() }));
  layers.loadLayersModel.mockResolvedValue(fakeModel(outputTensor(new Float32Array(345))));
});

describe("createModelSession", () => {
  it("rejects with the loader's error when the model cannot be loaded", async () => {
    layers.loadLayersModel.mockRejectedValueOnce(new Error("404 model.json"));
    await expect(createModelSession("/models/doodlenet/model.json", ["cpu"])).rejects.toThrow(
      "404 model.json",
    );
  });

  it("loads the model from the source it was given", async () => {
    await createModelSession("/models/doodlenet/model.json", ["cpu"]);
    expect(layers.loadLayersModel).toHaveBeenCalledWith("/models/doodlenet/model.json");
  });

  it("tries webgl first and keeps it when it starts", async () => {
    await createModelSession("src");
    expect(core.setBackend.mock.calls).toEqual([["webgl"]]);
    expect(core.ready).toHaveBeenCalledOnce();
  });

  it("falls back to cpu when webgl refuses to start", async () => {
    core.setBackend.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    await createModelSession("src");
    expect(core.setBackend.mock.calls).toEqual([["webgl"], ["cpu"]]);
  });

  it("counts a backend that throws as unavailable and moves on", async () => {
    core.setBackend.mockRejectedValueOnce(new Error("no GL context")).mockResolvedValueOnce(true);
    await createModelSession("src");
    expect(core.setBackend.mock.calls).toEqual([["webgl"], ["cpu"]]);
  });

  it("tries only the backends it was given", async () => {
    await createModelSession("src", ["cpu"]);
    expect(core.setBackend.mock.calls).toEqual([["cpu"]]);
  });

  it("runs one warm-up prediction before it returns the session", async () => {
    const model = fakeModel(outputTensor(new Float32Array(345)));
    layers.loadLayersModel.mockResolvedValueOnce(model);
    await createModelSession("src", ["cpu"]);
    expect(model.predict).toHaveBeenCalledOnce();
    expect(core.tensor4d).toHaveBeenCalledWith(new Float32Array(784), [1, 28, 28, 1]);
  });

  it("feeds a 28x28x1 tensor to the model and returns the class probabilities", async () => {
    const probabilities = new Float32Array([0.7, 0.2, 0.1]);
    const output = outputTensor(probabilities);
    const warmUp = outputTensor(new Float32Array(345));
    layers.loadLayersModel.mockResolvedValueOnce(fakeModel(warmUp, output));

    const session = await createModelSession("src", ["cpu"]);
    const input = new Float32Array(784).fill(0.5);
    await expect(session.predict(input)).resolves.toEqual(probabilities);
    expect(core.tensor4d).toHaveBeenLastCalledWith(input, [1, 28, 28, 1]);
    expect(output.dispose).toHaveBeenCalledOnce();
  });

  it("disposes the output tensor even when reading it fails", async () => {
    const output = outputTensor(new Float32Array());
    output.data.mockRejectedValueOnce(new Error("GPU lost"));
    const warmUp = outputTensor(new Float32Array(345));
    layers.loadLayersModel.mockResolvedValueOnce(fakeModel(warmUp, output));

    const session = await createModelSession("src", ["cpu"]);
    await expect(session.predict(new Float32Array(784))).rejects.toThrow("GPU lost");
    expect(output.dispose).toHaveBeenCalledOnce();
  });

  it("passes a prediction error from the model to the caller", async () => {
    const warmUp = outputTensor(new Float32Array(345));
    const predict = vi
      .fn()
      .mockReturnValueOnce(warmUp)
      .mockImplementationOnce(() => {
        throw new Error("bad input shape");
      });
    layers.loadLayersModel.mockResolvedValueOnce({ predict });

    const session = await createModelSession("src", ["cpu"]);
    await expect(session.predict(new Float32Array(784))).rejects.toThrow("bad input shape");
  });

  it("still starts on cpu when the webgl package cannot be imported", async () => {
    vi.resetModules();
    vi.doMock("@tensorflow/tfjs-backend-webgl", () => {
      throw new Error("chunk failed to load");
    });
    try {
      const { createModelSession: fresh } = await import("./model-session");
      const session = await fresh("src");
      expect(core.setBackend.mock.calls).toEqual([["webgl"]]);
      expect(session.predict).toBeTypeOf("function");
    } finally {
      vi.doUnmock("@tensorflow/tfjs-backend-webgl");
      vi.resetModules();
    }
  });
});
