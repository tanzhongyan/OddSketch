import { describe, expect, it } from "vitest";
import { parseRoomCode } from "./room-code";

describe("parseRoomCode", () => {
  it("accepts four letters in either case and returns them upper-cased", () => {
    expect(parseRoomCode("GHST")).toBe("GHST");
    expect(parseRoomCode("ghst")).toBe("GHST");
  });

  it.each(["", "GHOST", "GH1T", "<b>"])("rejects %j", (raw) => {
    expect(parseRoomCode(raw)).toBeNull();
  });
});
