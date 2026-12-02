import { describe, expect, it } from "vitest";
import { roomErrorText } from "./room-error-text";

describe("roomErrorText", () => {
  it("explains a pool that is too small for the players", () => {
    expect(roomErrorText("pool_too_small")).toBe("Not enough players to start yet.");
  });
  it("uses the generic start message for cannot_start", () => {
    expect(roomErrorText("cannot_start")).toBe(
      "Something went wrong starting the room. Try again.",
    );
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
