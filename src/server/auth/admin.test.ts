import { describe, expect, it } from "vitest";
import { ADMIN_SESSION_MS, adminStep } from "./admin";
import type { SessionUser } from "./index";

const now = Date.parse("2026-12-01T12:00:00.000Z");
const session = (aal: SessionUser["aal"], totpAt: number | null): SessionUser => ({
  id: "u1",
  linked: true,
  provider: "google",
  aal,
  totpAt,
});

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
