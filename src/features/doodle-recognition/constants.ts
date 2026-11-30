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

/** Empty space kept around the doodle, as a share of its longer side (R1.7). */
export const INK_MARGIN = 0.1;

/** How often the loop looks for a changed drawing; the throttle sets the actual run rate. */
export const POLL_MS = 50;

export { INFERENCE_INTERVAL_MS };
