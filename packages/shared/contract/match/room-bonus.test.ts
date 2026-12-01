import { describe, expect, it } from "vitest";
import { ANSWER_POINTS, roomBonus, TIER_ROOM_BONUS } from "./room-bonus";

describe("roomBonus", () => {
  it("pays the six tier bonuses on top of 100 base points", () => {
    expect(ANSWER_POINTS).toBe(100);
    expect(([1, 2, 3, 4, 5, 6] as const).map(roomBonus)).toEqual([0, 40, 80, 120, 160, 200]);
    expect(Object.values(TIER_ROOM_BONUS)).toEqual([0, 40, 80, 120, 160, 200]);
  });
});
