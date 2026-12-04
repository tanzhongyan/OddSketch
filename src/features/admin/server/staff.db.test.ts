import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

const SUPER_ADMIN_ID = vi.hoisted(() => {
  const id = "6b6b6b6b-6b6b-4b6b-8b6b-6b6b6b6b6b6b";
  vi.stubEnv("SUPER_ADMIN_USER_IDS", id);
  return id;
});

const authAdmin = vi.hoisted(() => ({
  users: new Map<string, { anonymous: boolean }>(),
  deleteTotpFactors: vi.fn(async (_userId: string) => 1),
}));
vi.mock("~/server/auth/supabase-admin", () => ({
  getAuthUser: async (id: string) => {
    const user = authAdmin.users.get(id);
    return user ? { id, ...user } : null;
  },
  deleteTotpFactors: authAdmin.deleteTotpFactors,
}));

import { aal2Session, callerAs, grantStaffForTest } from "~/server/api/test-session";
import { ADMIN_SESSION_MS } from "~/server/auth/admin";
import { ADMIN_COOKIE, requireAdmin, signAdminCookie } from "~/server/auth/admin-cookie";
import { db } from "~/server/db";
import { adminAllowlist, adminAudit } from "~/server/db/schema";

const superAdmin = () => callerAs(aal2Session(SUPER_ADMIN_ID));

const linkedUser = () => {
  const id = randomUUID();
  authAdmin.users.set(id, { anonymous: false });
  return id;
};

const auditOf = (targetId: string, action: string) =>
  db
    .select()
    .from(adminAudit)
    .where(and(eq(adminAudit.targetId, targetId), eq(adminAudit.action, action)));

const allowlistRow = (userId: string) =>
  db.select().from(adminAllowlist).where(eq(adminAllowlist.userId, userId));

beforeEach(() => {
  authAdmin.deleteTotpFactors.mockReset();
  authAdmin.deleteTotpFactors.mockResolvedValue(1);
});

describe("admin.staff", () => {
  it("grant adds an allowlist row and an audit row", async () => {
    const target = linkedUser();
    const row = await superAdmin().admin.staff.grant({ userId: target });
    expect(row).toMatchObject({ userId: target, grantedBy: SUPER_ADMIN_ID });
    expect(await allowlistRow(target)).toHaveLength(1);
    const audit = await auditOf(target, "staff.grant");
    expect(audit).toHaveLength(1);
    expect(audit[0]).toMatchObject({ actorId: SUPER_ADMIN_ID, actorRole: "super_admin" });
  });

  it("a repeated grant changes nothing and returns the existing row", async () => {
    const target = linkedUser();
    const first = await superAdmin().admin.staff.grant({ userId: target });
    const second = await superAdmin().admin.staff.grant({ userId: target });
    expect(second).toEqual(first);
    expect(await auditOf(target, "staff.grant")).toHaveLength(1);
  });

  it("refuses an unknown, anonymous or super-admin target and writes nothing", async () => {
    const unknown = randomUUID();
    const anonymous = randomUUID();
    authAdmin.users.set(anonymous, { anonymous: true });
    authAdmin.users.set(SUPER_ADMIN_ID, { anonymous: false });
    for (const userId of [unknown, anonymous, SUPER_ADMIN_ID]) {
      await expect(superAdmin().admin.staff.grant({ userId })).rejects.toMatchObject({
        code: "BAD_REQUEST",
      });
      expect(await allowlistRow(userId)).toHaveLength(0);
      expect(await auditOf(userId, "staff.grant")).toHaveLength(0);
    }
  });

  it("revoke deletes the row with an audit row, and the revoked Staff gets NOT_FOUND", async () => {
    const target = linkedUser();
    await superAdmin().admin.staff.grant({ userId: target });
    const staffCaller = callerAs(aal2Session(target));
    await expect(staffCaller.admin.whoami()).resolves.toEqual({ step: "ready", role: "staff" });
    await expect(superAdmin().admin.staff.revoke({ userId: target })).resolves.toEqual({
      ok: true,
    });
    expect(await allowlistRow(target)).toHaveLength(0);
    expect(await auditOf(target, "staff.revoke")).toHaveLength(1);
    await expect(staffCaller.admin.reviewReports()).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("list returns the env super-admins and the staff rows", async () => {
    const target = linkedUser();
    await superAdmin().admin.staff.grant({ userId: target });
    const list = await superAdmin().admin.staff.list();
    expect(list.superAdmins).toEqual([SUPER_ADMIN_ID]);
    expect(list.staff.some((row) => row.userId === target)).toBe(true);
  });

  it("resetFactor deletes the TOTP factors and audits the result", async () => {
    const target = linkedUser();
    await grantStaffForTest(target);
    await expect(superAdmin().admin.staff.resetFactor({ userId: target })).resolves.toEqual({
      ok: true,
    });
    expect(authAdmin.deleteTotpFactors).toHaveBeenCalledWith(target);
    const audit = await auditOf(target, "staff.reset_factor");
    expect(audit[0]).toMatchObject({ result: "ok", detail: { removed: 1 } });
  });

  it("a factor reset ends every console cookie signed before it", async () => {
    const target = linkedUser();
    await grantStaffForTest(target);
    const cookieAt = (totpAtMs: number) => {
      const value = signAdminCookie({
        userId: target,
        totpAtMs,
        expiresAtMs: totpAtMs + ADMIN_SESSION_MS,
        role: "staff",
      });
      return { get: (name: string) => (name === ADMIN_COOKIE ? { value } : undefined) };
    };
    const before = cookieAt(Date.now() - 60_000);
    await expect(requireAdmin(before)).resolves.toEqual({ userId: target, role: "staff" });

    await superAdmin().admin.staff.resetFactor({ userId: target });

    await expect(requireAdmin(before)).rejects.toThrow();
    await expect(callerAs(aal2Session(target, 60_000)).admin.whoami()).resolves.toEqual({
      step: "verify",
    });
    await expect(
      callerAs(aal2Session(target, 60_000)).admin.requests.list({}),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });

    const after = cookieAt(Date.now() + 1000);
    await expect(requireAdmin(after)).resolves.toEqual({ userId: target, role: "staff" });
    await expect(callerAs(aal2Session(target, -1000)).admin.whoami()).resolves.toEqual({
      step: "ready",
      role: "staff",
    });
  });

  it("a failed factor reset is audited as error", async () => {
    const target = linkedUser();
    await grantStaffForTest(target);
    authAdmin.deleteTotpFactors.mockRejectedValue(new Error("network down"));
    await expect(superAdmin().admin.staff.resetFactor({ userId: target })).rejects.toMatchObject({
      code: "INTERNAL_SERVER_ERROR",
    });
    const audit = await auditOf(target, "staff.reset_factor");
    expect(audit[0]).toMatchObject({ result: "error" });
  });

  it("resetFactor refuses a user who is not staff", async () => {
    await expect(
      superAdmin().admin.staff.resetFactor({ userId: linkedUser() }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(authAdmin.deleteTotpFactors).not.toHaveBeenCalled();
  });
});

describe("admin.staff edge cases", () => {
  it("revoking a user who is not staff returns ok and writes no audit row", async () => {
    const stranger = linkedUser();
    await expect(superAdmin().admin.staff.revoke({ userId: stranger })).resolves.toEqual({
      ok: true,
    });
    expect(await auditOf(stranger, "staff.revoke")).toHaveLength(0);
    expect(await allowlistRow(stranger)).toHaveLength(0);
  });

  it("two grants submitted at the same time give one row and one audit row", async () => {
    const target = linkedUser();
    const [a, b] = await Promise.all([
      superAdmin().admin.staff.grant({ userId: target }),
      superAdmin().admin.staff.grant({ userId: target }),
    ]);
    expect(a).toEqual(b);
    expect(await allowlistRow(target)).toHaveLength(1);
    expect(await auditOf(target, "staff.grant")).toHaveLength(1);
  });
});
