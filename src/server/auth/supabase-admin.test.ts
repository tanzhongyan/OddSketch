import { beforeEach, describe, expect, it, vi } from "vitest";

const env = vi.hoisted(() => ({
  NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321" as string | undefined,
  SUPABASE_SERVICE_ROLE_KEY: "service-key" as string | undefined,
}));
vi.mock("~/shared/config/env", () => ({ env }));

const admin = vi.hoisted(() => ({
  getUserById: vi.fn(),
  deleteUser: vi.fn(),
  updateUserById: vi.fn(),
  mfa: { listFactors: vi.fn(), deleteFactor: vi.fn() },
}));
const createClient = vi.hoisted(() => vi.fn(() => ({ auth: { admin } })));
vi.mock("@supabase/supabase-js", () => ({ createClient }));

import { deleteAuthUser, deleteTotpFactors, getAuthUser, setUserBan } from "./supabase-admin";

const notFound = { status: 404, message: "User not found" };

beforeEach(() => {
  vi.clearAllMocks();
  env.NEXT_PUBLIC_SUPABASE_URL = "http://127.0.0.1:54321";
  env.SUPABASE_SERVICE_ROLE_KEY = "service-key";
  admin.mfa.listFactors.mockReset();
  admin.mfa.deleteFactor.mockReset();
});

describe("admin client setup", () => {
  it("refuses to run without the service role key", async () => {
    env.SUPABASE_SERVICE_ROLE_KEY = undefined;
    await expect(deleteAuthUser("u1")).rejects.toThrow(
      "Supabase admin calls need SUPABASE_SERVICE_ROLE_KEY",
    );
    expect(admin.deleteUser).not.toHaveBeenCalled();
  });

  it("refuses to run without the Supabase URL", async () => {
    env.NEXT_PUBLIC_SUPABASE_URL = undefined;
    await expect(setUserBan("u1", true)).rejects.toThrow(
      "Supabase admin calls need SUPABASE_SERVICE_ROLE_KEY",
    );
  });

  it("creates the client with the service key and no session persistence", async () => {
    admin.deleteUser.mockResolvedValue({ error: null });
    await deleteAuthUser("u1");
    expect(createClient).toHaveBeenCalledWith("http://127.0.0.1:54321", "service-key", {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  });
});

describe("getAuthUser", () => {
  it("returns the id, anonymity and email of a guest without an email", async () => {
    admin.getUserById.mockResolvedValue({
      data: { user: { id: "g1", is_anonymous: true } },
      error: null,
    });
    await expect(getAuthUser("g1")).resolves.toEqual({ id: "g1", anonymous: true, email: null });
    expect(admin.getUserById).toHaveBeenCalledWith("g1");
  });

  it("reads a linked account as not anonymous, with its email", async () => {
    admin.getUserById.mockResolvedValue({
      data: { user: { id: "p1", is_anonymous: false, email: "kim@example.com" } },
      error: null,
    });
    await expect(getAuthUser("p1")).resolves.toEqual({
      id: "p1",
      anonymous: false,
      email: "kim@example.com",
    });
  });

  it("treats a user without an is_anonymous flag as not anonymous", async () => {
    admin.getUserById.mockResolvedValue({ data: { user: { id: "p2" } }, error: null });
    await expect(getAuthUser("p2")).resolves.toMatchObject({ anonymous: false });
  });

  it("returns null for a 404 from Supabase", async () => {
    admin.getUserById.mockResolvedValue({ data: { user: null }, error: notFound });
    await expect(getAuthUser("gone")).resolves.toBeNull();
  });

  it("returns null when Supabase answers with no error and no user", async () => {
    admin.getUserById.mockResolvedValue({ data: { user: null }, error: null });
    await expect(getAuthUser("gone")).resolves.toBeNull();
  });

  it("throws on any other Supabase error", async () => {
    admin.getUserById.mockResolvedValue({
      data: { user: null },
      error: { status: 500, message: "boom" },
    });
    await expect(getAuthUser("u1")).rejects.toThrow("Supabase getUserById failed: boom");
  });
});

describe("deleteTotpFactors", () => {
  it("deletes only the TOTP factors of the user and returns how many went", async () => {
    admin.mfa.listFactors.mockResolvedValue({
      data: {
        factors: [
          { id: "f1", factor_type: "totp" },
          { id: "f2", factor_type: "phone" },
          { id: "f3", factor_type: "totp" },
        ],
      },
      error: null,
    });
    admin.mfa.deleteFactor.mockResolvedValue({ error: null });

    await expect(deleteTotpFactors("u1")).resolves.toBe(2);
    expect(admin.mfa.listFactors).toHaveBeenCalledWith({ userId: "u1" });
    expect(admin.mfa.deleteFactor.mock.calls).toEqual([
      [{ id: "f1", userId: "u1" }],
      [{ id: "f3", userId: "u1" }],
    ]);
  });

  it("returns zero and deletes nothing when the user has no TOTP factor", async () => {
    admin.mfa.listFactors.mockResolvedValue({
      data: { factors: [{ id: "f2", factor_type: "phone" }] },
      error: null,
    });
    await expect(deleteTotpFactors("u1")).resolves.toBe(0);
    expect(admin.mfa.deleteFactor).not.toHaveBeenCalled();
  });

  it("throws when listing the factors fails", async () => {
    admin.mfa.listFactors.mockResolvedValue({ data: null, error: { message: "list down" } });
    await expect(deleteTotpFactors("u1")).rejects.toThrow("Supabase listFactors failed: list down");
  });

  it("throws when a factor delete fails", async () => {
    admin.mfa.listFactors.mockResolvedValue({
      data: { factors: [{ id: "f1", factor_type: "totp" }] },
      error: null,
    });
    admin.mfa.deleteFactor.mockResolvedValue({ error: { message: "delete down" } });
    await expect(deleteTotpFactors("u1")).rejects.toThrow(
      "Supabase deleteFactor failed: delete down",
    );
  });
});

describe("deleteAuthUser", () => {
  it("deletes the user by id", async () => {
    admin.deleteUser.mockResolvedValue({ error: null });
    await expect(deleteAuthUser("g1")).resolves.toBeUndefined();
    expect(admin.deleteUser).toHaveBeenCalledWith("g1");
  });

  it("counts a user already gone (404) as deleted", async () => {
    admin.deleteUser.mockResolvedValue({ error: notFound });
    await expect(deleteAuthUser("g1")).resolves.toBeUndefined();
  });

  it("throws on any other error", async () => {
    admin.deleteUser.mockResolvedValue({ error: { status: 500, message: "down" } });
    await expect(deleteAuthUser("g1")).rejects.toThrow("Supabase deleteUser failed: down");
  });
});

describe("setUserBan", () => {
  it("bans with a 100-year duration", async () => {
    admin.updateUserById.mockResolvedValue({ error: null });
    await setUserBan("u1", true);
    expect(admin.updateUserById).toHaveBeenCalledWith("u1", { ban_duration: "876000h" });
  });

  it("unbans with ban_duration none", async () => {
    admin.updateUserById.mockResolvedValue({ error: null });
    await setUserBan("u1", false);
    expect(admin.updateUserById).toHaveBeenCalledWith("u1", { ban_duration: "none" });
  });

  it("throws when Supabase refuses the change", async () => {
    admin.updateUserById.mockResolvedValue({ error: { message: "nope" } });
    await expect(setUserBan("u1", true)).rejects.toThrow(
      "Supabase updateUserById ban failed: nope",
    );
  });
});
