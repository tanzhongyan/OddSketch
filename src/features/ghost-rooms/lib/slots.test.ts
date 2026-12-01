import type { UserId } from "@repo/shared/contract";
import { describe, expect, it } from "vitest";
import type { RoomPresence } from "../schemas/messages";
import { rankInRoom, shouldLeaveFullRoom } from "./slots";

describe("slots", () => {
  it("rank 0 is the earliest joiner", () => {
    const presence: Record<UserId, Pick<RoomPresence, "joinedAt">> = {
      p2: { joinedAt: 200 },
      p1: { joinedAt: 100 },
      p3: { joinedAt: 300 },
    };

    expect(rankInRoom(presence, "p1")).toBe(0);
    expect(rankInRoom(presence, "p2")).toBe(1);
    expect(rankInRoom(presence, "p3")).toBe(2);
  });

  it("the 9th joiner in an 8-player room must leave and the first 8 stay", () => {
    const presence: Record<UserId, Pick<RoomPresence, "joinedAt">> = {
      p1: { joinedAt: 10 },
      p2: { joinedAt: 20 },
      p3: { joinedAt: 30 },
      p4: { joinedAt: 40 },
      p5: { joinedAt: 50 },
      p6: { joinedAt: 60 },
      p7: { joinedAt: 70 },
      p8: { joinedAt: 80 },
      p9: { joinedAt: 90 },
    };

    for (let i = 1; i <= 8; i++) {
      expect(shouldLeaveFullRoom(presence, `p${i}`, 8)).toBe(false);
    }
    expect(shouldLeaveFullRoom(presence, "p9", 8)).toBe(true);
  });
});
