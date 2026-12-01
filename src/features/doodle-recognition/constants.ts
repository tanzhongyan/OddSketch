import { INFERENCE_INTERVAL_MS } from "@repo/shared/contract";

/**
 * Where the browser fetches the pretrained QuickDraw classifier (DoodleNet, vendored under
 * public/). Spike S1 may replace the model; only this constant and the worker name it.
 */
export const MODEL_URL = "/models/doodlenet/model.json";

/** Side of the square grayscale input the classifier reads. */
export const MODEL_INPUT_SIZE = 28;

/** The recognizer returns this many guesses, best first (R1.2). */
export const TOP_GUESS_COUNT = 3;

/** The doodle's longer side spans this many units, as in the Quick, Draw! bitmaps. */
export const QD_SIDE = 256;

/** Empty units on each side of the doodle, before half a line width. */
export const QD_PADDING = 16;

/** Line width, in the same units, for every stroke whatever its pen size. */
export const QD_LINE_WIDTH = 16;

/** Samples per cell side before the area average. */
export const SUPERSAMPLE = 4;

/** Largest change in any cell when the same doodle is drawn from half to twice the size. */
export const SCALE_TOLERANCE = 0.15;

/** How often the loop looks for a changed drawing; the throttle sets the actual run rate. */
export const POLL_MS = 50;

export { INFERENCE_INTERVAL_MS };
