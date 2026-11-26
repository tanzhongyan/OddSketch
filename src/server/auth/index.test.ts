import fc from "fast-check";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const verify = vi.hoisted(() => vi.fn());
vi.mock("./verify", () => ({ verifyAccessToken: verify }));

describe("auth session boundary", () => {
  const load = async (overrides: Record<string, string> = {}) => {
    vi.resetModules();
    for (const [key, value] of Object.entries(overrides)) {
      vi.stubEnv(key, value);
    }
    return import("./index");
  };

  beforeEach(() => {
    verify.mockReset();
    verify.mockResolvedValue(null);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("ignores x-user-id and x-user-role", async () => {
    const { getServerSession } = await load();
    await expect(
      getServerSession(new Headers({ "x-user-id": "alice", "x-user-role": "admin" })),
    ).resolves.toBeNull();
    expect(verify).not.toHaveBeenCalled();
  });

  it.each(["", "Bearer ", "bearer x", "Basic x", "x".repeat(100_000)])(
    "returns null for authorization %j",
    async (header) => {
      const { getServerSession } = await load();
      await expect(getServerSession(new Headers({ authorization: header }))).resolves.toBeNull();
    },
  );

  it("returns null when the verifier returns null or a claim without sub", async () => {
    const { getServerSession } = await load();
    await expect(getServerSession(new Headers({ authorization: "Bearer t" }))).resolves.toBeNull();
    verify.mockResolvedValue({ is_anonymous: false });
    await expect(getServerSession(new Headers({ authorization: "Bearer t" }))).resolves.toBeNull();
  });

  it("maps a verified linked token with its provider", async () => {
    const { getServerSession } = await load();
    verify.mockResolvedValue({
      sub: "u1",
      is_anonymous: false,
      app_metadata: { providers: ["anonymous", "google"] },
    });
    await expect(getServerSession(new Headers({ authorization: "Bearer t" }))).resolves.toEqual({
      id: "u1",
      role: "user",
      linked: true,
      provider: "google",
    });
    expect(verify).toHaveBeenCalledWith("t");
  });

  it("maps a guest token to unlinked with no provider", async () => {
    const { getServerSession } = await load();
    verify.mockResolvedValue({
      sub: "g1",
      is_anonymous: true,
      app_metadata: { providers: ["anonymous"] },
    });
    await expect(getServerSession(new Headers({ authorization: "Bearer t" }))).resolves.toEqual({
      id: "g1",
      role: "user",
      linked: false,
      provider: null,
    });
  });

  it("grants admin only to a linked session whose id is listed", async () => {
    const { getServerSession } = await load({ ADMIN_USER_IDS: "root-user, ops-admin " });
    const linkedAdmin = { app_metadata: { providers: ["email"] } };

    verify.mockResolvedValue({ sub: "ops-admin", is_anonymous: false, ...linkedAdmin });
    await expect(
      getServerSession(new Headers({ authorization: "Bearer t" })),
    ).resolves.toMatchObject({ id: "ops-admin", role: "admin", linked: true });

    verify.mockResolvedValue({ sub: "ops-admin", is_anonymous: true });
    await expect(
      getServerSession(new Headers({ authorization: "Bearer t" })),
    ).resolves.toMatchObject({ id: "ops-admin", role: "user" });

    verify.mockResolvedValue({ sub: "ops-admin" });
    await expect(
      getServerSession(new Headers({ authorization: "Bearer t" })),
    ).resolves.toMatchObject({ id: "ops-admin", role: "user" });
  });

  it("P4: claims map to exactly the four states", async () => {
    const { sessionFromClaims } = await load();
    fc.assert(
      fc.property(
        fc.string(),
        fc.constantFrom(true, false, undefined),
        fc.uniqueArray(fc.string()),
        (sub, isAnonymous, admins) => {
          const adminIds = new Set(admins);
          const session = sessionFromClaims({ sub, is_anonymous: isAnonymous }, adminIds);
          expect(session.linked).toBe(isAnonymous === false);
          expect(session.role === "admin").toBe(isAnonymous === false && adminIds.has(sub));
        },
      ),
    );
  });

  it("P5: bad tokens never produce a session for another id", async () => {
    const { getServerSession } = await load();
    verify.mockImplementation(async (token: string) => (token === "good" ? { sub: "u1" } : null));
    // Header values are ByteStrings (8-bit characters) and cannot hold CR, LF or NUL.
    const headerChar = fc
      .integer({ min: 1, max: 255 })
      .filter((code) => code !== 10 && code !== 13);
    const headerValue = fc.array(headerChar).map((codes) => String.fromCharCode(...codes));
    await fc.assert(
      fc.asyncProperty(headerValue, async (value) => {
        const session = await getServerSession(new Headers({ authorization: value }));
        expect(session === null || session.id === "u1").toBe(true);
      }),
    );
  });
});
