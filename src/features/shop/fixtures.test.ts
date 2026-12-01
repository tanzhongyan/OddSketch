import { cosmeticSchema, POWER_UP_IDS, powerUpsListOutputSchema } from "@repo/shared/contract";
import { describe, expect, it } from "vitest";
import {
  createFixturePorts,
  FIXTURE_CATALOGUE,
  memoryStore,
  parseScenario,
  type Scenario,
} from "./fixtures";
import { appCodeOf } from "./ports";

const ports = (scenario: Scenario, store = memoryStore()) =>
  createFixturePorts({ scenario, store: () => store, latencyMs: 0 });
const key = "11111111-1111-4111-8111-111111111111";

describe("fixture catalogue", () => {
  it("keeps the contract rules and a description on every item", () => {
    for (const item of FIXTURE_CATALOGUE) {
      expect(cosmeticSchema.safeParse(item).success, item.id).toBe(true);
      expect(item.description.length, item.id).toBeGreaterThan(0);
    }
  });
  it("holds a sold-out and an ended limited item", () => {
    const today = new Date().toISOString().slice(0, 10);
    expect(FIXTURE_CATALOGUE.some((item) => item.stock === 0)).toBe(true);
    expect(FIXTURE_CATALOGUE.some((item) => item.endsAt !== null && item.endsAt < today)).toBe(
      true,
    );
  });
});

describe("fixture ports scenarios", () => {
  it.each([
    ["insufficient_points", "insufficient_points"],
    ["sold_out", "sold_out"],
    ["not_for_sale", "not_for_sale"],
    ["already_owned", "already_owned"],
    ["link_required", "link_required"],
    ["guest", "link_required"],
  ] as const)("%s rejects a cosmetic redeem with %s", async (scenario, code) => {
    const error = await ports(scenario)
      .shop.buy({ cosmeticId: "big-spoon", idempotencyKey: key })
      .catch((e: unknown) => e);
    expect(appCodeOf(error)).toBe(code);
  });

  it.each([
    ["held_limit", "held_limit"],
    ["insufficient_points", "insufficient_points"],
    ["guest", "link_required"],
  ] as const)("%s rejects a power-up redeem with %s", async (scenario, code) => {
    const error = await ports(scenario)
      .shop.buyPowerUp({ powerUpId: "peek", idempotencyKey: key })
      .catch((e: unknown) => e);
    expect(appCodeOf(error)).toBe(code);
  });

  it("redeems in the ok scenario: charges the price and adds the item", async () => {
    const { shop } = ports("ok");
    const before = await shop.list();
    const result = await shop.buy({ cosmeticId: "washi-tape", idempotencyKey: key });
    expect(result.balance).toBe(before.balance - 300);
    const after = await shop.list();
    expect(after.inventory.some((e) => e.cosmeticId === "washi-tape")).toBe(true);
  });

  it("refuses an owned, a sold-out and an ended item with their codes", async () => {
    const { shop } = ports("ok");
    const today = new Date().toISOString().slice(0, 10);
    const soldOut = FIXTURE_CATALOGUE.find((item) => item.stock === 0)?.id ?? "";
    const ended = FIXTURE_CATALOGUE.find((item) => item.endsAt !== null && item.endsAt < today);
    const codes = await Promise.all(
      ["toast-ghost", soldOut, ended?.id ?? "", "goldie"].map((cosmeticId) =>
        shop.buy({ cosmeticId, idempotencyKey: key }).catch((e: unknown) => appCodeOf(e)),
      ),
    );
    expect(codes).toEqual(["already_owned", "sold_out", "not_for_sale", "not_for_sale"]);
  });

  it("refuses an item the balance cannot cover", async () => {
    const error = await ports("ok")
      .shop.buy({ cosmeticId: "chonk-digger", idempotencyKey: key })
      .catch((e) => e);
    expect(appCodeOf(error)).toBe("insufficient_points");
  });

  it("lists every power-up with its price, held count and today's free grants", async () => {
    const list = await ports("ok").shop.powerUps();
    expect(powerUpsListOutputSchema.safeParse(list).success).toBe(true);
    expect(list.powerUps.map((offer) => offer.id)).toEqual([...POWER_UP_IDS]);
    const extra = list.powerUps.find((offer) => offer.id === "extra_time");
    expect(extra?.freeToday).toBe(1);
  });

  it("redeems a power-up ahead: one more held and the price off the balance", async () => {
    const store = memoryStore();
    const before = await ports("ok", store).shop.powerUps();
    const result = await ports("ok", store).shop.buyPowerUp({
      powerUpId: "peek",
      idempotencyKey: key,
    });
    expect(result).toEqual({ balance: before.balance - 150, held: 1 });
    const after = await ports("ok", store).shop.powerUps();
    expect(after.powerUps.find((offer) => offer.id === "peek")?.held).toBe(1);
    expect((await ports("ok", store).shop.list()).balance).toBe(result.balance);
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

  it("cannot equip a refunded, an on-hold or an unowned item", async () => {
    const { shop } = ports("ok");
    const list = await shop.list();
    const revoked = list.inventory.find((e) => e.revoked)?.cosmeticId ?? "";
    const suspended = list.inventory.find((e) => e.suspended)?.cosmeticId ?? "";
    expect(revoked).not.toBe("");
    expect(suspended).not.toBe("");
    for (const id of [revoked, suspended, "golden-spoon"]) {
      expect(await shop.equip(id).catch((e) => e), id).toBeInstanceOf(Error);
    }
  });

  it("answers a guest profile and an empty shop", async () => {
    expect((await ports("guest").profile.me()).linked).toBe(false);
    expect((await ports("empty").shop.list()).catalogue).toEqual([]);
    expect((await ports("empty").shop.powerUps()).powerUps).toEqual([]);
    expect(await ports("empty").profile.history(30)).toEqual([]);
    expect(await ports("empty").profile.streak()).toBe(0);
  });

  it("fails every read in the error scenario", async () => {
    await expect(ports("error").shop.list()).rejects.toThrow();
    await expect(ports("error").shop.powerUps()).rejects.toThrow();
    await expect(ports("error").profile.me()).rejects.toThrow();
  });

  it("limits history and marks an assisted day", async () => {
    expect(await ports("ok").profile.history(2)).toHaveLength(2);
    expect((await ports("ok").profile.history(30)).some((day) => day.assisted)).toBe(true);
  });
});

describe("parseScenario", () => {
  it("falls back to ok", () => {
    expect(parseScenario("sold_out")).toBe("sold_out");
    expect(parseScenario("held_limit")).toBe("held_limit");
    expect(parseScenario("not_for_sale")).toBe("not_for_sale");
    expect(parseScenario("nope")).toBe("ok");
    expect(parseScenario(undefined)).toBe("ok");
  });
});
