import { describe, expect, it } from "vitest";
import { MODEL_LABELS } from "./index";

describe("MODEL_LABELS", () => {
  it("lists the model's 345 classes once each", () => {
    expect(MODEL_LABELS).toHaveLength(345);
    expect(new Set(MODEL_LABELS).size).toBe(345);
  });
});
