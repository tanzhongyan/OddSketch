import { randomUUID } from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import { afterEach, describe, expect, it, vi } from "vitest";
import { appCodeOf } from "~/server/api/app-error";
import { callerAs } from "~/server/api/test-session";
import type { SessionUser } from "~/server/auth";
import { db } from "~/server/db";
import { inventory, players } from "~/server/db/schema";
import { cosmeticsRouter, sponsorRouter } from "./router";

// The env object reads FEATURE_FLAGS_OVERRIDE once at import, so the test swaps the value it returns.
const override = vi.hoisted(() => ({ value: undefined as string | undefined }));
vi.mock("~/shared/config/env", async (importOriginal) => {
  const mod = await importOriginal<typeof import("~/shared/config/env")>();
  return {
    ...mod,
    env: new Proxy(mod.env, {
      get: (target, key, receiver) =>
        key === "FEATURE_FLAGS_OVERRIDE" ? override.value : Reflect.get(target, key, receiver),
    }),
  };
});

const OPEN_FLAGS = JSON.stringify({ cosmetics_shop: true, sponsor_page: true });
const madePlayers: string[] = [];

const player = async () => {
  const id = randomUUID();
  madePlayers.push(id);
  await db
    .insert(players)
    .values({ id, handle: `cos-${id.slice(0, 8)}`, linkedProvider: "google" });
  return id;
};

afterEach(async () => {
  override.value = OPEN_FLAGS;
  await db.delete(players).where(inArray(players.id, madePlayers.splice(0)));
});

const linked = (id: string): SessionUser => ({
  id,
  aal: "aal1",
  totpAt: null,
  linked: true,
  provider: "google",
});

describe("cosmetics router feature switches", () => {
  it("refuses a purchase with feature_disabled while the shop is closed, and buys nothing", async () => {
    override.value = JSON.stringify({ cosmetics_shop: false, sponsor_page: true });
    const owner = await player();
    const ownedIds = async () =>
      (
        await db
          .select({ cosmeticId: inventory.cosmeticId })
          .from(inventory)
          .where(eq(inventory.playerId, owner))
      ).map((row) => row.cosmeticId);

    const error = await callerAs(linked(owner), cosmeticsRouter)
      .buy({ cosmeticId: "espresso-auger", idempotencyKey: randomUUID() })
      .catch((e: unknown) => e);

    expect(appCodeOf(error)).toBe("feature_disabled");
    expect(await ownedIds()).not.toContain("espresso-auger");
  });

  it("refuses a sponsor checkout with feature_disabled while sponsoring is closed", async () => {
    override.value = JSON.stringify({ cosmetics_shop: true, sponsor_page: false });
    const sponsor = await player();

    const error = await callerAs(linked(sponsor), sponsorRouter)
      .checkout({ tier: "usd-2", cosmeticId: "gold-sticker-pack", ageConfirmed: true })
      .catch((e: unknown) => e);

    expect(appCodeOf(error)).toBe("feature_disabled");
  });
});
