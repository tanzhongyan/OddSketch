import { createHmac } from "node:crypto";
import fc from "fast-check";
import { describe, expect, it, vi } from "vitest";

// The token module must never reach the database client: Proxy imports it.
vi.mock("~/server/db", () => {
  throw new Error("admin-cookie-token must not import the database");
});

import { ADMIN_COOKIE, readAdminCookie, signAdminCookie } from "./admin-cookie-token";

const secret = "s".repeat(32);
const now = Date.parse("2026-12-01T12:00:00.000Z");
const userId = "11111111-1111-4111-8111-111111111111";
const store = (value?: string) => ({
  get: (name: string) => (name === ADMIN_COOKIE && value !== undefined ? { value } : undefined),
});
const base = {
  userId,
  totpAtMs: now - 1000,
  expiresAtMs: now + 1000,
  role: "super_admin" as const,
};

/** Signs an arbitrary payload string the way the cookie does, to craft legacy or malformed cookies. */
const signRaw = (payloadText: string, key = secret) => {
  const payload = Buffer.from(payloadText).toString("base64url");
  const signature = createHmac("sha256", key).update(payload).digest("base64url");
  return `${payload}.${signature}`;
};

describe("admin cookie token", () => {
  it("round-trips role", () => {
    const value = signAdminCookie(base, secret);
    expect(readAdminCookie(store(value), now, secret)).toEqual(base);
    const staff = signAdminCookie({ ...base, role: "staff" }, secret);
    expect(readAdminCookie(store(staff), now, secret)?.role).toBe("staff");
  });

  it("old 3-field cookie reads as null", () => {
    const legacy = signRaw(`${userId}.${now - 1000}.${now + 1000}`);
    expect(readAdminCookie(store(legacy), now, secret)).toBeNull();
  });

  it("unknown role reads as null", () => {
    const value = signRaw(`${userId}.${now - 1000}.${now + 1000}.admin`);
    expect(readAdminCookie(store(value), now, secret)).toBeNull();
  });

  it("5 fields reads as null", () => {
    const value = signRaw(`${userId}.${now - 1000}.${now + 1000}.staff.extra`);
    expect(readAdminCookie(store(value), now, secret)).toBeNull();
  });

  it("expired reads as null", () => {
    const value = signAdminCookie({ ...base, expiresAtMs: now }, secret);
    expect(readAdminCookie(store(value), now, secret)).toBeNull();
  });

  it("tampered signature reads as null", () => {
    const value = signAdminCookie(base, secret);
    const [payload, signature] = value.split(".");
    expect(readAdminCookie(store(`${payload}.${signature}x`), now, secret)).toBeNull();
  });
});

describe("admin cookie token properties", () => {
  const roleArb = fc.constantFrom("staff" as const, "super_admin" as const);

  it("P1: read(sign(c)) equals c for any unexpired cookie", () => {
    fc.assert(
      fc.property(
        fc.uuid(),
        fc.integer({ min: 0, max: now }),
        fc.integer({ min: now + 1, max: now + 86_400_000 }),
        roleArb,
        (id, totpAtMs, expiresAtMs, role) => {
          const cookie = { userId: id, totpAtMs, expiresAtMs, role };
          expect(readAdminCookie(store(signAdminCookie(cookie, secret)), now, secret)).toEqual(
            cookie,
          );
        },
      ),
    );
  });

  it("P2: any single-character change reads as null", () => {
    const value = signAdminCookie(base, secret);
    fc.assert(
      fc.property(fc.integer({ min: 0, max: value.length - 1 }), (index) => {
        const original = value.charAt(index);
        const replacement = original === "A" ? "B" : "A";
        const changed = `${value.slice(0, index)}${replacement}${value.slice(index + 1)}`;
        expect(readAdminCookie(store(changed), now, secret)).toBeNull();
      }),
    );
  });

  it("P2: an expiry at or before now reads as null", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: now }), (expiresAtMs) => {
        const value = signAdminCookie({ ...base, expiresAtMs }, secret);
        expect(readAdminCookie(store(value), now, secret)).toBeNull();
      }),
    );
  });
});
