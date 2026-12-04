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
  it("sets no fixed height, so the board gets the rest of the column", () => {
    expect(CONTROLS_ROW_CLASS).not.toMatch(/(^|\s)(min-\[\d+px\]:)?h-\[/);
    expect(CONTROLS_ROW_CLASS).toContain("min-h-15");
  });

  it("has no fixed height, and reserves only the two-line guess state (118 px) from 700 px", () => {
    expect(CONTROLS_ROW_CLASS).not.toMatch(/(^|\s)(min-\[\d+px\]:)?h-\[\d+px\]/);
    expect(CONTROLS_ROW_CLASS).toContain("min-[700px]:min-h-[118px]");
    expect(CONTROLS_ROW_CLASS).not.toMatch(/218|176/);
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
