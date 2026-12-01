import type { Stroke } from "@repo/shared/contract";
import type { Guess } from "../types";

/**
 * Page to worker. `recognize` carries the strokes and the worker builds the model input, so
 * the drawing thread never rasterises. `predict` carries a ready 28x28 input (transferred, not
 * copied) for the S1 bench.
 */
export type WorkerRequest =
  | { type: "load"; id: number }
  | { type: "recognize"; id: number; strokes: readonly Stroke[] }
  | { type: "predict"; id: number; input: Float32Array };

/** Worker to page. Every request gets exactly one reply with the same id. */
export type WorkerReply =
  | { type: "ready"; id: number }
  | { type: "result"; id: number; guesses: Guess[] }
  | { type: "error"; id: number; message: string };
