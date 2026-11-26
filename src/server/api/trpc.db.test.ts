import { randomUUID } from "node:crypto";
import { TRPCError } from "@trpc/server";
import { describe, expect, it } from "vitest";
import { appRouter } from "~/server/api/root";
import { createTRPCContext } from "~/server/api/trpc";
import { callerAs } from "./test-session";

const member = { id: randomUUID(), role: "user" as const, linked: true, provider: null };
const admin = { id: randomUUID(), role: "admin" as const, linked: true, provider: null };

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

  it("rejects non-admin users on adminProcedure and permits admins", async () => {
    await expect(callerAs(member).feedback.listAll()).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(callerAs(admin).feedback.listAll()).resolves.toBeInstanceOf(Array);
  });

  it("propagates requestId into createTRPCContext", async () => {
    const ctx = await createTRPCContext({
      headers: new Headers({ "x-request-id": "req-trace-42" }),
    });
    expect(ctx.requestId).toBe("req-trace-42");
    expect(new TRPCError({ code: "BAD_REQUEST" }).code).toBe("BAD_REQUEST");
  });
});
