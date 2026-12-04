import { describe, expect, it } from "vitest";
import { HANDLE_MAX_CHARS } from "../room-state";
import { cleanRoomHandle } from "./room-handle";

describe("cleanRoomHandle", () => {
  it("strips control characters and trims", () => {
    expect(cleanRoomHandle("  Moody\u0000 Teapot\n ")).toBe("Moody Teapot");
  });

  it("keeps a handle of exactly the longest length", () => {
    const handle = "y".repeat(HANDLE_MAX_CHARS);
    expect(cleanRoomHandle(handle)).toBe(handle);
  });

  it.each([
    ["an empty handle", "   "],
    ["only control characters", "\u0007\u0008"],
    ["an over-long handle", "x".repeat(HANDLE_MAX_CHARS + 1)],
    ["a handle the chat filter masks", "big shit"],
  ])("refuses %s", (_name, raw) => {
    expect(cleanRoomHandle(raw)).toBeNull();
  });
});
