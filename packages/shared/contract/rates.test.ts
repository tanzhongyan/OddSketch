import { describe, expect, it } from "vitest";
import {
  CONFIRM_CONFIDENCE_MIN,
  GUESS_BROADCAST_MS,
  INFERENCE_INTERVAL_MS,
  PUBLIC_ROOMS_MAX,
  STROKE_BATCH_FLOOR_MS,
  STROKE_BATCH_MS,
} from "./index";

describe("contract rates", () => {
  it("keeps the stroke batch at or above its floor", () => {
    expect(STROKE_BATCH_FLOOR_MS).toBe(50);
    expect(STROKE_BATCH_MS).toBeGreaterThanOrEqual(STROKE_BATCH_FLOOR_MS);
  });

  it("sends guesses no faster than the model produces them", () => {
    expect(GUESS_BROADCAST_MS).toBeGreaterThanOrEqual(INFERENCE_INTERVAL_MS);
  });

  it("lists at most 20 public rooms", () => {
    expect(PUBLIC_ROOMS_MAX).toBe(20);
  });

  it("keeps the confidence minimum a probability", () => {
    expect(CONFIRM_CONFIDENCE_MIN).toBeGreaterThan(0);
    expect(CONFIRM_CONFIDENCE_MIN).toBeLessThan(1);
  });
});
