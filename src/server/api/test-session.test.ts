import { describe, expect, it, vi } from "vitest";
import { callerAs } from "./test-session";

vi.mock("~/server/auth/players", () => ({ ensurePlayer: async () => {} }));

import { createTRPCRouter, publicProcedure } from "./trpc";

const validFeedback = { kind: "idea" as const, body: "hello", page: "/" };
const session = (id: string) => ({
  id,
  linked: true,
  provider: null,
  aal: "aal1" as const,
  totpAt: null,
});

describe("callerAs", () => {
  it("callerAs(null) is rejected as UNAUTHORIZED by a protected route", async () => {
    const caller = callerAs(null);
    await expect(caller.feedback.submit(validFeedback)).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    });
  });

  it("callerAs(session) passes the session guard", async () => {
    const caller = callerAs(session("u-test-1"));
    const outcome = await caller.feedback.submit(validFeedback).catch((error: unknown) => error);
    expect(outcome).not.toMatchObject({ code: "UNAUTHORIZED" });
  });

  it("callerAs(session, router) calls a router built in the test", async () => {
    const router = createTRPCRouter({
      ping: publicProcedure.query(({ ctx }) => ({ owner: ctx.ownerId })),
    });
    const caller = callerAs(session("u-test-2"), router);
    await expect(caller.ping()).resolves.toEqual({ owner: "u-test-2" });
  });
});
