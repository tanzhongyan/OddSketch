import { describe, expect, it } from "vitest";
import { callerAs } from "./test-session";
import { createTRPCRouter, publicProcedure } from "./trpc";

const validFeedback = { kind: "idea" as const, body: "hello", page: "/" };

describe("callerAs", () => {
  it("callerAs(null) is rejected as UNAUTHORIZED by a protected route", async () => {
    const caller = callerAs(null);
    await expect(caller.feedback.submit(validFeedback)).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    });
  });

  it("callerAs(session) passes the session guard", async () => {
    const caller = callerAs({ id: "u-test-1", role: "user" });
    const result = caller.feedback.submit(validFeedback).catch((error: unknown) => error);
    const outcome = await result;
    expect(outcome).not.toMatchObject({ code: "UNAUTHORIZED" });
  });

  it("callerAs(session, router) calls a router built in the test", async () => {
    const router = createTRPCRouter({
      ping: publicProcedure.query(({ ctx }) => ({ owner: ctx.ownerId })),
    });
    const caller = callerAs({ id: "u-test-2", role: "user" }, router);
    await expect(caller.ping()).resolves.toEqual({ owner: "u-test-2" });
  });
});
