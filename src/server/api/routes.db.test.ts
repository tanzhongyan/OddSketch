import { randomUUID } from "node:crypto";
import { type RouteSpec, routeContract } from "@repo/shared/contract";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { SessionUser } from "~/server/auth";

vi.mock("~/server/auth/players", () => ({
  ensurePlayer: async () => {},
}));
vi.mock("~/server/auth/bans", () => ({
  isPlayerBanned: async () => false,
}));

import { appRouter } from "./root";
import { callerAs } from "./test-session";

afterEach(() => {
  vi.useRealTimers();
});

type Route = { path: string; spec: RouteSpec; toString(): string };

const routes: Route[] = Object.entries(routeContract).map(([path, spec]) => ({
  path,
  spec,
  toString: () => path,
}));
const playerRoutes = routes.filter((r) => ["public", "protected", "linked"].includes(r.spec.level));

/** Contract routes whose owning spec has not built them yet. Each pillar removes its own. */
const unbuilt: string[] = [];

/** A valid input for an unbuilt route that takes one, so the call reaches its body. */
const stubInputs: Record<string, unknown> = {};

/** Old routes retired by pillar rewrites. Currently empty. */
const retiring: string[] = [];

const guest = (id: string): SessionUser => ({
  id,
  linked: false,
  provider: null,
  aal: "aal1",
  totpAt: null,
});
const linked = (id: string): SessionUser => ({
  id,
  linked: true,
  provider: "google",
  aal: "aal1",
  totpAt: null,
});

function permittedCaller(level: RouteSpec["level"]) {
  if (level === "public") return callerAs(null);
  if (level === "protected") return callerAs(guest(randomUUID()));
  return callerAs(linked(randomUUID()));
}

type Caller = ReturnType<typeof callerAs>;

const call = (caller: Caller, path: string, input?: unknown): Promise<unknown> => {
  let node: unknown = caller;
  for (const part of path.split(".")) node = (node as Record<string, unknown>)[part];
  return (node as (arg?: unknown) => Promise<unknown>)(input);
};

const errorOf = (caller: Caller, path: string, input?: unknown) =>
  call(caller, path, input).then(
    () => null,
    (error: unknown) => error as { code?: string; message?: string; cause?: unknown },
  );

describe("tRPC routes against routeContract", () => {
  it("the router has exactly the routeContract keys plus example", () => {
    const built = Object.keys(appRouter._def.procedures).filter(
      (path) => !path.startsWith("example.") && !retiring.includes(path),
    );
    expect(built.sort()).toEqual(Object.keys(routeContract).sort());
    expect(built).not.toContain("points.spend");
    expect(built.some((p) => p.startsWith("rooms.stroke") || p.startsWith("rooms.guess"))).toBe(
      false,
    );
  });

  it.each(playerRoutes.filter((r) => r.spec.level !== "public"))(
    "%s: no session is UNAUTHORIZED",
    async (route) => {
      expect((await errorOf(callerAs(null), route.path))?.code).toBe("UNAUTHORIZED");
    },
  );

  it.each(playerRoutes.filter((r) => r.spec.level === "linked"))(
    "%s: a guest is FORBIDDEN with link_required and the link message",
    async (route) => {
      const error = await errorOf(callerAs(guest(randomUUID())), route.path);
      expect(error).toMatchObject({ code: "FORBIDDEN", message: "Link your account to do this" });
      expect((error?.cause as { appCode?: string })?.appCode).toBe("link_required");
    },
  );

  it.each(playerRoutes)("%s: a permitted caller gets no guard error", async (route) => {
    const error = await errorOf(permittedCaller(route.spec.level), route.path);
    expect(["UNAUTHORIZED", "FORBIDDEN", "TOO_MANY_REQUESTS"]).not.toContain(error?.code);
  });

  const unbuiltPlayer = unbuilt.filter((path) => !path.startsWith("admin."));
  if (unbuiltPlayer.length > 0) {
    it.each(unbuiltPlayer)("%s: still answers NOT_IMPLEMENTED", async (path) => {
      const level = routeContract[path as keyof typeof routeContract].level;
      const error = await errorOf(permittedCaller(level), path, stubInputs[path]);
      expect(error?.code).toBe("NOT_IMPLEMENTED");
    });
  } else {
    it("all player routes are built (no non-admin unbuilt stubs remain)", () => {
      expect(unbuiltPlayer).toEqual([]);
    });
  }

  it("the limit applies before the body, and read routes share one bucket", async () => {
    vi.useFakeTimers({ now: new Date(), toFake: ["Date"] }); // keep the burst in one rate-limit window
    const caller = callerAs(linked(randomUUID()));
    for (let i = 0; i < 120; i++) {
      expect((await errorOf(caller, "ads.list", { campaignId: "not-a-uuid" }))?.code).toBe(
        "BAD_REQUEST",
      );
    }
    expect((await errorOf(caller, "ads.list", { campaignId: "not-a-uuid" }))?.code).toBe(
      "TOO_MANY_REQUESTS",
    );

    const other = callerAs(linked(randomUUID()));
    for (let i = 0; i < 60; i++) {
      await errorOf(other, "ads.list", { campaignId: "not-a-uuid" });
      await errorOf(other, "votes.duel");
    }
    expect((await errorOf(other, "votes.duel"))?.code).toBe("TOO_MANY_REQUESTS");
  });
});
