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
      linked: true,
      provider: "google",
      aal: "aal1",
      totpAt: null,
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
      linked: false,
      provider: null,
      aal: "aal1",
      totpAt: null,
    });
  });

  it("copies aal and the newest totp time from verified claims", async () => {
    const { getServerSession } = await load();
    verify.mockResolvedValue({
      sub: "u1",
      is_anonymous: false,
      aal: "aal2",
      amr: [
        { method: "oauth", timestamp: 1_700_000_000 },
        { method: "totp", timestamp: 1_700_000_100 },
        { method: "totp", timestamp: 1_700_000_050 },
      ],
    });
    await expect(
      getServerSession(new Headers({ authorization: "Bearer t" })),
    ).resolves.toMatchObject({ aal: "aal2", totpAt: 1_700_000_100_000 });
  });

  it("reads aal1 and no totp time when the claims have none", async () => {
    const { getServerSession } = await load();
    verify.mockResolvedValue({ sub: "u1", is_anonymous: false, aal: "weird", amr: "x" });
    await expect(
      getServerSession(new Headers({ authorization: "Bearer t" })),
    ).resolves.toMatchObject({ aal: "aal1", totpAt: null });
  });

  it("ignores any role in the claims", async () => {
    const { getServerSession } = await load();
    verify.mockResolvedValue({
      sub: "u1",
      is_anonymous: false,
      role: "admin",
      app_metadata: { providers: ["google"], role: "super_admin" },
      user_metadata: { role: "admin" },
    });
    const session = await getServerSession(new Headers({ authorization: "Bearer t" }));
    expect(session).not.toHaveProperty("role");
  });

  it("P4: claims map to exactly the linked flag", async () => {
    const { sessionFromClaims } = await load();
    fc.assert(
      fc.property(fc.string(), fc.constantFrom(true, false, undefined), (sub, isAnonymous) => {
        const session = sessionFromClaims({ sub, is_anonymous: isAnonymous });
        expect(session.linked).toBe(isAnonymous === false);
        expect(Object.keys(session).sort()).toEqual(["aal", "id", "linked", "provider", "totpAt"]);
      }),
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
