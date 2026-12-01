import { randomUUID } from "node:crypto";
import { decodeProof, WORKER_SECRET_HEADER } from "@repo/shared/contract";
import { beforeAll, describe, expect, it } from "vitest";
import { POST } from "~/app/api/internal/powerups/void/route";
import { seedCatalogue } from "~/features/cosmetics/server";
import { balanceOf, earnPoints } from "~/features/points";
import { db } from "~/server/db";
import { inventory, players } from "~/server/db/schema";
import { env } from "~/shared/config/env";
import { seedPowerUps } from "./seed";
import { buyPowerUp, freeGrantsOf, heldOf, redeemPowerUpUse } from "./service";

const now = new Date();
const today = now.toISOString().slice(0, 10);

async function player(points: number) {
  const id = randomUUID();
  await db.insert(players).values({ id, handle: "Void Tester" });
  await db.transaction((tx) =>
    earnPoints(tx, { playerId: id, amount: points, reason: "daily", refKey: randomUUID() }),
  );
  return id;
}

async function roomUse(playerId: string) {
  const result = await redeemPowerUpUse(db, {
    playerId,
    powerUpId: "hint",
    context: { mode: "room", roomCode: "WXYZ", turnId: randomUUID() },
    idempotencyKey: randomUUID(),
    now,
  });
  const nonce = decodeProof(result.proof ?? "")?.claims.nonce;
  if (!nonce) throw new Error("no proof");
  return { result, nonce };
}

const post = (body: unknown, secret = env.WORKER_SECRET ?? "") =>
  POST(
    new Request("http://localhost/api/internal/powerups/void", {
      method: "POST",
      headers: { "content-type": "application/json", [WORKER_SECRET_HEADER]: secret },
      body: JSON.stringify(body),
    }),
  );

beforeAll(async () => {
  await seedCatalogue(db);
  await seedPowerUps(db);
});

describe("POST /api/internal/powerups/void", () => {
  it("answers 401 without the Worker secret and changes nothing", async () => {
    const id = await player(300);
    const { nonce } = await roomUse(id);
    const response = await post({ nonce, reason: "expired" }, "wrong-secret");
    expect(response.status).toBe(401);
    expect(await balanceOf(db, id)).toBe(200);
  });

  it("answers 400 for a body that fails the schema", async () => {
    expect((await post({ nonce: "short", reason: "expired" })).status).toBe(400);
    const id = await player(300);
    const { nonce } = await roomUse(id);
    expect((await post({ nonce, reason: "replayed" })).status).toBe(400);
  });

  it("refunds points once for a repeated nonce", async () => {
    const id = await player(300);
    const { nonce } = await roomUse(id);
    expect(await (await post({ nonce, reason: "expired" })).json()).toEqual({ refunded: true });
    expect(await (await post({ nonce, reason: "expired" })).json()).toEqual({ refunded: false });
    expect(await balanceOf(db, id)).toBe(300);
  });

  it("refunds a held unit, even at the held cap", async () => {
    const id = await player(2000);
    await buyPowerUp(db, { playerId: id, powerUpId: "hint", idempotencyKey: randomUUID() });
    const { result, nonce } = await roomUse(id);
    expect(result.paidWith).toBe("held");
    await post({ nonce, reason: "not_holder" });
    expect(await heldOf(db, id, "hint")).toBe(1);
  });

  it("a voided free use gives the grant back for the day", async () => {
    const id = await player(0 + 1);
    await db.insert(inventory).values({ playerId: id, cosmeticId: "map-trowel", source: "shop" });
    const { result, nonce } = await roomUse(id);
    expect(result.paidWith).toBe("free");
    expect(await freeGrantsOf(db, id, today)).toHaveLength(0);
    await post({ nonce, reason: "wrong_turn" });
    expect(await freeGrantsOf(db, id, today)).toHaveLength(1);
  });

  it("refunds nothing for an unknown nonce", async () => {
    const response = await post({ nonce: "A".repeat(22), reason: "expired" });
    expect(await response.json()).toEqual({ refunded: false });
  });
});
