/** One label and the model's confidence in it, from 0 to 1. */
export interface Guess {
  label: string;
  confidence: number;
}

/** The pixels the recognizer reads: RGBA, row-major, as in `ImageData`. */
export interface RasterImage {
  readonly data: Uint8ClampedArray;
  readonly width: number;
  readonly height: number;
}

export type RecognizerStatus = "idle" | "loading" | "ready" | "error";

/** The public contract (TRACKER T1). The real one runs in a worker; tests use a fake. */
export interface Recognizer {
  /** The three best guesses, best first; empty for a blank image. */
  recognizeDoodle(pixels: ImageData): Promise<Guess[]>;
  /** Starts loading the model; resolves when it is ready. Safe to call repeatedly. */
  preloadRecognizer(): Promise<void>;
}

/** What the recognition loop watches on the drawing surface. */
export interface RecognitionSource {
  /** Increases on every change to the strokes, including each point added mid-stroke. */
  version(): number;
  isEmpty(): boolean;
  pixels(): ImageData;
}
