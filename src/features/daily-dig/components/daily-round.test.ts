import { describe, expect, it } from "vitest";
import { CONTROLS_ROW_CLASS, liveMessage, ROUND_GRID_COLUMNS } from "./daily-round";

describe("ROUND_GRID_COLUMNS", () => {
  it("keeps the drawing widths", () => {
    expect(ROUND_GRID_COLUMNS).toContain("340px");
    expect(ROUND_GRID_COLUMNS).toContain("300px");
    expect(ROUND_GRID_COLUMNS).not.toMatch(/420px|520px/);
  });
});

describe("CONTROLS_ROW_CLASS", () => {
  it("fixes the controls row height from 700 px up, so a wrap cannot resize the canvas", () => {
    expect(CONTROLS_ROW_CLASS).toMatch(/min-\[700px\]:h-\[\d+px\]/);
    expect(CONTROLS_ROW_CLASS).toMatch(/min-\[1180px\]:h-\[\d+px\]/);
  });
});

describe("liveMessage", () => {
  it("reads each countdown step", () => {
    expect(liveMessage({ phase: "countdown", countdownStep: 3, secondsLeft: 20 })).toBe("3");
  });

  it.each([10, 5])("reads %s seconds left while drawing", (secondsLeft) => {
    expect(liveMessage({ phase: "drawing", countdownStep: null, secondsLeft })).toBe(
      `${secondsLeft} seconds left`,
    );
  });

  it("stays quiet on the other seconds and says the time is up on submit", () => {
    expect(liveMessage({ phase: "drawing", countdownStep: null, secondsLeft: 9 })).toBe("");
    expect(liveMessage({ phase: "submitting", countdownStep: null, secondsLeft: 0 })).toBe(
      "Time is up",
    );
  });
});
