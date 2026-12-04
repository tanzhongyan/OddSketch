import type { Stroke } from "@repo/shared/contract";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createWorkerRecognizer, preloadRecognizer, recognizeDoodle } from "./recognizer";
import type { Guess } from "./types";
import type { WorkerReply, WorkerRequest } from "./worker/protocol";

const ink: Stroke[] = [{ color: 1, size: 2, points: [[10, 10, 0]] }];
const blank: Stroke[] = [{ color: 0, size: 2, points: [[10, 10, 0]] }];
const pizza: Guess = { label: "pizza", confidence: 0.6 };
const bread: Guess = { label: "bread", confidence: 0.2 };

/** A stand-in for a Worker: the test decides when and what it replies. */
class FakeWorker {
  onmessage: ((event: { data: WorkerReply }) => void) | null = null;
  onerror: (() => void) | null = null;
  posted: Array<{ request: WorkerRequest; transfer: Transferable[] }> = [];
  terminated = false;

  postMessage(request: WorkerRequest, transfer: Transferable[] = []): void {
    this.posted.push({ request, transfer });
  }

  terminate(): void {
    this.terminated = true;
  }

  reply(data: WorkerReply): void {
    this.onmessage?.({ data });
  }

  crash(): void {
    this.onerror?.();
  }
}

function setup() {
  const workers: FakeWorker[] = [];
  const makeWorker = () => {
    const worker = new FakeWorker();
    workers.push(worker);
    return worker as unknown as Worker;
  };
  return { workers, recognizer: createWorkerRecognizer(makeWorker) };
}

/** Loads the model on the only worker so tests can move straight to requests. */
async function loaded() {
  const t = setup();
  const loading = t.recognizer.preloadRecognizer();
  t.workers[0]?.reply({ type: "ready", id: 1 });
  await loading;
  return t;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("createWorkerRecognizer", () => {
  it("sends one load request and resolves when the worker reports ready", async () => {
    const { workers, recognizer } = setup();
    const loading = recognizer.preloadRecognizer();
    expect(workers).toHaveLength(1);
    expect(workers[0]?.posted).toEqual([{ request: { type: "load", id: 1 }, transfer: [] }]);
    workers[0]?.reply({ type: "ready", id: 1 });
    await expect(loading).resolves.toBeUndefined();
  });

  it("shares one load between repeated preload calls", async () => {
    const { workers, recognizer } = setup();
    const first = recognizer.preloadRecognizer();
    const second = recognizer.preloadRecognizer();
    expect(workers[0]?.posted).toHaveLength(1);
    workers[0]?.reply({ type: "ready", id: 1 });
    await Promise.all([first, second]);
    await recognizer.preloadRecognizer();
    expect(workers[0]?.posted).toHaveLength(1);
  });

  it("rejects with the worker's message when the model fails to load, then retries", async () => {
    const { workers, recognizer } = setup();
    const failed = recognizer.preloadRecognizer();
    workers[0]?.reply({ type: "error", id: 1, message: "no weights" });
    await expect(failed).rejects.toThrow("no weights");

    const retry = recognizer.preloadRecognizer();
    expect(workers).toHaveLength(1);
    expect(workers[0]?.posted.map((p) => p.request)).toEqual([
      { type: "load", id: 1 },
      { type: "load", id: 2 },
    ]);
    workers[0]?.reply({ type: "ready", id: 2 });
    await expect(retry).resolves.toBeUndefined();
  });

  it("returns no guesses and starts no worker for a blank drawing", async () => {
    const { workers, recognizer } = setup();
    await expect(recognizer.recognizeDoodle(blank)).resolves.toEqual([]);
    await expect(recognizer.recognizeDoodle([])).resolves.toEqual([]);
    expect(workers).toHaveLength(0);
  });

  it("loads the model, then sends the strokes and returns the guesses", async () => {
    const { workers, recognizer } = setup();
    const result = recognizer.recognizeDoodle(ink);
    workers[0]?.reply({ type: "ready", id: 1 });
    await vi.waitFor(() => expect(workers[0]?.posted).toHaveLength(2));
    expect(workers[0]?.posted[1]).toEqual({
      request: { type: "recognize", id: 2, strokes: ink },
      transfer: [],
    });
    workers[0]?.reply({ type: "result", id: 2, guesses: [pizza, bread] });
    await expect(result).resolves.toEqual([pizza, bread]);
  });

  it("gives each caller its own guesses when replies arrive out of order", async () => {
    const { workers, recognizer } = await loaded();
    const worker = workers[0];
    const first = recognizer.recognizeDoodle(ink);
    const second = recognizer.recognizeDoodle(ink);
    await vi.waitFor(() => expect(worker?.posted).toHaveLength(3));

    worker?.reply({ type: "result", id: 3, guesses: [bread] });
    worker?.reply({ type: "result", id: 2, guesses: [pizza] });
    await expect(first).resolves.toEqual([pizza]);
    await expect(second).resolves.toEqual([bread]);
  });

  it("rejects a recognition when the worker replies with an error", async () => {
    const { workers, recognizer } = await loaded();
    const result = recognizer.recognizeDoodle(ink);
    await vi.waitFor(() => expect(workers[0]?.posted).toHaveLength(2));
    workers[0]?.reply({ type: "error", id: 2, message: "Model exploded" });
    await expect(result).rejects.toThrow("Model exploded");
  });

  it("ignores a reply for a request it no longer holds", async () => {
    const { workers, recognizer } = await loaded();
    workers[0]?.reply({ type: "result", id: 99, guesses: [pizza] });
    const result = recognizer.recognizeDoodle(ink);
    await vi.waitFor(() => expect(workers[0]?.posted).toHaveLength(2));
    workers[0]?.reply({ type: "result", id: 2, guesses: [bread] });
    await expect(result).resolves.toEqual([bread]);
  });

  it("sends a raw 28x28 input with its buffer transferred, not copied", async () => {
    const { workers, recognizer } = await loaded();
    const input = new Float32Array(784);
    const result = recognizer.predictInput(input);
    await vi.waitFor(() => expect(workers[0]?.posted).toHaveLength(2));
    expect(workers[0]?.posted[1]).toEqual({
      request: { type: "predict", id: 2, input },
      transfer: [input.buffer],
    });
    workers[0]?.reply({ type: "result", id: 2, guesses: [pizza] });
    await expect(result).resolves.toEqual([pizza]);
  });

  it("rejects everything in flight when the worker crashes, then starts a new worker", async () => {
    const { workers, recognizer } = setup();
    const loading = recognizer.preloadRecognizer();
    workers[0]?.crash();
    await expect(loading).rejects.toThrow("Recognizer worker crashed");
    expect(workers[0]?.terminated).toBe(true);

    const again = recognizer.preloadRecognizer();
    expect(workers).toHaveLength(2);
    workers[1]?.reply({ type: "ready", id: 2 });
    await expect(again).resolves.toBeUndefined();
  });
});

describe("app-wide recognizer", () => {
  it("builds its worker from the bundled worker module and reuses it", async () => {
    const created: Array<{ url: URL; options: unknown }> = [];
    const replies: FakeWorker[] = [];
    class StubWorker extends FakeWorker {
      constructor(url: URL, options: unknown) {
        super();
        created.push({ url, options });
        replies.push(this);
      }
    }
    vi.stubGlobal("Worker", StubWorker);

    const loading = preloadRecognizer();
    expect(created).toHaveLength(1);
    expect(created[0]?.url.href).toMatch(/worker\/recognizer\.worker\.ts$/);
    expect(created[0]?.options).toEqual({ type: "module" });
    replies[0]?.reply({ type: "ready", id: 1 });
    await loading;

    const result = recognizeDoodle(ink);
    await vi.waitFor(() => expect(replies[0]?.posted).toHaveLength(2));
    replies[0]?.reply({ type: "result", id: 2, guesses: [pizza] });
    await expect(result).resolves.toEqual([pizza]);
    expect(created).toHaveLength(1);
  });
});
