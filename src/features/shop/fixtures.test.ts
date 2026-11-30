import { describe, expect, it } from "vitest";
import { createFixturePorts, memoryStore, parseScenario, type Scenario } from "./fixtures";
import { appCodeOf } from "./ports";

const ports = (scenario: Scenario, store = memoryStore()) =>
  createFixturePorts({ scenario, store: () => store, latencyMs: 0 });
const key = "11111111-1111-4111-8111-111111111111";

describe("fixture ports scenarios", () => {
  it.each([
    ["insufficient_points", "insufficient_points", "big-spoon"],
    ["sold_out", "sold_out", "big-spoon"],
    ["already_owned", "already_owned", "big-spoon"],
    ["link_required", "link_required", "big-spoon"],
    ["guest", "link_required", "big-spoon"],
  ] as const)("%s rejects buy with %s", async (scenario, code, cosmeticId) => {
    const error = await ports(scenario)
      .shop.buy({ cosmeticId, idempotencyKey: key })
      .catch((e: unknown) => e);
    expect(appCodeOf(error)).toBe(code);
  });

  it("buys in the ok scenario: charges the price and adds the item", async () => {
    const { shop } = ports("ok");
    const before = await shop.list();
    const result = await shop.buy({ cosmeticId: "big-spoon", idempotencyKey: key });
    expect(result.balance).toBe(before.balance - 300);
    const after = await shop.list();
    expect(after.inventory.some((e) => e.cosmeticId === "big-spoon")).toBe(true);
  });

  it("refuses an owned item and a sold-out item with their codes", async () => {
    const { shop } = ports("ok");
    const owned = await shop
      .buy({ cosmeticId: "toast-ghost", idempotencyKey: key })
      .catch((e) => e);
    expect(appCodeOf(owned)).toBe("already_owned");
    const gone = await shop
      .buy({ cosmeticId: "twirly-drill", idempotencyKey: key })
      .catch((e) => e);
    expect(appCodeOf(gone)).toBe("sold_out");
  });

  it("refuses an item the balance cannot cover", async () => {
    const error = await ports("ok")
      .shop.buy({ cosmeticId: "chonk-digger", idempotencyKey: key })
      .catch((e) => e);
    expect(appCodeOf(error)).toBe("insufficient_points");
  });

  it("keeps an equip in the store across port instances", async () => {
    const store = memoryStore();
    await ports("ok", store).shop.equip("toast-ghost");
    const list = await ports("ok", store).shop.list();
    expect(list.inventory.find((e) => e.cosmeticId === "toast-ghost")?.equipped).toBe(true);
    expect(list.inventory.find((e) => e.cosmeticId === "blobby")?.equipped).toBe(false);
    const me = await ports("ok", store).profile.me();
    expect(me.equipped.character).toBe("toast-ghost");
  });

  it("cannot equip a refunded or unowned item", async () => {
    const { shop } = ports("ok");
    expect(await shop.equip("washi-tape").catch((e) => e)).toBeInstanceOf(Error);
    expect(await shop.equip("goldie").catch((e) => e)).toBeInstanceOf(Error);
  });

  it("answers a guest profile and an empty shop", async () => {
    expect((await ports("guest").profile.me()).linked).toBe(false);
    expect((await ports("empty").shop.list()).catalogue).toEqual([]);
    expect(await ports("empty").profile.history(30)).toEqual([]);
    expect(await ports("empty").profile.streak()).toBe(0);
  });

  it("fails every read in the error scenario", async () => {
    await expect(ports("error").shop.list()).rejects.toThrow();
    await expect(ports("error").profile.me()).rejects.toThrow();
  });

  it("limits history", async () => {
    expect(await ports("ok").profile.history(2)).toHaveLength(2);
  });
});

describe("parseScenario", () => {
  it("falls back to ok", () => {
    expect(parseScenario("sold_out")).toBe("sold_out");
    expect(parseScenario("nope")).toBe("ok");
    expect(parseScenario(undefined)).toBe("ok");
  });
});
