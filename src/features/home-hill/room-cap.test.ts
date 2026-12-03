import type { LobbyCard } from "@repo/shared/contract";
import { describe, expect, it } from "vitest";
import { HOME_ROOMS_SHOWN, homeRoomCap } from "./room-cap";

function room(code: string, playerCount: number, overrides: Partial<LobbyCard> = {}): LobbyCard {
  return {
    code,
    name: `Room ${code}`,
    hostHandle: "Host",
    playerCount,
    maxPlayers: 8,
    poolSize: 4,
    phase: "lobby",
    ...overrides,
  };
}

function rooms(n: number): LobbyCard[] {
  return Array.from({ length: n }, (_, i) => room(`R${String(i).padStart(2, "0")}`, (i % 7) + 1));
}

describe("homeRoomCap", () => {
  it("shows at most 6 houses", () => {
    expect(HOME_ROOMS_SHOWN).toBe(6);
  });

  it.each([
    [0, 0],
    [6, 0],
    [7, 1],
    [20, 14],
  ])("with %i live rooms, counts %i more", (live, more) => {
    const cap = homeRoomCap(rooms(live));
    expect(cap.shown).toHaveLength(Math.min(live, 6));
    expect(cap.more).toBe(more);
  });

  it("shows the first 6 rooms in sortRoomCards order", () => {
    const list = [
      room("LOW1", 1),
      room("TOP1", 7),
      room("MID1", 4),
      room("MID2", 4),
      room("MID3", 3),
      room("MID4", 3),
      room("MID5", 2),
      room("MID6", 2),
    ];
    const cap = homeRoomCap(list);
    expect(cap.shown.map((r) => r.code)).toEqual(["TOP1", "MID1", "MID2", "MID3", "MID4", "MID5"]);
    expect(cap.more).toBe(2);
  });
});
