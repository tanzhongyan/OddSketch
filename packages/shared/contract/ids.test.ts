import { describe, expect, it } from "vitest";
import { dateSchema, roomCodeSchema, userIdSchema } from "./index";

describe("contract ids", () => {
  it("accepts four capital letters as a room code", () => {
    expect(roomCodeSchema.safeParse("GHST").success).toBe(true);
    expect(roomCodeSchema.safeParse("ghst").success).toBe(false);
    expect(roomCodeSchema.safeParse("GHOST").success).toBe(false);
  });

  it("accepts only real calendar dates", () => {
    expect(dateSchema.safeParse("2026-10-31").success).toBe(true);
    expect(dateSchema.safeParse("2026-02-30").success).toBe(false);
    expect(dateSchema.safeParse("31-10-2026").success).toBe(false);
  });

  it("accepts a Supabase user id", () => {
    expect(userIdSchema.safeParse("5f0c1c2e-8a1b-4c3d-9e4f-0a1b2c3d4e5f").success).toBe(true);
    expect(userIdSchema.safeParse("guest").success).toBe(false);
  });
});
