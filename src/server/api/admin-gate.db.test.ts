import { randomUUID } from "node:crypto";
import { routeContract } from "@repo/shared/contract";
import { and, eq } from "drizzle-orm";
import { afterEach, describe, expect, it, vi } from "vitest";

const SUPER_ADMIN_ID = vi.hoisted(() => {
  const id = "5a5a5a5a-5a5a-4a5a-8a5a-5a5a5a5a5a5a";
  vi.stubEnv("SUPER_ADMIN_USER_IDS", id);
  return id;
});

import type { SessionUser } from "~/server/auth";
import { ADMIN_SESSION_MS } from "~/server/auth/admin";
import { db } from "~/server/db";
import { adminAllowlist, adminAudit } from "~/server/db/schema";
import { appRouter } from "./root";
import { aal2Session, callerAs, grantStaffForTest } from "./test-session";

afterEach(() => {
  vi.useRealTimers();
});

type Caller = ReturnType<typeof callerAs>;
type Procedure = (input?: unknown) => Promise<unknown>;

const adminPaths = [
  ...new Set([
    ...Object.keys(routeContract).filter((path) => path.startsWith("admin.")),
    ...Object.keys(appRouter._def.procedures).filter((path) => path.startsWith("admin.")),
  ]),
].sort();
const gatedPaths = adminPaths.filter((path) => path !== "admin.whoami");
const superAdminPaths = Object.entries(routeContract)
  .filter(([, spec]) => spec.level === "superAdmin")
  .map(([path]) => path);

const procedureOf = (caller: Caller, path: string): Procedure => {
  let node: unknown = caller;
  for (const part of path.split(".")) node = (node as Record<string, unknown>)[part];
  return node as Procedure;
};

const errorOf = (caller: Caller, path: string) =>
  procedureOf(
    caller,
    path,
  )({}).then(
    () => null,
    (error: unknown) => error as { code?: string; message?: string },
  );

const guest = (id: string): SessionUser => ({
  id,
  linked: false,
  provider: null,
  aal: "aal1",
  totpAt: null,
});
const linked = (id: string): SessionUser => ({
  id,
  linked: true,
  provider: "google",
  aal: "aal1",
  totpAt: null,
});

async function staffAtAal1(): Promise<SessionUser> {
  const id = randomUUID();
  await grantStaffForTest(id);
  return linked(id);
}

const expectNotFound = async (caller: Caller, path: string) => {
  const error = await errorOf(caller, path);
  expect(error, path).toMatchObject({
    code: "NOT_FOUND",
    message: `No procedure found on path "${path}"`,
  });
};

describe("admin gate over routeContract", () => {
  it("the router has every admin route of the contract and no other", () => {
    const built = Object.keys(appRouter._def.procedures).filter((path) =>
      path.startsWith("admin."),
    );
    expect(built.sort()).toEqual(adminPaths);
    expect(adminPaths).toContain("admin.whoami");
  });

  it.each(gatedPaths)(
    "%s: signed out, guest, linked non-admin and AAL1 Staff get NOT_FOUND",
    async (path) => {
      const callers = [
        callerAs(null),
        callerAs(guest(randomUUID())),
        callerAs(linked(randomUUID())),
        callerAs(await staffAtAal1()),
      ];
      for (const caller of callers) await expectNotFound(caller, path);
    },
  );

  it.each(gatedPaths)("%s: a listed guest id gets NOT_FOUND", async (path) => {
    const id = randomUUID();
    await grantStaffForTest(id);
    await expectNotFound(callerAs({ ...aal2Session(id), linked: false }), path);
  });

  it.each(superAdminPaths)("%s: Staff at AAL2 gets NOT_FOUND", async (path) => {
    const staff = aal2Session(randomUUID());
    await grantStaffForTest(staff.id);
    await expectNotFound(callerAs(staff), path);
  });

  it.each(gatedPaths)("%s: Staff past the admin session gets NOT_FOUND", async (path) => {
    const staff = aal2Session(randomUUID(), ADMIN_SESSION_MS + 1);
    await grantStaffForTest(staff.id);
    await expectNotFound(callerAs(staff), path);
  });

  it("Staff at AAL2 gets past the gate of every admin route but the super-admin ones", async () => {
    const staff = aal2Session(randomUUID());
    await grantStaffForTest(staff.id);
    const caller = callerAs(staff);
    for (const path of adminPaths.filter((p) => !superAdminPaths.includes(p))) {
      const error = await errorOf(caller, path);
      expect(error?.code, path).not.toBe("NOT_FOUND");
    }
  });

  it("the env super-admin gets past the gate of the super-admin routes", async () => {
    const caller = callerAs(aal2Session(SUPER_ADMIN_ID));
    for (const path of superAdminPaths) {
      const error = await errorOf(caller, path);
      expect(error?.code, path).not.toBe("NOT_FOUND");
    }
  });

  it("a revoked Staff gets NOT_FOUND on the next call", async () => {
    const staff = aal2Session(randomUUID());
    await grantStaffForTest(staff.id);
    const caller = callerAs(staff);
    await expect(caller.admin.reviewReports()).resolves.toMatchObject({
      items: expect.any(Array),
    });
    await db.delete(adminAllowlist).where(eq(adminAllowlist.userId, staff.id));
    await expectNotFound(caller, "admin.reviewReports");
  });

  const deniedRows = (userId: string) =>
    db
      .select()
      .from(adminAudit)
      .where(and(eq(adminAudit.actorId, userId), eq(adminAudit.action, "access.denied")));

  it("audits a refusal only for a listed user: step_up for AAL1 Staff, not_super_admin for Staff", async () => {
    const atAal1 = await staffAtAal1();
    await expectNotFound(callerAs(atAal1), "admin.reviewReports");
    expect(await deniedRows(atAal1.id)).toMatchObject([
      { result: "denied", targetId: "admin.reviewReports", detail: { reason: "step_up" } },
    ]);

    const staff = aal2Session(randomUUID());
    await grantStaffForTest(staff.id);
    const [superPath = ""] = superAdminPaths;
    await expectNotFound(callerAs(staff), superPath);
    expect(await deniedRows(staff.id)).toMatchObject([
      { result: "denied", targetId: superPath, detail: { reason: "not_super_admin" } },
    ]);
  });

  it("writes no audit row for a signed-out caller, a guest or a linked non-admin", async () => {
    const guestUser = guest(randomUUID());
    const user = linked(randomUUID());
    await expectNotFound(callerAs(null), "admin.reviewReports");
    await expectNotFound(callerAs(guestUser), "admin.reviewReports");
    await expectNotFound(callerAs(user), "admin.reviewReports");
    expect(await deniedRows(guestUser.id)).toEqual([]);
    expect(await deniedRows(user.id)).toEqual([]);
  });

  it("stops auditing a user's refused probes once they pass 120 a minute", async () => {
    vi.useFakeTimers({ now: new Date(), toFake: ["Date"] }); // keep the burst in one rate-limit window
    const atAal1 = await staffAtAal1();
    const caller = callerAs(atAal1);
    for (let call = 0; call < 125; call++) await expectNotFound(caller, "admin.reviewReports");
    expect(await deniedRows(atAal1.id)).toHaveLength(120);
  });

  it("limits admin routes to 60 a minute per user", async () => {
    vi.useFakeTimers({ now: new Date(), toFake: ["Date"] }); // keep the burst in one rate-limit window
    const staff = aal2Session(randomUUID());
    await grantStaffForTest(staff.id);
    const caller = callerAs(staff);
    for (let call = 0; call < 60; call++) await caller.admin.whoami();
    await expect(caller.admin.reviewReports()).rejects.toMatchObject({
      code: "TOO_MANY_REQUESTS",
    });
  });
});

describe("admin.whoami", () => {
  it("answers only { step: verify } to a Listed_User below AAL2", async () => {
    await expect(callerAs(await staffAtAal1()).admin.whoami()).resolves.toEqual({
      step: "verify",
    });
  });

  it("answers verify once the admin session has ended", async () => {
    const staff = aal2Session(randomUUID(), ADMIN_SESSION_MS + 1);
    await grantStaffForTest(staff.id);
    await expect(callerAs(staff).admin.whoami()).resolves.toEqual({ step: "verify" });
  });

  it("answers ready with the role to Staff and the env super-admin", async () => {
    const staff = aal2Session(randomUUID());
    await grantStaffForTest(staff.id);
    await expect(callerAs(staff).admin.whoami()).resolves.toEqual({
      step: "ready",
      role: "staff",
    });
    await expect(callerAs(aal2Session(SUPER_ADMIN_ID)).admin.whoami()).resolves.toEqual({
      step: "ready",
      role: "super_admin",
    });
  });

  it("gives no role to the env super-admin id on an anonymous session", async () => {
    await expectNotFound(callerAs(guest(SUPER_ADMIN_ID)), "admin.whoami");
  });

  it("answers NOT_FOUND to signed out, guest and linked non-admin callers", async () => {
    for (const session of [null, guest(randomUUID()), linked(randomUUID())]) {
      await expectNotFound(callerAs(session), "admin.whoami");
    }
  });
});
