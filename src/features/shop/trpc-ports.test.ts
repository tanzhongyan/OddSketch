import {
  cosmeticsListOutputSchema,
  dailyHistorySchema,
  profileSchema,
  routeFixtures,
} from "@repo/shared/contract";
import { describe, expect, it, vi } from "vitest";
import { appCodeOf } from "./ports";
import { createTrpcPorts, type ShopClient } from "./trpc-ports";

const procedure = <T>(value: T) => ({
  query: vi.fn(async (_input?: unknown) => value),
  mutate: vi.fn(async (_input?: unknown) => value),
});

function fakeClient() {
  return {
    cosmetics: {
      list: procedure(routeFixtures["cosmetics.list"]),
      buy: procedure(routeFixtures["cosmetics.buy"]),
      equip: procedure(routeFixtures["cosmetics.equip"]),
    },
    powerups: {
      list: procedure(routeFixtures["powerups.list"]),
      buy: procedure(routeFixtures["powerups.buy"]),
    },
    profile: { me: procedure(routeFixtures["profile.me"]) },
    daily: {
      history: procedure(routeFixtures["daily.history"]),
      summary: procedure(routeFixtures["daily.summary"]),
    },
  };
}
const asClient = (client: ReturnType<typeof fakeClient>) => client as unknown as ShopClient;
const key = "11111111-1111-4111-8111-111111111111";

describe("createTrpcPorts shop", () => {
  it("passes the contract outputs through", async () => {
    const { shop } = createTrpcPorts(asClient(fakeClient()));
    expect(cosmeticsListOutputSchema.safeParse(await shop.list()).success).toBe(true);
    expect(await shop.powerUps()).toEqual(routeFixtures["powerups.list"]);
    expect(await shop.buy({ cosmeticId: "big-spoon", idempotencyKey: key })).toEqual(
      routeFixtures["cosmetics.buy"],
    );
    expect(await shop.buyPowerUp({ powerUpId: "peek", idempotencyKey: key })).toEqual(
      routeFixtures["powerups.buy"],
    );
  });

  it("equips by cosmetic id", async () => {
    const client = fakeClient();
    const { shop } = createTrpcPorts(asClient(client));
    expect(await shop.equip("big-spoon")).toEqual(routeFixtures["cosmetics.equip"]);
    expect(client.cosmetics.equip.mutate).toHaveBeenCalledWith({ cosmeticId: "big-spoon" });
  });

  it("lets the screens read data.appCode from a failed call", async () => {
    const client = fakeClient();
    client.cosmetics.buy.mutate.mockRejectedValueOnce(
      Object.assign(new Error("raw"), { data: { code: "BAD_REQUEST", appCode: "sold_out" } }),
    );
    const { shop } = createTrpcPorts(asClient(client));
    const error = await shop.buy({ cosmeticId: "x", idempotencyKey: key }).catch((e: unknown) => e);
    expect(appCodeOf(error)).toBe("sold_out");
    expect(appCodeOf(new Error("plain"))).toBeNull();
    expect(appCodeOf({ data: { appCode: "not_a_code" } })).toBeNull();
  });
});

describe("createTrpcPorts profile", () => {
  it("reads me and history", async () => {
    const client = fakeClient();
    const { profile } = createTrpcPorts(asClient(client));
    expect(profileSchema.safeParse(await profile.me()).success).toBe(true);
    expect(dailyHistorySchema.safeParse(await profile.history(7)).success).toBe(true);
    expect(client.daily.history.query).toHaveBeenCalledWith({ limit: 7 });
  });

  it("reads the streak from the summary of the latest played date", async () => {
    const client = fakeClient();
    const { profile } = createTrpcPorts(asClient(client));
    const latest = routeFixtures["daily.history"][0]?.date;
    expect(await profile.streak()).toBe(routeFixtures["daily.summary"].streak);
    expect(client.daily.history.query).toHaveBeenCalledWith({ limit: 1 });
    expect(client.daily.summary.query).toHaveBeenCalledWith({ date: latest });
  });

  it("answers 0 when nothing was played", async () => {
    const client = fakeClient();
    client.daily.history.query.mockResolvedValueOnce([]);
    const { profile } = createTrpcPorts(asClient(client));
    expect(await profile.streak()).toBe(0);
    expect(client.daily.summary.query).not.toHaveBeenCalled();
  });
});
