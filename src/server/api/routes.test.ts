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
  createRoute("admin.whoami", "query", "admin", "read"),
  createRoute("admin.requests.list", "query", "admin", "read"),
  createRoute("admin.requests.get", "query", "admin", "read"),
  createRoute("admin.requests.updateDraft", "mutation", "admin", "write"),
  createRoute("admin.daily.schedule", "query", "admin", "read"),
  createRoute("admin.daily.override", "mutation", "admin", "write"),
  createRoute("admin.daily.clearOverride", "mutation", "admin", "write"),
  createRoute("admin.themeFailRates", "query", "admin", "read"),
  createRoute("admin.staff.list", "query", "admin", "read"),
  createRoute("admin.staff.grant", "mutation", "admin", "write"),
  createRoute("admin.staff.revoke", "mutation", "admin", "write"),
  createRoute("admin.staff.resetFactor", "mutation", "admin", "write"),
];

const guest = (id: string): SessionUser => ({
  id,
  aal: "aal1",
  totpAt: null,
  linked: false,
  provider: null,
});

const linked = (id: string): SessionUser => ({
  id,
  aal: "aal1",
  totpAt: null,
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
      return null;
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
  const feedbackProcedures = ["feedback.submit", "feedback.listMine"];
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

  it.each(routes.filter((r) => r.level !== "admin"))(
    "%s: no session is UNAUTHORIZED, except public ads.list",
    async (route) => {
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
    },
  );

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

  it.each(routes.filter((r) => r.level !== "admin"))(
    "%s: a permitted caller gets no guard error",
    async (route) => {
      const caller = permittedCaller(route.level);
      if (!caller) return;
      const outcome = await callRoute(caller, route.path).catch((error: unknown) => error);
      if (
        outcome instanceof Error ||
        (outcome && typeof outcome === "object" && "code" in outcome)
      ) {
        const code = (outcome as { code?: string }).code;
        expect(code).not.toBe("UNAUTHORIZED");
        expect(code).not.toBe("FORBIDDEN");
        expect(code).not.toBe("TOO_MANY_REQUESTS");
      }
    },
  );

  it("the limit applies before the body", async () => {
    const playerAId = randomUUID();
    const callerA = callerAs(linked(playerAId));
    type ReadCaller = {
      ads: { list: (input?: unknown) => Promise<unknown> };
      votes: { duel: () => Promise<unknown> };
    };
    const typedCallerA = callerA as unknown as ReadCaller;

    for (let i = 0; i < 120; i++) {
      await expect(typedCallerA.ads.list({ campaignId: "not-a-uuid" })).rejects.toMatchObject({
        code: "BAD_REQUEST",
      });
    }
    await expect(typedCallerA.ads.list({ campaignId: "not-a-uuid" })).rejects.toMatchObject({
      code: "TOO_MANY_REQUESTS",
    });

    const playerBId = randomUUID();
    const callerB = callerAs(linked(playerBId));
    const typedCallerB = callerB as unknown as ReadCaller;

    for (let i = 0; i < 60; i++) {
      await expect(typedCallerB.ads.list({ campaignId: "not-a-uuid" })).rejects.toMatchObject({
        code: "BAD_REQUEST",
      });
      await expect(typedCallerB.votes.duel()).rejects.toMatchObject({
        code: "BAD_REQUEST",
      });
    }
    await expect(typedCallerB.votes.duel()).rejects.toMatchObject({
      code: "TOO_MANY_REQUESTS",
    });
  });
});
