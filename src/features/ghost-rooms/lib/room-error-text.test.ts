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
  it.each(["invalid_name", "name_taken", "rename_too_soon", "rename_locked"])(
    "says a refused %s rename left the old room name",
    (code) => {
      expect(roomErrorText(code)).toMatch(/still shows your old one\.$/);
    },
  );
});
