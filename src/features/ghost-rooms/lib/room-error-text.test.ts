import { describe, expect, it } from "vitest";
import { roomErrorText } from "./room-error-text";

describe("roomErrorText", () => {
  it.each(["cannot_start", "pool_too_small"])("uses the generic start message for %s", (code) => {
    expect(roomErrorText(code)).toBe("Something went wrong starting the room. Try again.");
  });
  it("falls back to the generic start message for an unknown code", () => {
    expect(roomErrorText("brand_new_code")).toBe(
      "Something went wrong starting the room. Try again.",
    );
  });
  it("keeps the other known messages", () => {
    expect(roomErrorText("not_host")).toBe("Only the host can do that.");
  });
});
