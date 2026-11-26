import { randomUUID } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import type { SessionUser } from "~/server/auth";

vi.mock("~/server/auth/players", () => ({
  ensurePlayer: async () => {},
}));

import { appRouter } from "./root";
import { callerAs } from "./test-session";
import { createTRPCRouter, publicProcedure } from "./trpc";

interface RouteSpec {
  path: string;
  kind: "query" | "mutation";
  level: "public" | "protected" | "linked" | "admin";
  class: "read" | "write" | "dailySubmit" | "vote" | "adSubmit" | "roomCreate";
  toString(): string;
}

const createRoute = (
  path: string,
  kind: "query" | "mutation",
  level: "public" | "protected" | "linked" | "admin",
  limitClass: "read" | "write" | "dailySubmit" | "vote" | "adSubmit" | "roomCreate",
): RouteSpec => ({
  path,
  kind,
  level,
  class: limitClass,
  toString() {
    return this.path;
  },
});

const routes: readonly RouteSpec[] = [
  createRoute("daily.today", "query", "protected", "read"),
  createRoute("daily.submit", "mutation", "protected", "dailySubmit"),
  createRoute("daily.distribution", "query", "protected", "read"),
  createRoute("daily.history", "query", "protected", "read"),
  createRoute("daily.labelRarity", "query", "protected", "read"),
  createRoute("rooms.create", "mutation", "protected", "roomCreate"),
  createRoute("rooms.lookup", "query", "protected", "read"),
  createRoute("rooms.recordMatch", "mutation", "protected", "write"),
  createRoute("ads.list", "query", "public", "read"),
  createRoute("ads.submit", "mutation", "linked", "adSubmit"),
  createRoute("ads.report", "mutation", "linked", "write"),
  createRoute("votes.duel", "query", "linked", "read"),
  createRoute("votes.cast", "mutation", "linked", "vote"),
  createRoute("points.balance", "query", "protected", "read"),
  createRoute("points.spend", "mutation", "linked", "write"),
  createRoute("admin.hideAd", "mutation", "admin", "write"),
  createRoute("admin.reviewReports", "query", "admin", "read"),
  createRoute("admin.seedCampaign", "mutation", "admin", "write"),
  createRoute("admin.advanceCampaign", "mutation", "admin", "write"),
  createRoute("admin.approveAd", "mutation", "admin", "write"),
  createRoute("admin.rejectAd", "mutation", "admin", "write"),
];

// biome-ignore lint/suspicious/noExportsInTest: exported for pillar router tasks to shrink as routes are built
export const unbuilt: string[] = [
  "daily.today",
  "daily.submit",
  "daily.distribution",
  "daily.history",
  "daily.labelRarity",
  "rooms.create",
  "rooms.lookup",
  "rooms.recordMatch",
  "ads.list",
  "ads.submit",
  "ads.report",
  "votes.duel",
  "votes.cast",
  "admin.hideAd",
  "admin.reviewReports",
  "admin.seedCampaign",
  "admin.advanceCampaign",
  "admin.approveAd",
  "admin.rejectAd",
];

const guest = (id: string): SessionUser => ({
  id,
  role: "user",
  linked: false,
  provider: null,
});

const linked = (id: string): SessionUser => ({
  id,
  role: "user",
  linked: true,
  provider: "google",
});

const admin = (id: string): SessionUser => ({
  id,
  role: "admin",
  linked: true,
  provider: "google",
});

function permittedCaller(level: RouteSpec["level"], id = randomUUID()) {
  switch (level) {
    case "public":
      return callerAs(null);
    case "protected":
      return callerAs(guest(id));
    case "linked":
      return callerAs(linked(id));
    case "admin":
      return callerAs(admin(id));
  }
}

async function callRoute(
  caller: ReturnType<typeof callerAs>,
  path: string,
  input?: unknown,
): Promise<unknown> {
  const [routerName, procName] = path.split(".");
  if (!routerName || !procName) {
    throw new Error(`Invalid route path ${path}`);
  }
  const subRouter = (
    caller as unknown as Record<string, Record<string, (arg?: unknown) => Promise<unknown>>>
  )[routerName];
  const proc = subRouter?.[procName];
  if (typeof proc !== "function") {
    throw new Error(`Route ${path} not found on caller`);
  }
  return proc(input);
}

const SCOPED_NAMESPACES = new Set([
  "daily",
  "rooms",
  "ads",
  "votes",
  "points",
  "admin",
  "feedback",
  "example",
]);

function assertExpectedScopedRoutes(procedures: string[]) {
  const scoped = procedures.filter((path) => {
    const [namespace] = path.split(".");
    return namespace !== undefined && SCOPED_NAMESPACES.has(namespace);
  });
  const feedbackProcedures = ["feedback.submit", "feedback.listMine", "feedback.listAll"];
  const exampleProcedures = [
    "example.create",
    "example.list",
    "example.get",
    "example.update",
    "example.delete",
  ];
  const expectedRoutes = routes.map((r) => r.path);
  const expectedAll = [...expectedRoutes, ...feedbackProcedures, ...exampleProcedures].sort();

  expect(scoped.sort()).toEqual(expectedAll);
  expect(scoped).not.toContain("daily.rarity");
  expect(scoped).not.toContain("rooms.recordResult");
  expect(scoped.some((p) => p.startsWith("rooms.stroke") || p.startsWith("rooms.guess"))).toBe(
    false,
  );
}

describe("tRPC route skeleton", () => {
  it("the pillar, points, admin, feedback and example routers have exactly the expected routes", () => {
    assertExpectedScopedRoutes(Object.keys(appRouter._def.procedures));
  });

  it("scoped check ignores scaffolded features in other namespaces", () => {
    const extendedRouter = createTRPCRouter({
      ...appRouter._def.record,
      probe: createTRPCRouter({
        list: publicProcedure.query(() => "ok"),
      }),
    });
    assertExpectedScopedRoutes(Object.keys(extendedRouter._def.procedures));
  });

  it.each(routes)("%s: no session is UNAUTHORIZED, except public ads.list", async (route) => {
    const caller = callerAs(null);
    if (route.level === "public") {
      const outcome = await callRoute(caller, route.path).catch((error: unknown) => error);
      if (outcome && typeof outcome === "object" && "code" in outcome) {
        expect((outcome as { code?: string }).code).not.toBe("UNAUTHORIZED");
      }
    } else {
      await expect(callRoute(caller, route.path)).rejects.toMatchObject({
        code: "UNAUTHORIZED",
      });
    }
  });

  it("guest is FORBIDDEN with the link message on every linked route, including ads.report", async () => {
    const linkedRoutes = routes.filter((r) => r.level === "linked");
    for (const route of linkedRoutes) {
      const caller = callerAs(guest(randomUUID()));
      await expect(callRoute(caller, route.path)).rejects.toMatchObject({
        code: "FORBIDDEN",
        message: "Link your account to do this",
      });
    }
  });

  it("guest on every admin route is FORBIDDEN, linked non-admin is FORBIDDEN", async () => {
    const adminRoutes = routes.filter((r) => r.level === "admin");
    for (const route of adminRoutes) {
      const guestCaller = callerAs(guest(randomUUID()));
      await expect(callRoute(guestCaller, route.path)).rejects.toMatchObject({
        code: "FORBIDDEN",
        message: "Link your account to do this",
      });
      const nonAdminCaller = callerAs(linked(randomUUID()));
      await expect(callRoute(nonAdminCaller, route.path)).rejects.toMatchObject({
        code: "FORBIDDEN",
        message: "Admin access required",
      });
    }
  });

  it.each(routes)("%s: a permitted caller gets no guard error", async (route) => {
    const caller = permittedCaller(route.level);
    const outcome = await callRoute(caller, route.path).catch((error: unknown) => error);
    if (outcome instanceof Error || (outcome && typeof outcome === "object" && "code" in outcome)) {
      const code = (outcome as { code?: string }).code;
      expect(code).not.toBe("UNAUTHORIZED");
      expect(code).not.toBe("FORBIDDEN");
      expect(code).not.toBe("TOO_MANY_REQUESTS");
    }
  });

  it.each(unbuilt)("%s: still answers NOT_IMPLEMENTED", async (path) => {
    const route = routes.find((r) => r.path === path);
    if (!route) throw new Error(`Route ${path} not found in routes table`);
    const caller = permittedCaller(route.level);
    await expect(callRoute(caller, path)).rejects.toMatchObject({
      code: "NOT_IMPLEMENTED",
    });
  });

  it("the limit applies before the body", async () => {
    const playerAId = randomUUID();
    const callerA = callerAs(guest(playerAId));
    type DailyCaller = {
      daily: { today: () => Promise<unknown> };
      ads: { list: () => Promise<unknown> };
    };
    const typedCallerA = callerA as unknown as DailyCaller;

    for (let i = 0; i < 120; i++) {
      await expect(typedCallerA.daily.today()).rejects.toMatchObject({
        code: "NOT_IMPLEMENTED",
      });
    }
    await expect(typedCallerA.daily.today()).rejects.toMatchObject({
      code: "TOO_MANY_REQUESTS",
    });

    const playerBId = randomUUID();
    const callerB = callerAs(guest(playerBId));
    const typedCallerB = callerB as unknown as DailyCaller;

    for (let i = 0; i < 60; i++) {
      await expect(typedCallerB.daily.today()).rejects.toMatchObject({
        code: "NOT_IMPLEMENTED",
      });
      await expect(typedCallerB.ads.list()).rejects.toMatchObject({
        code: "NOT_IMPLEMENTED",
      });
    }
    await expect(typedCallerB.ads.list()).rejects.toMatchObject({
      code: "TOO_MANY_REQUESTS",
    });
  });
});
