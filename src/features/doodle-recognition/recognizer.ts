import type { Stroke } from "@repo/shared/contract";
import type { Guess, Recognizer } from "./types";
import { hasInk } from "./vector-input";
import type { WorkerReply, WorkerRequest } from "./worker/protocol";

type Pending = { resolve: (reply: WorkerReply) => void; reject: (error: Error) => void };

/** The worker-backed recognizer, plus a raw 28x28 predict for the S1 bench. */
export type WorkerRecognizer = Recognizer & {
  predictInput(input: Float32Array): Promise<Guess[]>;
};

/**
 * The real recognizer. The worker (and with it TF.js and the model) is created on first use,
 * so importing this module costs nothing. The worker also builds the model input from the
 * strokes, so the drawing thread only copies the stroke list.
 */
export function createWorkerRecognizer(
  makeWorker: () => Worker = () =>
    new Worker(new URL("./worker/recognizer.worker.ts", import.meta.url), { type: "module" }),
): WorkerRecognizer {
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

  const guessesOf = (reply: WorkerReply): Guess[] => {
    if (reply.type === "error") throw new Error(reply.message);
    return reply.type === "result" ? reply.guesses : [];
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

  const recognizeDoodle = async (strokes: readonly Stroke[]): Promise<Guess[]> => {
    if (!hasInk(strokes)) return [];
    await preloadRecognizer();
    return guessesOf(await send({ type: "recognize", id: nextId++, strokes }));
  };

  const predictInput = async (input: Float32Array): Promise<Guess[]> => {
    await preloadRecognizer();
    return guessesOf(await send({ type: "predict", id: nextId++, input }, [input.buffer]));
  };

  return { recognizeDoodle, preloadRecognizer, predictInput };
}

let shared: Recognizer | null = null;
const sharedRecognizer = (): Recognizer => {
  shared ??= createWorkerRecognizer();
  return shared;
};

/** The app-wide recognizer: `recognizeDoodle(strokes)` returns the top 3 guesses (TRACKER T1). */
export const recognizeDoodle = (strokes: readonly Stroke[]): Promise<Guess[]> =>
  sharedRecognizer().recognizeDoodle(strokes);

/** Starts fetching TF.js and the model without waiting for the first drawing. */
export const preloadRecognizer = (): Promise<void> => sharedRecognizer().preloadRecognizer();
