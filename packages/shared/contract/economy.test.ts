import { describe, expect, it } from "vitest";
import {
  DAILY_POINTS_CAP,
  POWERUP_DAILY_USES_MAX,
  POWERUP_HELD_MAX,
  ROOM_POINTS_DAILY_MAX,
  ROOM_POINTS_RATE,
  ROOM_WIN_BONUS,
  VOTE_POINTS,
  VOTE_POINTS_DAILY_MAX,
} from "./index";

describe("economy constants", () => {
  it("pins every value", () => {
    expect({
      DAILY_POINTS_CAP,
      ROOM_POINTS_RATE,
      ROOM_WIN_BONUS,
      ROOM_POINTS_DAILY_MAX,
      VOTE_POINTS,
      VOTE_POINTS_DAILY_MAX,
      POWERUP_DAILY_USES_MAX,
      POWERUP_HELD_MAX,
    }).toEqual({
      DAILY_POINTS_CAP: 1000,
      ROOM_POINTS_RATE: 10,
      ROOM_WIN_BONUS: 25,
      ROOM_POINTS_DAILY_MAX: 300,
      VOTE_POINTS: 2,
      VOTE_POINTS_DAILY_MAX: 40,
      POWERUP_DAILY_USES_MAX: 3,
      POWERUP_HELD_MAX: 10,
    });
  });

  it("keeps the room and vote caps below the daily cap", () => {
    expect(ROOM_POINTS_DAILY_MAX).toBeLessThan(DAILY_POINTS_CAP);
    expect(VOTE_POINTS_DAILY_MAX).toBeLessThan(DAILY_POINTS_CAP);
  });
});
