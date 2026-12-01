import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { callerAs } from "~/server/api/test-session";
import type { SessionUser } from "~/server/auth";
import { db } from "~/server/db";
import { earnPoints } from "./ledger";
import { pointsRouter } from "./router";

const guest = (id: string): SessionUser => ({
  id,
  linked: false,
  provider: null,
  aal: "aal1",
  totpAt: null,
});

const fund = (playerId: string, amount: number) =>
  db.transaction((tx) => earnPoints(tx, { playerId, amount, reason: "daily" }));

describe("points router", () => {
  it("a guest can read their balance", async () => {
    const id = randomUUID();
    await fund(id, 20);
    await expect(callerAs(guest(id)).points.balance()).resolves.toEqual({ balance: 20 });
  });

  it("a new player reads 0", async () => {
    await expect(callerAs(guest(randomUUID())).points.balance()).resolves.toEqual({ balance: 0 });
  });

  it("the points router has exactly balance", () => {
    expect(Object.keys(pointsRouter._def.procedures)).toEqual(["balance"]);
  });
});
