import { describe, expect, it } from "vitest";
import { HANDLE_MAX_CHARS } from "../room-state";
import { cleanRoomHandle, handleTaken, uniqueRoomHandle } from "./room-handle";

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

describe("uniqueRoomHandle", () => {
  it("keeps a free name and numbers a taken one, ignoring case", () => {
    expect(uniqueRoomHandle("Ada", ["Bo"])).toBe("Ada");
    expect(uniqueRoomHandle("Ada", ["ADA", "ada 2"])).toBe("Ada 3");
    expect(handleTaken("bo", ["Ada", "BO"])).toBe(true);
  });

  it("cuts a long name so the number still fits, without splitting a character", () => {
    const long = `${"y".repeat(HANDLE_MAX_CHARS - 2)}\u{1F383}`;
    const unique = uniqueRoomHandle(long, [long]);
    expect(unique).toBe(`${"y".repeat(HANDLE_MAX_CHARS - 2)} 2`);
    expect(unique.length).toBeLessThanOrEqual(HANDLE_MAX_CHARS);
  });
});
