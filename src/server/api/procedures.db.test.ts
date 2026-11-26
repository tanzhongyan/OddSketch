import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { describe, expect, it, vi } from "vitest";
import type { SessionUser } from "~/server/auth";
import { db } from "~/server/db";
import { players } from "~/server/db/schema";
import { callerAs } from "./test-session";
import { adminProcedure, createTRPCRouter, linkedProcedure, protectedProcedure } from "./trpc";

const guest = (id: string): SessionUser => ({ id, role: "user", linked: false, provider: null });
const linked = (id: string): SessionUser => ({
  id,
  role: "user",
  linked: true,
  provider: "google",
});
const admin = (id: string): SessionUser => ({
  id,
  role: "admin",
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

  it("linked: a guest is FORBIDDEN with 'Link your account to do this'", async () => {
    await expect(callerAs(guest(randomUUID()), router).linkedRoute()).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: "Link your account to do this",
    });
  });

  it("linked: a linked user passes", async () => {
    await expect(callerAs(linked(randomUUID()), router).linkedRoute()).resolves.toBe("ok");
  });

  it("admin: no session is UNAUTHORIZED, guest and linked non-admin are FORBIDDEN", async () => {
    await expect(callerAs(null, router).adminRoute()).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    });
    // A guest gets the link message, not the admin message: linking comes first.
    await expect(callerAs(guest(randomUUID()), router).adminRoute()).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: "Link your account to do this",
    });
    await expect(callerAs(linked(randomUUID()), router).adminRoute()).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: "Admin access required",
    });
  });

  it("admin: a linked admin passes", async () => {
    await expect(callerAs(admin(randomUUID()), router).adminRoute()).resolves.toBe("ok");
  });

  it("the route body does not run when a guard rejects", async () => {
    body.mockClear();
    await expect(callerAs(null, router).protectedRoute()).rejects.toBeDefined();
    await expect(callerAs(guest(randomUUID()), router).linkedRoute()).rejects.toBeDefined();
    await expect(callerAs(linked(randomUUID()), router).adminRoute()).rejects.toBeDefined();
    expect(body).not.toHaveBeenCalled();
  });
});
