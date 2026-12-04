import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Claims, SessionUser } from "~/server/auth";

const verify = vi.hoisted(() => vi.fn());
vi.mock("~/server/auth/verify", () => ({ verifyAccessToken: verify }));

const deleteAuthUser = vi.hoisted(() => vi.fn());
vi.mock("~/server/auth/supabase-admin", () => ({ deleteAuthUser }));

import { seedCatalogue } from "~/features/cosmetics/server";
import { balanceOf, earnPoints } from "~/features/points";
import { callerAs } from "~/server/api/test-session";
import { db } from "~/server/db";
import { players } from "~/server/db/schema";

const linkedSession = (id: string): SessionUser => ({
  id,
  linked: true,
  provider: "google",
  aal: "aal1",
  totpAt: null,
});

const guestSession = (id: string): SessionUser => ({
  id,
  linked: false,
  provider: null,
  aal: "aal1",
  totpAt: null,
});

/** A guest player row with points, and the token that verify maps to it. */
async function newGuest(points: number): Promise<{ id: string; token: string }> {
  const id = randomUUID();
  await db.insert(players).values({ id, handle: "Guest" });
  await db.transaction((tx) =>
    earnPoints(tx, { playerId: id, amount: points, reason: "daily", refKey: randomUUID() }),
  );
  return { id, token: `guest-${id}` };
}

beforeAll(async () => {
  await seedCatalogue(db);
});

beforeEach(() => {
  vi.clearAllMocks();
  deleteAuthUser.mockResolvedValue(undefined);
  verify.mockImplementation(
    async (token: string): Promise<Claims | null> =>
      token.startsWith("guest-") ? { sub: token.slice("guest-".length), is_anonymous: true } : null,
  );
});

describe("account.mergeGuest", () => {
  it("refuses a signed-out caller as unauthorized", async () => {
    await expect(
      callerAs(null).account.mergeGuest({ guestToken: "guest-x" }),
    ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    expect(deleteAuthUser).not.toHaveBeenCalled();
  });

  it("refuses a guest caller with the link_required app code", async () => {
    const caller = callerAs(guestSession(randomUUID()));
    await expect(caller.account.mergeGuest({ guestToken: "guest-x" })).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: "Link your account to do this",
    });
    expect(deleteAuthUser).not.toHaveBeenCalled();
  });

  it("moves a guest's points to the linked caller and deletes the guest user", async () => {
    const player = randomUUID();
    const guest = await newGuest(120);
    const result = await callerAs(linkedSession(player)).account.mergeGuest({
      guestToken: guest.token,
    });
    expect(result).toEqual({ merged: true, points: 120, items: 0 });
    expect(await balanceOf(db, player)).toBe(120);
    expect(await balanceOf(db, guest.id)).toBe(0);
    expect(deleteAuthUser).toHaveBeenCalledWith(guest.id);
  });

  it("refuses a token that does not verify as a guest, and deletes nothing", async () => {
    const player = randomUUID();
    await expect(
      callerAs(linkedSession(player)).account.mergeGuest({ guestToken: "not-a-guest" }),
    ).rejects.toMatchObject({
      code: "BAD_REQUEST",
      message: "That guest session cannot be merged",
    });
    expect(deleteAuthUser).not.toHaveBeenCalled();
    expect(await balanceOf(db, player)).toBe(0);
  });

  it("still returns the merge when the guest delete throws a non-Error value", async () => {
    const player = randomUUID();
    const guest = await newGuest(7);
    deleteAuthUser.mockRejectedValueOnce("supabase down");
    await expect(
      callerAs(linkedSession(player)).account.mergeGuest({ guestToken: guest.token }),
    ).resolves.toEqual({ merged: true, points: 7, items: 0 });
    expect(await balanceOf(db, player)).toBe(7);
  });

  it("still returns the merge when the guest user delete fails, and leaves the guest merged", async () => {
    const player = randomUUID();
    const guest = await newGuest(40);
    deleteAuthUser.mockRejectedValueOnce(new Error("supabase down"));
    const result = await callerAs(linkedSession(player)).account.mergeGuest({
      guestToken: guest.token,
    });
    expect(result).toEqual({ merged: true, points: 40, items: 0 });
    const [row] = await db.select().from(players).where(eq(players.id, guest.id));
    expect(row?.mergedInto).toBe(player);
  });
});
