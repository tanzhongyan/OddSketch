/// <reference lib="webworker" />

import { MODEL_LABELS } from "@repo/shared/contract";
import { MODEL_URL, TOP_GUESS_COUNT } from "../constants";
import { topGuesses } from "../top-guesses";
import { vectorInput } from "../vector-input";
import { createModelSession, type ModelSession } from "./model-session";
import type { WorkerReply, WorkerRequest } from "./protocol";

const scope = self as unknown as DedicatedWorkerGlobalScope;

let session: Promise<ModelSession> | null = null;
const loadSession = (): Promise<ModelSession> => {
  session ??= createModelSession(new URL(MODEL_URL, scope.location.href).href).catch(
    (error: unknown) => {
      session = null;
      throw error;
    },
  );
  return session;
};

const reply = (message: WorkerReply): void => scope.postMessage(message);

scope.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const request = event.data;
  try {
    const loaded = await loadSession();
    if (request.type === "load") {
      reply({ type: "ready", id: request.id });
      return;
    }
    const input = request.type === "predict" ? request.input : vectorInput(request.strokes);
    if (input === null) {
      reply({ type: "result", id: request.id, guesses: [] });
      return;
    }
    const probabilities = await loaded.predict(input);
    reply({
      type: "result",
      id: request.id,
      guesses: topGuesses(probabilities, MODEL_LABELS, TOP_GUESS_COUNT),
    });
  } catch (error) {
    reply({
      type: "error",
      id: request.id,
      message: error instanceof Error ? error.message : "Recognizer failed",
    });
  }
};
