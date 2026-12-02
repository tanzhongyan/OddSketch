import fc from "fast-check";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { ADMIN_COOKIE, signAdminCookie } from "~/server/auth/admin-cookie-token";
import { isOwnerRoute, proxy } from "./proxy";

const now = Date.now();
const userId = "11111111-1111-4111-8111-111111111111";
const cookieFor = (role: "staff" | "super_admin", expiresAtMs = now + 3_600_000) =>
  `${ADMIN_COOKIE}=${signAdminCookie({ userId, totpAtMs: now, expiresAtMs, role })}`;

const request = (path: string, cookie?: string) =>
  new NextRequest(`http://localhost${path}`, {
    headers: cookie ? { cookie } : {},
  });

const notFoundRewrite = (response: Response) =>
  response.headers.get("x-middleware-rewrite")?.endsWith("/__admin_not_found") === true;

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
  const roots = ["/admin/staff", "/admin/audit", "/admin/payments", "/admin/flags"];

  it("P3: isOwnerRoute is true exactly for a root or a root followed by a slash", () => {
    fc.assert(
      fc.property(fc.string(), (path) => {
        const expected = roots.some((root) => path === root || path.startsWith(`${root}/`));
        expect(isOwnerRoute(path)).toBe(expected);
      }),
    );
  });

  it("P4: any owner route with a missing, invalid or Staff cookie answers 404 with the request id", () => {
    const cookies = fc.oneof(
      fc.constant(undefined),
      fc.string().map((value) => `${ADMIN_COOKIE}=${value}`),
      fc.constant(cookieFor("staff")),
    );
    fc.assert(
      fc.property(fc.constantFrom(...roots), fc.string(), cookies, (root, tail, cookie) => {
        const response = proxy(request(`${root}/${encodeURIComponent(tail)}`, cookie));
        expect(response.status).toBe(404);
        expect(notFoundRewrite(response)).toBe(true);
        expect(response.headers.get("x-request-id")).toBeTruthy();
      }),
    );
  });
});
