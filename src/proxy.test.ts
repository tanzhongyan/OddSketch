import fc from "fast-check";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { ADMIN_COOKIE, signAdminCookie } from "~/server/auth/admin-cookie-token";
import { isOwnerRoute, proxy } from "./proxy";

const now = Date.now();
const userId = "11111111-1111-4111-8111-111111111111";
const cookieFor = (role: "staff" | "super_admin", expiresAtMs = now + 3_600_000) =>
  `${ADMIN_COOKIE}=${signAdminCookie({ userId, totpAtMs: now, expiresAtMs, role })}`;

const request = (path: string, cookie?: string, requestId?: string) =>
  new NextRequest(`http://localhost${path}`, {
    headers: {
      ...(cookie ? { cookie } : {}),
      ...(requestId ? { "x-request-id": requestId } : {}),
    },
  });

const notFoundRewrite = (response: Response) =>
  response.headers.get("x-middleware-rewrite")?.endsWith("/__admin_not_found") === true;

// The owner roots are written out here, independent of the implementation.
const OWNER_ROOTS = ["/admin/staff", "/admin/audit", "/admin/payments", "/admin/flags"];

/** Percent-encodes every character of a string, so `staff` becomes `%73%74%61%66%66`. */
const encodeEveryChar = (text: string) =>
  [...text].map((char) => `%${char.charCodeAt(0).toString(16).padStart(2, "0")}`).join("");

describe("isOwnerRoute", () => {
  it.each([
    "/admin/staff",
    "/admin/audit",
    "/admin/payments",
    "/admin/flags",
    "/admin/staff/x",
    "/admin/payments/2026/11",
  ])("treats %s as an owner route", (path) => {
    expect(isOwnerRoute(path)).toBe(true);
  });

  it.each(["/admin", "/admin/staffing", "/admin/flagsx", "/staff", "/admin/users", "/"])(
    "does not treat %s as an owner route",
    (path) => {
      expect(isOwnerRoute(path)).toBe(false);
    },
  );

  it.each([
    "/admin/%73taff",
    "/admin/%61udit",
    "/admin/pay%6dents",
    "/admin//staff",
    "/admin/staff%2Fx",
    "/admin/%E0%A4%A",
  ])("treats the encoded or malformed path %s as an owner route", (path) => {
    expect(isOwnerRoute(path)).toBe(true);
  });
});

describe("proxy owner gate", () => {
  it("answers 404 on an owner route with no cookie, with the request id", () => {
    const response = proxy(request("/admin/payments"));
    expect(response.status).toBe(404);
    expect(notFoundRewrite(response)).toBe(true);
    expect(response.headers.get("x-request-id")).toBeTruthy();
  });

  it("answers 404 on an owner route for a Staff cookie", () => {
    const response = proxy(request("/admin/staff", cookieFor("staff")));
    expect(response.status).toBe(404);
    expect(notFoundRewrite(response)).toBe(true);
  });

  it("answers 404 on an owner route for an expired super_admin cookie", () => {
    const response = proxy(request("/admin/audit", cookieFor("super_admin", now - 1000)));
    expect(response.status).toBe(404);
    expect(notFoundRewrite(response)).toBe(true);
  });

  it.each(["/admin/%73taff", "/admin//staff", "/admin/staff%2Fx", "/admin/%E0%A4%A"])(
    "answers 404 to Staff on the encoded or malformed path %s",
    (path) => {
      const response = proxy(request(path, cookieFor("staff")));
      expect(response.status).toBe(404);
      expect(notFoundRewrite(response)).toBe(true);
    },
  );

  it("carries the incoming request id into the rewritten request", () => {
    const response = proxy(request("/admin/staff", cookieFor("staff"), "req-123"));
    expect(response.headers.get("x-request-id")).toBe("req-123");
    expect(response.headers.get("x-middleware-request-x-request-id")).toBe("req-123");
  });

  it("lets a super_admin cookie through to an owner route, with the request id", () => {
    const response = proxy(request("/admin/flags", cookieFor("super_admin")));
    expect(response.status).toBe(200);
    expect(notFoundRewrite(response)).toBe(false);
    expect(response.headers.get("x-request-id")).toBeTruthy();
  });

  it("leaves non-owner admin pages to the admin layout", () => {
    const response = proxy(request("/admin/users"));
    expect(response.status).toBe(200);
    expect(notFoundRewrite(response)).toBe(false);
  });

  it("does not gate a path that only starts like an owner route", () => {
    const response = proxy(request("/admin/staffing"));
    expect(notFoundRewrite(response)).toBe(false);
  });
});

describe("owner route properties", () => {
  it("P3: a root, with any run of percent-encoded chars or repeated slashes, is an owner route", () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...OWNER_ROOTS),
        fc.boolean(),
        fc.integer({ min: 1, max: 3 }),
        (root, encodeRoot, slashes) => {
          const [, admin, segment] = root.split("/");
          const encodedSegment = encodeRoot ? encodeEveryChar(segment ?? "") : segment;
          const path = `/${admin}${"/".repeat(slashes)}${encodedSegment}`;
          expect(isOwnerRoute(path)).toBe(true);
        },
      ),
    );
  });

  it("P3: a root with extra letters and no slash after it is not an owner route", () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...OWNER_ROOTS),
        fc.stringMatching(/^[a-z]{1,6}$/),
        (root, suffix) => {
          expect(isOwnerRoute(`${root}${suffix}`)).toBe(false);
        },
      ),
    );
  });

  it("P4: Staff gets 404 on every owner root written with encoded chars, double slashes or both", () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...OWNER_ROOTS),
        fc.boolean(),
        fc.boolean(),
        fc.string({ minLength: 0, maxLength: 8 }),
        (root, encodeRoot, doubleSlash, tail) => {
          const [, admin, segment] = root.split("/");
          const encodedSegment = encodeRoot ? encodeEveryChar(segment ?? "") : segment;
          const path = `/${admin}${doubleSlash ? "//" : "/"}${encodedSegment}/${encodeURIComponent(tail)}`;
          const response = proxy(request(path, cookieFor("staff")));
          expect(response.status).toBe(404);
          expect(notFoundRewrite(response)).toBe(true);
          expect(response.headers.get("x-request-id")).toBeTruthy();
        },
      ),
    );
  });
});
