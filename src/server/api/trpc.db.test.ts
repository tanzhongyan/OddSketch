import { randomUUID } from "node:crypto";
import { TRPCError } from "@trpc/server";
import { describe, expect, it } from "vitest";
import { appRouter } from "~/server/api/root";
import { createTRPCContext } from "~/server/api/trpc";
import { aal2Session, callerAs, grantStaffForTest } from "./test-session";

const member = {
  id: randomUUID(),
  linked: true,
  provider: null,
  aal: "aal1" as const,
  totpAt: null,
};

describe("identity and RBAC are fail-closed", () => {
  it("rejects a request with no session with UNAUTHORIZED", async () => {
    await expect(callerAs(null).feedback.listMine()).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    });
  });

  it("ignores an x-user-id header and rejects with UNAUTHORIZED", async () => {
    const ctx = await createTRPCContext({ headers: new Headers({ "x-user-id": "alice" }) });
    const caller = appRouter.createCaller(ctx);
    await expect(caller.feedback.listMine()).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });

  it("accepts a resolved session", async () => {
    await expect(callerAs({ ...member, id: randomUUID() }).feedback.listMine()).resolves.toEqual(
      [],
    );
  });

  it("answers NOT_FOUND to non-admins on adminProcedure and permits Staff at AAL2", async () => {
    await expect(callerAs(member).admin.reviewReports()).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    const staff = aal2Session(randomUUID());
    await grantStaffForTest(staff.id);
    await expect(callerAs(staff).admin.reviewReports()).resolves.toMatchObject({
      items: expect.any(Array),
    });
  });

  it("propagates requestId into createTRPCContext", async () => {
    const ctx = await createTRPCContext({
      headers: new Headers({ "x-request-id": "req-trace-42" }),
    });
    expect(ctx.requestId).toBe("req-trace-42");
    expect(new TRPCError({ code: "BAD_REQUEST" }).code).toBe("BAD_REQUEST");
  });
});
