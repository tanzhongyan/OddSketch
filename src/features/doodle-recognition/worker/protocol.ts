import type { Guess } from "../types";

/** Page to worker. `input` is the 28x28 preprocessed doodle, transferred not copied. */
export type WorkerRequest =
  | { type: "load"; id: number }
  | { type: "predict"; id: number; input: Float32Array };

/** Worker to page. Every request gets exactly one reply with the same id. */
export type WorkerReply =
  | { type: "ready"; id: number }
  | { type: "result"; id: number; guesses: Guess[] }
  | { type: "error"; id: number; message: string };
