import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { earnPoints } from "~/features/points";
import { callerAs } from "~/server/api/test-session";
import type { SessionUser } from "~/server/auth";
import { db } from "~/server/db";
import { seedPowerUps } from "./seed";

const session = (linked: boolean): SessionUser => ({
  id: randomUUID(),
  linked,
  provider: linked ? "google" : null,
  aal: "aal1",
  totpAt: null,
});

async function linkedCaller(points: number) {
  const user = session(true);
  const caller = callerAs(user);
  await caller.powerups.list();
  await db.transaction((tx) =>
    earnPoints(tx, { playerId: user.id, amount: points, reason: "daily", refKey: randomUUID() }),
  );
  return caller;
}

const appCodeOf = (promise: Promise<unknown>) =>
  promise.then(
    () => null,
    (error: unknown) => (error as { cause?: { appCode?: string } }).cause?.appCode ?? null,
  );

beforeAll(async () => {
  await seedPowerUps(db);
});

describe("powerups router", () => {
  it("a guest lists the three power-ups with prices and three uses left", async () => {
    const list = await callerAs(session(false)).powerups.list();
    expect(list.powerUps.map((p) => [p.id, p.pricePoints])).toEqual([
      ["extra_time", 50],
      ["hint", 100],
      ["peek", 150],
    ]);
    expect(list).toMatchObject({ balance: 0, usesLeftToday: 3 });
  });

  it("a guest is refused buy and use with link_required", async () => {
    const guest = callerAs(session(false));
    expect(
      await appCodeOf(guest.powerups.buy({ powerUpId: "hint", idempotencyKey: randomUUID() })),
    ).toBe("link_required");
    expect(
      await appCodeOf(
        guest.powerups.use({
          powerUpId: "hint",
          context: { mode: "practice" },
          idempotencyKey: randomUUID(),
        }),
      ),
    ).toBe("link_required");
  });

  it("buy and use change only the caller's stock and balance", async () => {
    const alice = await linkedCaller(300);
    const bob = await linkedCaller(300);
    await alice.powerups.buy({ powerUpId: "hint", idempotencyKey: randomUUID() });
    await alice.powerups.use({
      powerUpId: "hint",
      context: { mode: "practice" },
      idempotencyKey: randomUUID(),
    });
    const bobList = await bob.powerups.list();
    expect(bobList.balance).toBe(300);
    expect(bobList.usesLeftToday).toBe(3);
    expect(bobList.powerUps.every((p) => p.held === 0)).toBe(true);
    const aliceList = await alice.powerups.list();
    expect(aliceList).toMatchObject({ balance: 200, usesLeftToday: 2 });
  });
});
