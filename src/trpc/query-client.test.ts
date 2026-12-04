import type { Query } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import { createQueryClient } from "./query-client";

describe("createQueryClient", () => {
  it("gives queries a 30 second stale time so SSR data is not refetched at once", () => {
    const client = createQueryClient();
    expect(client.defaultQueryOptions({ queryKey: ["any"] }).staleTime).toBe(30 * 1000);
  });

  it("dehydrates successful and pending queries but not failed ones", () => {
    const client = createQueryClient();
    const shouldDehydrate = client.getDefaultOptions().dehydrate?.shouldDehydrateQuery;
    const cache = client.getQueryCache();

    const ok = cache.build(client, { queryKey: ["ok"] as const });
    ok.setState({ ...ok.state, status: "success", data: 1 });
    const pending = cache.build(client, { queryKey: ["pending"] as const });
    const failed = cache.build(client, { queryKey: ["failed"] as const });
    failed.setState({ ...failed.state, status: "error", error: new Error("boom") });

    expect(pending.state.status).toBe("pending");
    // The cache types each key as a literal tuple; the option takes the wider Query type.
    const asQuery = (query: unknown) => query as Query;
    expect(shouldDehydrate?.(asQuery(ok))).toBe(true);
    expect(shouldDehydrate?.(asQuery(pending))).toBe(true);
    expect(shouldDehydrate?.(asQuery(failed))).toBe(false);
  });

  it("serialises dehydrated data with SuperJSON so a Date survives the round trip", () => {
    const client = createQueryClient();
    const serializeData = client.getDefaultOptions().dehydrate?.serializeData;
    const deserializeData = client.getDefaultOptions().hydrate?.deserializeData;
    const when = new Date("2026-12-01T00:00:00.000Z");
    const wire = serializeData?.({ when });
    expect(wire).not.toEqual({ when });

    const back = deserializeData?.(wire) as { when: Date };
    expect(back.when).toBeInstanceOf(Date);
    expect(back.when.getTime()).toBe(when.getTime());
  });
});
