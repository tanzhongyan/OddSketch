import { routeFixtures } from "@repo/shared/contract";
import { describe, expect, it } from "vitest";
import { normalizeRoomCode, roomCardState } from "./rooms-view";

describe("admin rooms helpers", () => {
  it("normalizes room codes to 4 uppercase letters", () => {
    expect(normalizeRoomCode("ab12cd!")).toBe("ABCD");
    expect(normalizeRoomCode("xy")).toBe("XY");
  });

  it("derives open, full, and mid-match room states", () => {
    const base = routeFixtures["admin.rooms.list"][0];
    if (!base) throw new Error("Expected room fixture");
    expect(roomCardState(base)).toBe("open");
    expect(roomCardState({ ...base, playerCount: base.maxPlayers })).toBe("full");
    expect(roomCardState({ ...base, phase: "playing" })).toBe("mid-match");
  });
});
