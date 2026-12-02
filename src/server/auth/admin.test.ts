import { describe, expect, it } from "vitest";
import type { Db } from "~/server/db";
import { ADMIN_SESSION_MS, adminStep, resolveAdminAccess } from "./admin";
import type { SessionUser } from "./index";

const now = Date.parse("2026-12-01T12:00:00.000Z");
const session = (
  aal: SessionUser["aal"],
  totpAt: number | null,
  overrides: Partial<SessionUser> = {},
): SessionUser => ({
  id: "u1",
  linked: true,
  provider: "google",
  aal,
  totpAt,
  ...overrides,
});

function stubAllowlistDb(row: { factorResetAt: Date | null } | undefined): Db {
  return {
    select: () => ({
      from: () => ({
        where: () => ({
          limit: async () => (row ? [row] : []),
        }),
      }),
    }),
  } as unknown as Db;
}

describe("adminStep", () => {
  it("is verify at AAL1, even with a recent TOTP time", () => {
    expect(adminStep(session("aal1", now - 1000), now)).toBe("verify");
  });

  it("is verify at AAL2 without a TOTP time", () => {
    expect(adminStep(session("aal2", null), now)).toBe("verify");
  });

  it("is ready at AAL2 inside the window", () => {
    expect(adminStep(session("aal2", now - ADMIN_SESSION_MS + 1), now)).toBe("ready");
  });

  it("is verify once the window has ended", () => {
    expect(adminStep(session("aal2", now - ADMIN_SESSION_MS), now)).toBe("verify");
    expect(adminStep(session("aal2", now - ADMIN_SESSION_MS - 1), now)).toBe("verify");
  });

  it("lasts 8 hours", () => {
    expect(ADMIN_SESSION_MS).toBe(8 * 60 * 60 * 1000);
  });
});

describe("resolveAdminAccess", () => {
  it("returns null for unauthenticated, guest, or unlisted users", async () => {
    const emptyDb = stubAllowlistDb(undefined);
    expect(await resolveAdminAccess(emptyDb, null, now)).toBeNull();
    expect(
      await resolveAdminAccess(emptyDb, session("aal2", now - 1000, { linked: false }), now),
    ).toBeNull();
    expect(await resolveAdminAccess(emptyDb, session("aal2", now - 1000), now)).toBeNull();
  });

  it("drops Staff back to verify when factorResetAt is at or after totpAt", async () => {
    const totpAt = now - 60_000;
    const resetAtEqual = stubAllowlistDb({ factorResetAt: new Date(totpAt) });
    expect(await resolveAdminAccess(resetAtEqual, session("aal2", totpAt), now)).toEqual({
      role: "staff",
      step: "verify",
    });

    const resetAfter = stubAllowlistDb({ factorResetAt: new Date(totpAt + 5000) });
    expect(await resolveAdminAccess(resetAfter, session("aal2", totpAt), now)).toEqual({
      role: "staff",
      step: "verify",
    });
  });

  it("returns ready for Staff verified after factorResetAt or without a reset", async () => {
    const totpAt = now - 60_000;
    const resetBefore = stubAllowlistDb({ factorResetAt: new Date(totpAt - 1) });
    expect(await resolveAdminAccess(resetBefore, session("aal2", totpAt), now)).toEqual({
      role: "staff",
      step: "ready",
    });

    const noReset = stubAllowlistDb({ factorResetAt: null });
    expect(await resolveAdminAccess(noReset, session("aal2", totpAt), now)).toEqual({
      role: "staff",
      step: "ready",
    });
    expect(await resolveAdminAccess(noReset, session("aal1", totpAt), now)).toEqual({
      role: "staff",
      step: "verify",
    });
  });
});
