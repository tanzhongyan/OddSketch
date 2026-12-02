import { randomUUID } from "node:crypto";
import { TRPCError } from "@trpc/server";
import fc from "fast-check";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SessionUser } from "~/server/auth";
import { db } from "~/server/db";
import { appError } from "./app-error";
import { limits } from "./rate-limit";
import { callerAs } from "./test-session";
import {
  createCallerFactory,
  createTRPCRouter,
  errorFormatter,
  publicProcedure,
  RateLimitError,
} from "./trpc";

const LIMITS = {
  dailySubmit: 10,
  vote: 30,
  adSubmit: 5,
  roomCreate: 10,
  roomJoin: 30,
  adView: 60,
  read: 120,
  write: 30,
  shop: 20,
  admin: 60,
} as const;

type ClassName = keyof typeof LIMITS;

const session = (id: string): SessionUser => ({
  id,
  aal: "aal1",
  totpAt: null,
  linked: true,
  provider: null,
});

/** A throwaway route guarded by one class, so the test can call it as any caller. */
const routerFor = (name: ClassName) => {
  const body = vi.fn(() => "ok");
  const router = createTRPCRouter({
    route: publicProcedure.use(limits[name]).query(() => body()),
  });
  return { router, body };
};

const refusedWithin = async (promise: Promise<unknown>) =>
  promise.then(
    () => false,
    (error: unknown) => (error as TRPCError).code === "TOO_MANY_REQUESTS",
  );

// A fixed mid-hour in the current hour, so the 24-hour purge of old counters never touches the test rows.
beforeEach(() => {
  vi.useFakeTimers({
    now: new Date(Math.ceil(Date.now() / 3_600_000) * 3_600_000 - 1_800_000),
    toFake: ["Date"],
  });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("shared rate-limit classes", () => {
  it("limit values match the spec", async () => {
    for (const name of Object.keys(LIMITS) as ClassName[]) {
      const { router } = routerFor(name);
      const caller = callerAs(session(randomUUID()), router);
      const limit = LIMITS[name];
      for (let call = 0; call < limit; call++) {
        await expect(caller.route()).resolves.toBe("ok");
      }
      await expect(refusedWithin(caller.route())).resolves.toBe(true);
    }
  });

  it("two routes of class read share one bucket", async () => {
    const caller = callerAs(
      session(randomUUID()),
      createTRPCRouter({
        first: publicProcedure.use(limits.read).query(() => "first"),
        second: publicProcedure.use(limits.read).query(() => "second"),
      }),
    );
    for (let call = 0; call < 60; call++) {
      await caller.first();
      await caller.second();
    }
    await expect(refusedWithin(caller.first())).resolves.toBe(true);
    await expect(refusedWithin(caller.second())).resolves.toBe(true);
  });

  it("a second caller is unaffected", async () => {
    const { router } = routerFor("dailySubmit");
    const busy = callerAs(session(randomUUID()), router);
    for (let call = 0; call < LIMITS.dailySubmit; call++) await busy.route();
    await expect(refusedWithin(busy.route())).resolves.toBe(true);
    await expect(callerAs(session(randomUUID()), router).route()).resolves.toBe("ok");
  });

  it("the limit runs after auth, so the key is the player id", async () => {
    const { router } = routerFor("dailySubmit");
    const headers = new Headers({
      "x-forwarded-for": `203.0.113.${1 + Math.floor(Math.random() * 250)}`,
    });
    const callerFor = (id: string) =>
      createCallerFactory(router)({
        db,
        session: session(id),
        ownerId: id,
        requestId: "test",
        headers,
      });
    for (let call = 0; call < LIMITS.dailySubmit; call++) await callerFor(randomUUID()).route();
    await expect(callerFor(randomUUID()).route()).resolves.toBe("ok");
  });

  it("a rejected call runs no body", async () => {
    const { router, body } = routerFor("adSubmit");
    const caller = callerAs(session(randomUUID()), router);
    for (let call = 0; call < LIMITS.adSubmit; call++) await caller.route();
    body.mockClear();
    await expect(refusedWithin(caller.route())).resolves.toBe(true);
    expect(body).not.toHaveBeenCalled();
  });

  it("the refusal's cause carries retryAfterSeconds", async () => {
    const { router } = routerFor("dailySubmit");
    const caller = callerAs(session(randomUUID()), router);
    for (let call = 0; call < LIMITS.dailySubmit; call++) await caller.route();
    const error = (await caller.route().catch((reason: unknown) => reason)) as TRPCError;
    expect(error).toBeInstanceOf(TRPCError);
    expect(error.code).toBe("TOO_MANY_REQUESTS");
    expect(error.cause).toBeInstanceOf(RateLimitError);
    const seconds = (error.cause as RateLimitError).retryAfterSeconds;
    expect(Number.isInteger(seconds)).toBe(true);
    expect(seconds).toBeGreaterThanOrEqual(1);
    expect(seconds).toBeLessThanOrEqual(60);
  });

  it("the error formatter copies it to data.retryAfterSeconds", () => {
    const error = new TRPCError({
      code: "TOO_MANY_REQUESTS",
      message: "Too many requests",
      cause: new RateLimitError(7),
    });
    const shape = {
      message: "Too many requests",
      code: -32029,
      data: { code: "TOO_MANY_REQUESTS", httpStatus: 429, path: "daily.today" },
    };
    const formatted = errorFormatter({
      shape,
      error,
      type: "query",
      path: "daily.today",
      input: undefined,
      ctx: undefined,
    } as unknown as Parameters<typeof errorFormatter>[0]);
    expect(formatted.data).toMatchObject({ retryAfterSeconds: 7 });
  });
});

const formatted = (error: TRPCError) =>
  errorFormatter({
    shape: {
      message: error.message,
      code: -32600,
      data: { code: error.code, httpStatus: 400, path: "cosmetics.buy" },
    },
    error,
    type: "mutation",
    path: "cosmetics.buy",
    input: undefined,
    ctx: undefined,
  } as unknown as Parameters<typeof errorFormatter>[0]);

describe("error formatter", () => {
  it("copies data.appCode from the cause", () => {
    expect(formatted(appError("sold_out")).data).toMatchObject({ appCode: "sold_out" });
  });

  it("copies data.retryAfterSeconds from the cause", () => {
    const error = new TRPCError({
      code: "TOO_MANY_REQUESTS",
      message: "Too many requests",
      cause: new RateLimitError(12),
    });
    expect(formatted(error).data).toMatchObject({ retryAfterSeconds: 12, appCode: null });
  });

  it("leaves both null for an error with no cause", () => {
    const error = new TRPCError({ code: "BAD_REQUEST", message: "nope" });
    expect(formatted(error).data).toMatchObject({ appCode: null, retryAfterSeconds: null });
  });
});

describe("P8: each class counts exactly", () => {
  it("exactly min(n, limit) calls succeed, and another caller is unaffected", async () => {
    const cases = fc
      .constantFrom(...(Object.keys(LIMITS) as ClassName[]))
      .chain((name) => fc.integer({ min: 1, max: LIMITS[name] + 5 }).map((n) => ({ name, n })));
    await fc.assert(
      fc.asyncProperty(cases, async ({ name, n }) => {
        // Counters persist in the database, so every case needs a caller no earlier case used.
        const callerId = randomUUID();
        const { router } = routerFor(name);
        const caller = callerAs(session(callerId), router);
        let succeeded = 0;
        for (let call = 0; call < n; call++) {
          if (!(await refusedWithin(caller.route()))) succeeded++;
        }
        expect(succeeded).toBe(Math.min(n, LIMITS[name]));
        const other = callerAs(session(randomUUID()), router);
        await expect(other.route()).resolves.toBe("ok");
      }),
      { numRuns: 25 },
    );
  });
});
