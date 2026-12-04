import { describe, expect, it, vi } from "vitest";

vi.mock("~/features/auth", () => ({}));

import { progressLine, switchCopy } from "./switch-dialog";

describe("switchCopy", () => {
  it("tells a player whose switch did not finish that the guest progress is safe", () => {
    expect(switchCopy("unfinished", "google", { points: 40, digs: 1 })).toEqual({
      title: "Your switch didn't finish",
      safe: "Your guest progress is safe.",
      ask: "Finish the switch? Your guest progress (40 pts, 1 dig) will be added to it.",
      confirm: "Finish switch",
      pending: "Switching...",
    });
  });

  it("names the provider before the trip and asks to switch", () => {
    expect(switchCopy("conflict", "google", null)).toMatchObject({
      title: "That Google account already has a player",
      safe: null,
      confirm: "Switch",
      pending: "Opening Google...",
    });
    expect(switchCopy("choosing", "email", null).title).toBe("That account already has a player");
  });
});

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
