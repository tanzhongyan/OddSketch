import { describe, expect, it } from "vitest";
import {
  CHAT_MIN_INTERVAL_MS,
  CONFIRM_CONFIDENCE_MIN,
  GUESS_BROADCAST_MS,
  INFERENCE_INTERVAL_MS,
  LOBBY_UPDATE_MS,
  RECONNECT_GRACE_MS,
  STROKE_BATCH_FLOOR_MS,
  STROKE_BATCH_MS,
  TURN_PAUSE_MS,
} from "./index";

describe("contract rates", () => {
  it("matches the documented defaults", () => {
    expect({
      STROKE_BATCH_MS,
      GUESS_BROADCAST_MS,
      INFERENCE_INTERVAL_MS,
      LOBBY_UPDATE_MS,
      CHAT_MIN_INTERVAL_MS,
      RECONNECT_GRACE_MS,
      TURN_PAUSE_MS,
      CONFIRM_CONFIDENCE_MIN,
    }).toEqual({
      STROKE_BATCH_MS: 100,
      GUESS_BROADCAST_MS: 500,
      INFERENCE_INTERVAL_MS: 250,
      LOBBY_UPDATE_MS: 2000,
      CHAT_MIN_INTERVAL_MS: 1000,
      RECONNECT_GRACE_MS: 20000,
      TURN_PAUSE_MS: 3000,
      CONFIRM_CONFIDENCE_MIN: 0.1,
    });
  });

  it("keeps the stroke batch at or above its floor", () => {
    expect(STROKE_BATCH_FLOOR_MS).toBe(50);
    expect(STROKE_BATCH_MS).toBeGreaterThanOrEqual(STROKE_BATCH_FLOOR_MS);
  });

  it("sends guesses no faster than the model produces them", () => {
    expect(GUESS_BROADCAST_MS).toBeGreaterThanOrEqual(INFERENCE_INTERVAL_MS);
  });

  it("keeps the confidence minimum a probability", () => {
    expect(CONFIRM_CONFIDENCE_MIN).toBeGreaterThan(0);
    expect(CONFIRM_CONFIDENCE_MIN).toBeLessThan(1);
  });
});
