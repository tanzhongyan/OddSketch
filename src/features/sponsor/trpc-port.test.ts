import { routeFixtures } from "@repo/shared/contract";
import { describe, expect, it, vi } from "vitest";
import { createTrpcSponsorPort, type SponsorClient } from "./trpc-port";

const procedure = <T>(value: T) => ({
  query: vi.fn(async (_input?: unknown) => value),
  mutate: vi.fn(async (_input?: unknown) => value),
});

function fakeClient() {
  return {
    sponsor: {
      tiers: procedure(routeFixtures["sponsor.tiers"]),
      checkout: procedure(routeFixtures["sponsor.checkout"]),
      checkoutStatus: procedure(routeFixtures["sponsor.checkoutStatus"]),
    },
    profile: { me: procedure(routeFixtures["profile.me"]) },
  };
}
const asClient = (client: ReturnType<typeof fakeClient>) => client as unknown as SponsorClient;

describe("createTrpcSponsorPort", () => {
  it("reads tiers and starts checkout with the tier and the age confirmation only", async () => {
    const client = fakeClient();
    const port = createTrpcSponsorPort(asClient(client));
    expect(await port.tiers()).toEqual(routeFixtures["sponsor.tiers"]);
    expect(
      await port.checkout({ tier: "usd-2", cosmeticId: "gold-sticker-pack", ageConfirmed: true }),
    ).toEqual(routeFixtures["sponsor.checkout"]);
    expect(client.sponsor.checkout.mutate).toHaveBeenCalledWith({
      tier: "usd-2",
      cosmeticId: "gold-sticker-pack",
      ageConfirmed: true,
    });
  });

  it("reads the order status of a Checkout session", async () => {
    const client = fakeClient();
    const port = createTrpcSponsorPort(asClient(client));
    expect(await port.checkoutStatus({ sessionId: "cs_1" })).toEqual({ status: "paid" });
    expect(client.sponsor.checkoutStatus.query).toHaveBeenCalledWith({ sessionId: "cs_1" });
  });

  it("is linked when the profile says so", async () => {
    const client = fakeClient();
    const port = createTrpcSponsorPort(asClient(client));
    expect(await port.isLinked()).toBe(routeFixtures["profile.me"].linked);
  });
});
