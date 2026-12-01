import { type RoutePath, routeContract } from "@repo/shared/contract";
import { describe, expect, it, vi } from "vitest";

vi.mock("~/server/auth/players", () => ({ ensurePlayer: async () => {} }));

import { appRouter } from "./root";

/**
 * Routes that still answer on their pillar's old shapes. Each pillar's router rewrite removes its
 * own: daily-dig (seven-round daily), ad-bounties (Requests), admin-console (Request admin) and
 * the rooms Worker client.
 */
const PENDING: readonly RoutePath[] = [
  "daily.today",
  "daily.submit",
  "daily.distribution",
  "daily.history",
  "rooms.create",
  "rooms.lookup",
  "ads.list",
  "ads.submit",
  "ads.report",
  "votes.duel",
  "votes.cast",
  "admin.hideAd",
  "admin.approveAd",
  "admin.rejectAd",
  "admin.reviewReports",
  "admin.seedCampaign",
  "admin.advanceCampaign",
];

/** Old procedures the same rewrites delete. */
const RETIRING = ["daily.labelRarity", "rooms.recordMatch"];

type ProcedureDef = { _def: { inputs: unknown[]; output?: unknown; type: string } };
const procedures = appRouter._def.procedures as unknown as Record<string, ProcedureDef>;
const none = routeContract["points.balance"].input;

describe("routers against routeContract", () => {
  it("every routeContract key is a registered procedure", () => {
    for (const path of Object.keys(routeContract)) expect(procedures, path).toHaveProperty([path]);
  });

  it("every browser-facing procedure has a routeContract key", () => {
    const extra = Object.keys(procedures).filter(
      (path) =>
        !path.startsWith("example.") && !RETIRING.includes(path) && !(path in routeContract),
    );
    expect(extra).toEqual([]);
  });

  const checked = (Object.keys(routeContract) as RoutePath[]).filter((p) => !PENDING.includes(p));

  it.each(checked)("%s uses the contract input, output and kind", (path) => {
    const spec = routeContract[path];
    const def = procedures[path]?._def;
    expect(def?.type).toBe(spec.kind);
    expect(def?.output).toBe(spec.output);
    const inputs = def?.inputs ?? [];
    expect(inputs).toHaveLength(spec.input === none ? 0 : 1);
    if (spec.input !== none) expect(inputs[0]).toBe(spec.input);
  });

  it("the pending list names only contract routes", () => {
    for (const path of PENDING) expect(routeContract).toHaveProperty([path]);
  });
});
