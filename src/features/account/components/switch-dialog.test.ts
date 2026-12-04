import { describe, expect, it, vi } from "vitest";

vi.mock("~/features/auth", () => ({}));

import { progressLine } from "./switch-dialog";

describe("progressLine", () => {
  it("says what the guest brings along", () => {
    expect(progressLine({ points: 1240, digs: 3 })).toBe(
      "Your guest progress (1,240 pts, 3 digs) will be added to it.",
    );
    expect(progressLine({ points: 40, digs: 1 })).toBe(
      "Your guest progress (40 pts, 1 dig) will be added to it.",
    );
  });

  it("stays honest before the progress has loaded", () => {
    expect(progressLine(null)).toBe("Your guest progress will be added to it.");
  });
});
