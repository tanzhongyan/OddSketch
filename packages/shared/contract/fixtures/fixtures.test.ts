import { describe, expect, it } from "vitest";
import { requestSchema } from "../api/requests";
import {
  matchResultBodySchema,
  matchResultResponseSchema,
  type RoutePath,
  routeContract,
} from "../index";
import {
  matchResultBodyFixture,
  matchResultResponseFixture,
  requestVariants,
  routeFixtures,
} from "./routes";

describe("route fixtures", () => {
  it("has one fixture for every route and no extra", () => {
    expect(Object.keys(routeFixtures).sort()).toEqual(Object.keys(routeContract).sort());
  });

  it.each(Object.keys(routeContract) as RoutePath[])("%s output parses", (path) => {
    const result = routeContract[path].output.safeParse(routeFixtures[path]);
    expect(result.success, JSON.stringify(result.error?.issues)).toBe(true);
  });

  it.each(Object.entries(requestVariants))("request variant %s parses", (_name, variant) => {
    expect(requestSchema.safeParse(variant).success).toBe(true);
  });

  it("parses the internal match-result body and answer", () => {
    expect(matchResultBodySchema.safeParse(matchResultBodyFixture).success).toBe(true);
    expect(matchResultResponseSchema.safeParse(matchResultResponseFixture).success).toBe(true);
  });

  it("rejects a route output with an extra key", () => {
    const bad = { ...routeFixtures["points.balance"], extra: 1 };
    expect(routeContract["points.balance"].output.safeParse(bad).success).toBe(false);
  });
});
