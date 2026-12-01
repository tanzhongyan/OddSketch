/**
 * Every rate both sides read. Room traffic is billed per incoming WebSocket
 * message (20 messages count as one Durable Object request), so each interval
 * is a cost knob as well as a feel knob.
 */

/** Drawer stroke batch. 10 incoming messages a second per drawer; lower toward 50 ms only if spike S2 shows lag. */
export const STROKE_BATCH_MS = 100;

/** Floor for `STROKE_BATCH_MS`. Below it the message count doubles for no visible gain. */
export const STROKE_BATCH_FLOOR_MS = 50;

/** Top-1 guess to watchers. Two updates a second are enough to follow, at a fifth of the stroke traffic. */
export const GUESS_BROADCAST_MS = 500;

/** CNN runs in the browser about 4 times a second, only when strokes changed. Free to us, but it costs phone battery. */
export const INFERENCE_INTERVAL_MS = 250;

/** Room card update to the Lobby object. One request per room every 2 seconds keeps the lobby cheap. */
export const LOBBY_UPDATE_MS = 2000;

/** One chat message per second per player; extras are dropped before they cost fan-out work. */
export const CHAT_MIN_INTERVAL_MS = 1000;

/** A dropped phone keeps its seat this long. Longer holds keep idle rooms awake and billed for duration. */
export const RECONNECT_GRACE_MS = 20000;

/** Pause after `turn_result` before the next `turn_start`, so everyone sees the result. Adds room duration per turn. */
export const TURN_PAUSE_MS = 3000;

/** Public rooms listed at once. Each holds a live Room object, and the home village shows them all. */
export const PUBLIC_ROOMS_MAX = 20;

/** Lowest top-1 confidence that can be submitted or count for a prompt. No server check rides on it, so it costs nothing. */
export const CONFIRM_CONFIDENCE_MIN = 0.1;
