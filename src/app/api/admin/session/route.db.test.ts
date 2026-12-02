import { randomUUID } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import type { SessionUser } from "~/server/auth";

const current = vi.hoisted(() => ({ session: null as SessionUser | null }));
vi.mock("~/server/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("~/server/auth")>()),
  getServerSession: async () => current.session,
}));

import { aal2Session, grantStaffForTest } from "~/server/api/test-session";
import { ADMIN_SESSION_MS } from "~/server/auth/admin";
import { ADMIN_COOKIE, readAdminCookie } from "~/server/auth/admin-cookie";
import { DELETE as unknownDelete, POST as unknownPost } from "../../[...path]/route";
import { DELETE, POST } from "./route";

const post = () => POST(new Request("http://localhost/api/admin/session", { method: "POST" }));

const cookieValue = (response: Response) => {
  const header = response.headers.get("set-cookie") ?? "";
  return header.split(";")[0]?.slice(ADMIN_COOKIE.length + 1) ?? "";
};

describe("POST /api/admin/session", () => {
  it("sets the admin cookie for Staff at AAL2 and answers 204", async () => {
    const staff = aal2Session(randomUUID(), 60_000);
    await grantStaffForTest(staff.id);
    current.session = staff;
    const response = await post();
    expect(response.status).toBe(204);
    const value = cookieValue(response);
    const read = readAdminCookie({ get: () => ({ value }) });
    expect(read).toEqual({
      userId: staff.id,
      totpAtMs: staff.totpAt,
      expiresAtMs: (staff.totpAt ?? 0) + ADMIN_SESSION_MS,
      role: "staff",
    });
  });

  it("answers the unknown-route 404 to a signed-out caller, a non-admin and AAL1 Staff", async () => {
    const unknown = await unknownPost();
    const unknownBody = await unknown.text();
    const staffId = randomUUID();
    await grantStaffForTest(staffId);
    const sessions: (SessionUser | null)[] = [
      null,
      aal2Session(randomUUID()),
      { ...aal2Session(staffId), aal: "aal1" },
      aal2Session(staffId, ADMIN_SESSION_MS + 1),
    ];
    for (const session of sessions) {
      current.session = session;
      const response = await post();
      expect(response.status).toBe(404);
      expect(await response.text()).toBe(unknownBody);
      expect(response.headers.get("set-cookie")).toBeNull();
    }
  });
});

describe("DELETE /api/admin/session", () => {
  it("clears the cookie and answers 204", async () => {
    const response = DELETE();
    expect(response.status).toBe(204);
    expect(response.headers.get("set-cookie")).toContain("Max-Age=0");
  });

  it("an unknown API route answers 404 for every method", async () => {
    expect(unknownDelete().status).toBe(404);
  });
});
