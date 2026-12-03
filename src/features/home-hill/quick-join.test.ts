import type { LobbyCard } from "@repo/shared/contract";
import { describe, expect, it } from "vitest";
import { quickJoinHref } from "./quick-join";

const FALLBACK = "/rooms";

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

describe("quickJoinHref", () => {
  it("falls back when there are no rooms", () => {
    expect(quickJoinHref([], FALLBACK)).toBe(FALLBACK);
  });

  it("falls back when every room is full or mid-match", () => {
    const rooms = [room("AAAA", 8), room("BBBB", 3, { phase: "playing" })];
    expect(quickJoinHref(rooms, FALLBACK)).toBe(FALLBACK);
  });

  it("joins the open room with the most players", () => {
    const rooms = [room("AAAA", 2), room("BBBB", 5), room("CCCC", 7, { phase: "playing" })];
    expect(quickJoinHref(rooms, FALLBACK)).toBe("/rooms/BBBB");
  });

  it("reads the full list, not only the 3 houses shown", () => {
    const rooms = [
      room("AAAA", 8),
      room("BBBB", 8),
      room("CCCC", 8),
      room("DDDD", 8),
      room("EEEE", 1),
    ];
    expect(quickJoinHref(rooms, FALLBACK)).toBe("/rooms/EEEE");
  });
});
