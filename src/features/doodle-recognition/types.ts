import type { Stroke } from "@repo/shared/contract";

/** One label and the model's confidence in it, from 0 to 1. */
export interface Guess {
  label: string;
  confidence: number;
}

export type RecognizerStatus = "idle" | "loading" | "ready" | "error";

/** The public contract (TRACKER T1). The real one runs in a worker; tests use a fake. */
export interface Recognizer {
  /** The three best guesses, best first; empty when no stroke holds ink. */
  recognizeDoodle(strokes: readonly Stroke[]): Promise<Guess[]>;
  /** Starts loading the model; resolves when it is ready. Safe to call repeatedly. */
  preloadRecognizer(): Promise<void>;
}

/** What the recognition loop watches on the drawing surface. */
export interface RecognitionSource {
  /** Increases on every change to the strokes, including each point added mid-stroke. */
  version(): number;
  /** True while no ink stroke holds a point. */
  isEmpty(): boolean;
  /** The current strokes, read when a run starts. */
  strokes(): readonly Stroke[];
}
