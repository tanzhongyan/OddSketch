import { describe, expect, it } from "vitest";
import { PUBLIC_ROOMS_MAX, ROOM_NAMES, roomNameSchema } from "./index";

const BRANDS = /nintendo|microsoft|krillion|pokemon|mario|xbox|zelda|halo/i;

describe("ROOM_NAMES", () => {
  it("holds at least 40 distinct names, at least twice the public room cap", () => {
    expect(ROOM_NAMES.length).toBeGreaterThanOrEqual(40);
    expect(ROOM_NAMES.length).toBeGreaterThanOrEqual(2 * PUBLIC_ROOMS_MAX);
    expect(new Set(ROOM_NAMES).size).toBe(ROOM_NAMES.length);
  });

  it.each(ROOM_NAMES)("%s parses as a Room_Name and names no brand", (name) => {
    expect(roomNameSchema.safeParse(name).success).toBe(true);
    expect(name.length).toBeLessThanOrEqual(18);
    expect(name).not.toMatch(BRANDS);
  });
});
