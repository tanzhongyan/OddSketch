import { routeContract, routeFixtures } from "@repo/shared/contract";
import { describe, expect, it, vi } from "vitest";
import { TIERS } from "./model";
import { createTrpcRunPort, type RunClient } from "./trpc-port";

const procedure = <T>(value: T) => ({
  query: vi.fn(async (_input?: unknown) => value),
  mutate: vi.fn(async (_input?: unknown) => value),
});

function fakeClient() {
  return {
    daily: {
      today: procedure(routeFixtures["daily.today"]),
      submit: procedure(routeFixtures["daily.submit"]),
      distribution: procedure(routeFixtures["daily.distribution"]),
      summary: procedure(routeFixtures["daily.summary"]),
    },
  };
}
const asClient = (client: ReturnType<typeof fakeClient>) => client as unknown as RunClient;
const date = routeFixtures["daily.today"].date;

describe("createTrpcRunPort", () => {
  it("reads today with stored rounds' tiers as names", async () => {
    const port = createTrpcRunPort(asClient(fakeClient()));
    const today = await port.today();
    expect(today.themes).toEqual(routeFixtures["daily.today"].themes);
    expect(today.nextPromptAt).toBe(routeFixtures["daily.today"].nextPromptAt);
    const stored = routeFixtures["daily.today"].rounds[0];
    if (stored?.tier) expect(today.rounds[0]?.tier).toBe(TIERS[stored.tier - 1]);
  });

  it("maps a submit result: tier number to name, outcome kept", async () => {
    const client = fakeClient();
    const port = createTrpcRunPort(asClient(client));
    const input = {
      date,
      round: 1,
      drawing: [{ color: 4, size: 5 as const, points: [[1, 2, 3] as [number, number, number]] }],
      label: "cat",
      confidence: 0.9,
    };
    const result = await port.submit(input);
    const wire = routeFixtures["daily.submit"];
    expect(result.outcome).toBe(wire.outcome);
    expect(result.tier).toBe(wire.tier === null ? null : TIERS[wire.tier - 1]);
    expect(result.totalMetres).toBe(wire.totalMetres);
    expect(client.daily.submit.mutate).toHaveBeenCalledWith(input);
  });

  it("sends a timeout as label null and confidence 0", async () => {
    const client = fakeClient();
    const port = createTrpcRunPort(asClient(client));
    await port.submit({ date, round: 2, drawing: [], label: null, confidence: 0 });
    expect(client.daily.submit.mutate).toHaveBeenCalledWith(
      expect.objectContaining({ label: null, confidence: 0 }),
    );
  });

  it("serves the distribution that came with the submit answer once, without a request", async () => {
    const client = fakeClient();
    const distribution = routeFixtures["daily.distribution"];
    client.daily.submit.mutate.mockResolvedValueOnce({
      ...routeFixtures["daily.submit"],
      distribution,
    } as never);
    const port = createTrpcRunPort(asClient(client));
    const result = await port.submit({
      date: distribution.date,
      round: distribution.round,
      drawing: [],
      label: null,
      confidence: 0,
    });
    expect(result).not.toHaveProperty("distribution");
    expect(await port.distribution({ date: distribution.date, round: distribution.round })).toEqual(
      distribution,
    );
    expect(client.daily.distribution.query).not.toHaveBeenCalled();
    await port.distribution({ date: distribution.date, round: distribution.round });
    expect(client.daily.distribution.query).toHaveBeenCalledTimes(1);
  });

  it("maps distribution and summary", async () => {
    const port = createTrpcRunPort(asClient(fakeClient()));
    expect(await port.distribution({ date, round: 1 })).toEqual(
      routeFixtures["daily.distribution"],
    );
    const summary = await port.summary({ date });
    const wire = routeFixtures["daily.summary"];
    expect(summary.streak).toBe(wire.streak);
    expect(summary.rounds).toHaveLength(wire.rounds.length);
    const first = wire.rounds[0];
    expect(summary.rounds[0]?.tier).toBe(first?.tier ? TIERS[first.tier - 1] : null);
  });

  it("keeps the failure untouched for the retry rules", async () => {
    const client = fakeClient();
    const failure = Object.assign(new Error("x"), { data: { code: "TOO_MANY_REQUESTS" } });
    client.daily.submit.mutate.mockRejectedValueOnce(failure);
    const port = createTrpcRunPort(asClient(client));
    await expect(
      port.submit({ date, round: 1, drawing: [], label: null, confidence: 0 }),
    ).rejects.toBe(failure);
  });

  it("fixture outputs parse against the contract the port reads", () => {
    expect(
      routeContract["daily.submit"].output.safeParse(routeFixtures["daily.submit"]).success,
    ).toBe(true);
  });
});
