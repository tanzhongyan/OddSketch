import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { describe, expect, it, vi } from "vitest";
import type { SessionUser } from "~/server/auth";
import { db } from "~/server/db";
import { players } from "~/server/db/schema";
import { aal2Session, callerAs, grantStaffForTest } from "./test-session";
import { adminProcedure, createTRPCRouter, linkedProcedure, protectedProcedure } from "./trpc";

const guest = (id: string): SessionUser => ({
  id,
  linked: false,
  provider: null,
  aal: "aal1",
  totpAt: null,
});
const linked = (id: string): SessionUser => ({
  id,
  aal: "aal1",
  totpAt: null,
  linked: true,
  provider: "google",
});

const body = vi.fn(() => "ok");

const router = createTRPCRouter({
  protectedRoute: protectedProcedure.query(() => body()),
  linkedRoute: linkedProcedure.query(() => body()),
  adminRoute: adminProcedure.query(() => body()),
});

describe("procedure levels", () => {
  it("protected: no session is UNAUTHORIZED", async () => {
    await expect(callerAs(null, router).protectedRoute()).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    });
  });

  it("protected: a guest passes and gets a players row", async () => {
    const id = randomUUID();
    await expect(callerAs(guest(id), router).protectedRoute()).resolves.toBe("ok");
    const rows = await db.select().from(players).where(eq(players.id, id));
    expect(rows).toHaveLength(1);
  });

  it("protected: a guest merged into another player is UNAUTHORIZED and never reaches the route", async () => {
    const target = randomUUID();
    const merged = randomUUID();
    await db.insert(players).values([
      { id: target, handle: "Target" },
      { id: merged, handle: "Merged", mergedInto: target, mergedAt: new Date() },
    ]);
    body.mockClear();
    await expect(callerAs(guest(merged), router).protectedRoute()).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    });
    expect(body).not.toHaveBeenCalled();
  });

  it("linked: a guest is FORBIDDEN with 'Link your account to do this'", async () => {
    await expect(callerAs(guest(randomUUID()), router).linkedRoute()).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: "Link your account to do this",
    });
  });

  it("linked: a linked user passes", async () => {
    await expect(callerAs(linked(randomUUID()), router).linkedRoute()).resolves.toBe("ok");
  });

  it("admin: no session, a guest and a linked non-admin all get NOT_FOUND", async () => {
    for (const session of [null, guest(randomUUID()), linked(randomUUID())]) {
      await expect(callerAs(session, router).adminRoute()).rejects.toMatchObject({
        code: "NOT_FOUND",
      });
    }
  });

  it("admin: Staff at AAL2 passes", async () => {
    const staff = aal2Session(randomUUID());
    await grantStaffForTest(staff.id);
    await expect(callerAs(staff, router).adminRoute()).resolves.toBe("ok");
  });

  it("the route body does not run when a guard rejects", async () => {
    body.mockClear();
    await expect(callerAs(null, router).protectedRoute()).rejects.toBeDefined();
    await expect(callerAs(guest(randomUUID()), router).linkedRoute()).rejects.toBeDefined();
    await expect(callerAs(linked(randomUUID()), router).adminRoute()).rejects.toBeDefined();
    expect(body).not.toHaveBeenCalled();
  });
});
