import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("~/server/db", () => ({ db: {} }));
const roleOfUser = vi.hoisted(() => vi.fn());
vi.mock("./admin", () => ({ roleOfUser }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));

import {
  ADMIN_COOKIE,
  adminCookieHeader,
  clearAdminCookieHeader,
  readAdminCookie,
  requireAdmin,
  requireSuperAdmin,
  signAdminCookie,
} from "./admin-cookie";

const secret = "s".repeat(32);
const now = Date.parse("2026-12-01T12:00:00.000Z");
const userId = "11111111-1111-4111-8111-111111111111";
const store = (value?: string) => ({
  get: (name: string) => (name === ADMIN_COOKIE && value !== undefined ? { value } : undefined),
});

describe("admin cookie", () => {
  it("reads back what it signed", () => {
    const value = signAdminCookie(
      { userId, totpAtMs: now - 1000, expiresAtMs: now + 1000, role: "super_admin" },
      secret,
    );
    expect(readAdminCookie(store(value), now, secret)).toEqual({
      userId,
      totpAtMs: now - 1000,
      expiresAtMs: now + 1000,
      role: "super_admin",
    });
  });

  it("carries only the user id, the TOTP time, the expiry and the role", () => {
    const value = signAdminCookie(
      { userId, totpAtMs: now - 1000, expiresAtMs: now + 1000, role: "staff" },
      secret,
    );
    const [payload] = value.split(".");
    expect(Buffer.from(payload ?? "", "base64url").toString()).toBe(
      `${userId}.${now - 1000}.${now + 1000}.staff`,
    );
  });

  it("refuses a tampered payload or signature", () => {
    const value = signAdminCookie(
      { userId, totpAtMs: now - 1000, expiresAtMs: now + 1000, role: "staff" },
      secret,
    );
    const [payload, signature] = value.split(".");
    const other = Buffer.from(
      `22222222-2222-4222-8222-222222222222.${now - 1000}.${now + 1000}.staff`,
    ).toString("base64url");
    expect(readAdminCookie(store(`${other}.${signature}`), now, secret)).toBeNull();
    expect(readAdminCookie(store(`${payload}.${signature}x`), now, secret)).toBeNull();
    expect(readAdminCookie(store(`${payload}.${signature}.x`), now, secret)).toBeNull();
  });

  it("refuses a cookie signed with another secret", () => {
    const value = signAdminCookie(
      { userId, totpAtMs: now - 1000, expiresAtMs: now + 1000, role: "staff" },
      "t".repeat(32),
    );
    expect(readAdminCookie(store(value), now, secret)).toBeNull();
  });

  it("refuses an expired cookie and a missing one", () => {
    const value = signAdminCookie(
      { userId, totpAtMs: now - 1000, expiresAtMs: now, role: "staff" },
      secret,
    );
    expect(readAdminCookie(store(value), now, secret)).toBeNull();
    expect(readAdminCookie(store(), now, secret)).toBeNull();
    expect(readAdminCookie(store("garbage"), now, secret)).toBeNull();
  });

  it("sets HttpOnly, Secure, SameSite=Strict and Path=/ and ends with the admin session", () => {
    const header = adminCookieHeader(
      { userId, totpAtMs: now, expiresAtMs: now + 3_600_000, role: "staff" },
      now,
    );
    expect(header.startsWith(`${ADMIN_COOKIE}=`)).toBe(true);
    for (const part of ["Path=/", "Max-Age=3600", "HttpOnly", "Secure", "SameSite=Strict"]) {
      expect(header).toContain(part);
    }
    expect(clearAdminCookieHeader).toContain("Max-Age=0");
  });
});

describe("requireAdmin and requireSuperAdmin", () => {
  const cookieAt = (role: "staff" | "super_admin", expiresInMs = 3_600_000) =>
    signAdminCookie({ userId, totpAtMs: now - 1000, expiresAtMs: now + expiresInMs, role });
  const cookieStore = (value?: string) => ({
    get: (name: string) => (name === ADMIN_COOKIE && value !== undefined ? { value } : undefined),
  });

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(now);
    roleOfUser.mockReset();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("refuses with a 404 when there is no admin cookie and does not look the role up", async () => {
    await expect(requireAdmin(cookieStore())).rejects.toThrow("NEXT_NOT_FOUND");
    expect(roleOfUser).not.toHaveBeenCalled();
  });

  it("refuses with a 404 when the cookie is valid but the user has no admin role", async () => {
    roleOfUser.mockResolvedValue(null);
    await expect(requireAdmin(cookieStore(cookieAt("staff")))).rejects.toThrow("NEXT_NOT_FOUND");
    expect(roleOfUser).toHaveBeenCalledWith({}, userId, now - 1000);
  });

  it("refuses with a 404 for an expired cookie", async () => {
    roleOfUser.mockResolvedValue("staff");
    await expect(requireAdmin(cookieStore(cookieAt("staff", 0)))).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("returns the user id and the role of a Staff admin", async () => {
    roleOfUser.mockResolvedValue("staff");
    await expect(requireAdmin(cookieStore(cookieAt("staff")))).resolves.toEqual({
      userId,
      role: "staff",
    });
  });

  it("refuses Staff on a super-admin page with a 404", async () => {
    roleOfUser.mockResolvedValue("staff");
    await expect(requireSuperAdmin(cookieStore(cookieAt("staff")))).rejects.toThrow(
      "NEXT_NOT_FOUND",
    );
  });

  it("returns the user id for a super admin", async () => {
    roleOfUser.mockResolvedValue("super_admin");
    await expect(requireSuperAdmin(cookieStore(cookieAt("super_admin")))).resolves.toEqual({
      userId,
    });
  });
});
