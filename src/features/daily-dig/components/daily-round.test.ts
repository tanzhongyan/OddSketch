import { describe, expect, it } from "vitest";
import { liveMessage } from "./daily-round";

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
