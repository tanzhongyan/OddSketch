import { preprocessDoodle } from "./preprocess";
import type { Guess, Recognizer } from "./types";
import type { WorkerReply, WorkerRequest } from "./worker/protocol";

type Pending = { resolve: (reply: WorkerReply) => void; reject: (error: Error) => void };

/**
 * The real recognizer. The worker (and with it TF.js and the model) is created on first use,
 * so importing this module costs nothing. Preprocessing runs here because it is cheap and
 * keeps the message to 3 KB.
 */
export function createWorkerRecognizer(
  makeWorker: () => Worker = () =>
    new Worker(new URL("./worker/recognizer.worker.ts", import.meta.url), { type: "module" }),
): Recognizer {
  let worker: Worker | null = null;
  let loading: Promise<void> | null = null;
  let nextId = 1;
  const pending = new Map<number, Pending>();

  const failAll = (error: Error): void => {
    for (const entry of pending.values()) entry.reject(error);
    pending.clear();
    worker?.terminate();
    worker = null;
    loading = null;
  };

  const send = (request: WorkerRequest, transfer: Transferable[] = []): Promise<WorkerReply> => {
    if (worker === null) {
      worker = makeWorker();
      worker.onmessage = (event: MessageEvent<WorkerReply>) => {
        const entry = pending.get(event.data.id);
        pending.delete(event.data.id);
        entry?.resolve(event.data);
      };
      worker.onerror = () => failAll(new Error("Recognizer worker crashed"));
    }
    return new Promise<WorkerReply>((resolve, reject) => {
      pending.set(request.id, { resolve, reject });
      worker?.postMessage(request, transfer);
    });
  };

  const preloadRecognizer = (): Promise<void> => {
    loading ??= send({ type: "load", id: nextId++ }).then((reply) => {
      if (reply.type === "error") {
        loading = null;
        throw new Error(reply.message);
      }
    });
    return loading;
  };

  const recognizeDoodle = async (pixels: ImageData): Promise<Guess[]> => {
    const input = preprocessDoodle(pixels);
    if (input === null) return [];
    await preloadRecognizer();
    const reply = await send({ type: "predict", id: nextId++, input }, [input.buffer]);
    if (reply.type === "error") throw new Error(reply.message);
    return reply.type === "result" ? reply.guesses : [];
  };

  return { recognizeDoodle, preloadRecognizer };
}

let shared: Recognizer | null = null;
const sharedRecognizer = (): Recognizer => {
  shared ??= createWorkerRecognizer();
  return shared;
};

/** The app-wide recognizer: `recognizeDoodle(pixels)` returns the top 3 guesses (TRACKER T1). */
export const recognizeDoodle = (pixels: ImageData): Promise<Guess[]> =>
  sharedRecognizer().recognizeDoodle(pixels);

/** Starts fetching TF.js and the model without waiting for the first drawing. */
export const preloadRecognizer = (): Promise<void> => sharedRecognizer().preloadRecognizer();
