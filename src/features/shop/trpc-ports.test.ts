import {
  cosmeticsListOutputSchema,
  dailyHistorySchema,
  profileSchema,
  routeFixtures,
} from "@repo/shared/contract";
import fc from "fast-check";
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
    points: { balance: procedure(routeFixtures["points.balance"]) },
    profile: {
      me: procedure(routeFixtures["profile.me"]),
      rename: procedure(routeFixtures["profile.rename"]),
    },
    daily: {
      history: procedure(routeFixtures["daily.history"]),
      summary: procedure(routeFixtures["daily.summary"]),
    },
  };
}
const asClient = (client: ReturnType<typeof fakeClient>) => client as unknown as ShopClient;
const key = "11111111-1111-4111-8111-111111111111";

// The fixture's latest played date is 2026-11-20; these clocks put "today" on a fixed UTC day.
const LATEST = routeFixtures["daily.history"][0]?.date ?? "2026-11-20";
const clockOn = (date: string) => () => new Date(`${date}T12:00:00Z`);
const addDaysUtc = (date: string, days: number) => {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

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

  it("reads the balance from points.balance, not the catalogue", async () => {
    const client = fakeClient();
    const { shop } = createTrpcPorts(asClient(client));
    expect(await shop.balance()).toBe(routeFixtures["points.balance"].balance);
    expect(client.cosmetics.list.query).not.toHaveBeenCalled();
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

  it("renames with the raw name and passes the stored handle back", async () => {
    const client = fakeClient();
    const { profile } = createTrpcPorts(asClient(client));
    expect(await profile.rename(" Pixel Pal ")).toEqual(routeFixtures["profile.rename"]);
    expect(client.profile.rename.mutate).toHaveBeenCalledWith({ name: " Pixel Pal " });
  });

  it("reads the streak from the summary of the latest played date", async () => {
    const client = fakeClient();
    const { profile } = createTrpcPorts(asClient(client), clockOn(LATEST));
    expect(await profile.streak()).toBe(routeFixtures["daily.summary"].streak);
    expect(client.daily.history.query).toHaveBeenCalledWith({ limit: 1 });
    expect(client.daily.summary.query).toHaveBeenCalledWith({ date: LATEST });
  });

  it("answers 0 when nothing was played", async () => {
    const client = fakeClient();
    client.daily.history.query.mockResolvedValueOnce([]);
    const { profile } = createTrpcPorts(asClient(client));
    expect(await profile.streak()).toBe(0);
    expect(client.daily.summary.query).not.toHaveBeenCalled();
  });

  it("keeps the streak when the latest played date was yesterday", async () => {
    const client = fakeClient();
    const { profile } = createTrpcPorts(asClient(client), clockOn(addDaysUtc(LATEST, 1)));
    expect(await profile.streak()).toBe(routeFixtures["daily.summary"].streak);
    expect(client.daily.summary.query).toHaveBeenCalledWith({ date: LATEST });
  });

  it("answers 0 when the latest played date is two days back, without reading the summary", async () => {
    const client = fakeClient();
    const { profile } = createTrpcPorts(asClient(client), clockOn(addDaysUtc(LATEST, 2)));
    expect(await profile.streak()).toBe(0);
    expect(client.daily.summary.query).not.toHaveBeenCalled();
  });

  it("is 0 from two or more days back and the summary streak for 0 or 1 day back", () => {
    return fc.assert(
      fc.asyncProperty(fc.integer({ min: 0, max: 30 }), async (k) => {
        const client = fakeClient();
        const { profile } = createTrpcPorts(asClient(client), clockOn(addDaysUtc(LATEST, k)));
        const streak = await profile.streak();
        if (k <= 1) {
          expect(streak).toBe(routeFixtures["daily.summary"].streak);
        } else {
          expect(streak).toBe(0);
          expect(client.daily.summary.query).not.toHaveBeenCalled();
        }
      }),
    );
  });
});
