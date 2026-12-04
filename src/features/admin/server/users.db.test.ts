import { randomUUID } from "node:crypto";
import { ADMIN_PAGE_SIZE } from "@repo/shared/contract";
import { and, eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const SUPER_ADMIN_ID = vi.hoisted(() => {
  const id = "8d8d8d8d-8d8d-4d8d-8d8d-8d8d8d8d8d8d";
  vi.stubEnv("SUPER_ADMIN_USER_IDS", id);
  return id;
});

const supabaseMock = vi.hoisted(() => ({
  setUserBan: vi.fn(async (_userId: string, _banned: boolean) => {}),
}));
vi.mock("~/server/auth/supabase-admin", () => ({
  getAuthUser: async () => null,
  deleteTotpFactors: async () => 0,
  deleteAuthUser: async () => {},
  setUserBan: supabaseMock.setUserBan,
}));

import { appCodeOf } from "~/server/api/app-error";
import { aal2Session, callerAs, grantStaffForTest } from "~/server/api/test-session";
import type { SessionUser } from "~/server/auth";
import { db } from "~/server/db";
import {
  adEntries,
  adminAudit,
  campaigns,
  cosmetics,
  dailySubmissions,
  feedback,
  inventory,
  matchResults,
  playerBans,
  players,
  pointsLedger,
  sponsorRevocations,
} from "~/server/db/schema";
import { PRODUCTS } from "~/server/payments/products";
import { encodeCursor } from "./cursor";

const createdPlayers: string[] = [];
const createdCosmetics: string[] = [];
const createdCampaigns: string[] = [];

beforeEach(() => {
  supabaseMock.setUserBan.mockReset();
  supabaseMock.setUserBan.mockResolvedValue(undefined);
});

afterEach(async () => {
  for (const id of createdPlayers.splice(0)) {
    await db.delete(feedback).where(eq(feedback.ownerId, id));
    await db.delete(playerBans).where(eq(playerBans.playerId, id));
    await db.delete(adEntries).where(eq(adEntries.playerId, id));
    await db.delete(inventory).where(eq(inventory.playerId, id));
    await db.delete(sponsorRevocations).where(eq(sponsorRevocations.playerId, id));
    await db.delete(dailySubmissions).where(eq(dailySubmissions.playerId, id));
    await db.delete(matchResults).where(eq(matchResults.winnerId, id));
    await db.delete(players).where(eq(players.id, id));
  }
  for (const id of createdCampaigns.splice(0)) {
    await db.delete(campaigns).where(eq(campaigns.id, id));
  }
  for (const id of createdCosmetics.splice(0)) {
    await db.delete(cosmetics).where(eq(cosmetics.id, id));
  }
});

async function staffCaller() {
  const staffId = randomUUID();
  await grantStaffForTest(staffId);
  return { staffId, caller: callerAs(aal2Session(staffId)) };
}

async function createPlayer(handle: string, provider: string | null = "google") {
  const id = randomUUID();
  createdPlayers.push(id);
  await db.insert(players).values({ id, handle, linkedProvider: provider });
  return id;
}

const linkedSession = (id: string): SessionUser => ({
  id,
  linked: true,
  provider: "google",
  aal: "aal1",
  totpAt: null,
});

/** Calendar date `i` days after 2026-01-01, as the YYYY-MM-DD string the date columns use. */
const dayOf = (i: number) => new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10);

async function makeCosmetics(
  count: number,
  prefix: string,
  base: { rarity: string; obtain: string; kind?: string; sponsorTier?: string | null },
): Promise<string[]> {
  const ids = Array.from({ length: count }, (_, i) => `${prefix}-${i}`);
  await db.insert(cosmetics).values(
    ids.map((id) => ({
      id,
      kind: base.kind ?? "frame",
      name: `Item ${id}`,
      description: "Test item",
      image: "/cosmetics/doodle-box.svg",
      rarity: base.rarity,
      obtain: base.obtain,
      pricePoints: null,
      sponsorTier: base.sponsorTier ?? null,
      stock: null,
      endsAt: null,
    })),
  );
  createdCosmetics.push(...ids);
  return ids;
}

describe("admin user routes, points adjustment and bans", () => {
  it("looks up by handle prefix (case-insensitive) and exact id, and writes user.view on get", async () => {
    const { staffId, caller } = await staffCaller();
    const prefix = `Zeta${randomUUID().slice(0, 6)}`;
    const playerId = await createPlayer(`${prefix} Ghost`);

    const byPrefix = await caller.admin.users.lookup({ q: prefix.toLowerCase() });
    expect(byPrefix.items.map((u) => u.id)).toContain(playerId);

    const byId = await caller.admin.users.lookup({ q: playerId });
    expect(byId.items).toHaveLength(1);
    expect(byId.items[0]).toMatchObject({ id: playerId, linked: true, banned: false });

    const summary = await caller.admin.users.get({ userId: playerId });
    expect(summary.user.id).toBe(playerId);
    expect(summary.balance).toBe(0);
    expect(summary.role).toBeNull();

    const views = await db
      .select()
      .from(adminAudit)
      .where(
        and(
          eq(adminAudit.actorId, staffId),
          eq(adminAudit.action, "user.view"),
          eq(adminAudit.targetId, playerId),
        ),
      );
    expect(views).toHaveLength(1);

    const ledgerPage = await caller.admin.users.section({ userId: playerId, section: "ledger" });
    expect(ledgerPage).toEqual({ items: [], nextCursor: null });

    const viewsAfterSection = await db
      .select()
      .from(adminAudit)
      .where(
        and(
          eq(adminAudit.actorId, staffId),
          eq(adminAudit.action, "user.view"),
          eq(adminAudit.targetId, playerId),
        ),
      );
    expect(viewsAfterSection).toHaveLength(2);
    expect(viewsAfterSection[1]?.detail).toMatchObject({ section: "ledger", cursor: null });
  });

  it("adjustPoints is atomic with audit, idempotent on idempotencyKey, and refuses negative balance", async () => {
    const { staffId, caller } = await staffCaller();
    const playerId = await createPlayer(`Pts-${randomUUID().slice(0, 6)}`);
    const key = randomUUID();

    const first = await caller.admin.users.adjustPoints({
      userId: playerId,
      delta: 250,
      reason: "Compensating lost daily points",
      idempotencyKey: key,
    });
    expect(first.balance).toBe(250);
    expect(first.ledgerId).toBeGreaterThan(0);
    expect(first.auditId).toBeGreaterThan(0);

    // Repeat with same idempotencyKey returns stored result and inserts no second row (14.2)
    const second = await caller.admin.users.adjustPoints({
      userId: playerId,
      delta: 250,
      reason: "Compensating lost daily points",
      idempotencyKey: key,
    });
    expect(second).toEqual(first);

    // Reusing the same idempotencyKey with a different delta is rejected with CONFLICT
    await expect(
      caller.admin.users.adjustPoints({
        userId: playerId,
        delta: 100,
        reason: "Changed delta with same key",
        idempotencyKey: key,
      }),
    ).rejects.toMatchObject({ code: "CONFLICT" });

    const ledgerRows = await db
      .select()
      .from(pointsLedger)
      .where(and(eq(pointsLedger.playerId, playerId), eq(pointsLedger.reason, "admin_adjust")));
    expect(ledgerRows).toHaveLength(1);

    // Negative balance rejected (9.6) with current balance named
    await expect(
      caller.admin.users.adjustPoints({
        userId: playerId,
        delta: -300,
        reason: "Clawback exceeding balance",
        idempotencyKey: randomUUID(),
      }),
    ).rejects.toThrow("250");

    const audits = await db
      .select()
      .from(adminAudit)
      .where(
        and(
          eq(adminAudit.actorId, staffId),
          eq(adminAudit.action, "user.adjust_points"),
          eq(adminAudit.targetId, playerId),
        ),
      );
    expect(audits).toHaveLength(1);
  });

  it("bans and unbans a player, syncs Supabase, blocks player mutations with banned, and restores on unban", async () => {
    const { staffId, caller } = await staffCaller();
    const playerId = await createPlayer(`Ban-${randomUUID().slice(0, 6)}`);
    const playerCaller = callerAs(linkedSession(playerId));

    // Before ban, mutation succeeds
    await expect(
      playerCaller.feedback.submit({ kind: "idea", body: "Hello before ban", page: "/" }),
    ).resolves.toMatchObject({ success: true });

    // Ban player
    await expect(
      caller.admin.users.ban({ userId: playerId, reason: "Repeated harassment in lobby" }),
    ).resolves.toEqual({ banned: true });
    expect(supabaseMock.setUserBan).toHaveBeenCalledWith(playerId, true);

    // Banned player mutation fails with appCode "banned" (9.9, 14.3)
    const bannedErr = await playerCaller.feedback
      .submit({ kind: "idea", body: "Should be blocked", page: "/" })
      .catch((e: unknown) => e);
    expect(bannedErr).toMatchObject({ code: "FORBIDDEN" });
    expect(appCodeOf(bannedErr)).toBe("banned");

    // Read queries still work
    await expect(playerCaller.feedback.listMine()).resolves.toHaveLength(1);

    // Unban player
    await expect(
      caller.admin.users.unban({ userId: playerId, reason: "Appeal reviewed and approved" }),
    ).resolves.toEqual({ banned: false });
    expect(supabaseMock.setUserBan).toHaveBeenCalledWith(playerId, false);

    // Mutations work again after unban (14.3)
    await expect(
      playerCaller.feedback.submit({ kind: "idea", body: "Hello after unban", page: "/" }),
    ).resolves.toMatchObject({ success: true });

    const banAudits = await db
      .select()
      .from(adminAudit)
      .where(and(eq(adminAudit.actorId, staffId), eq(adminAudit.targetId, playerId)));
    expect(banAudits.filter((a) => a.action === "user.ban")).toHaveLength(2);
    expect(banAudits.filter((a) => a.action === "user.unban")).toHaveLength(2);
  });

  it("refuses self and other Admin targets with BAD_REQUEST (9.11)", async () => {
    const { staffId, caller } = await staffCaller();
    const otherStaff = await createPlayer(`Staff-${randomUUID().slice(0, 6)}`);
    await grantStaffForTest(otherStaff);
    await db
      .insert(players)
      .values({ id: SUPER_ADMIN_ID, handle: "Super Owner", linkedProvider: "google" })
      .onConflictDoNothing();

    for (const targetId of [staffId, otherStaff, SUPER_ADMIN_ID]) {
      await expect(
        caller.admin.users.adjustPoints({
          userId: targetId,
          delta: 100,
          reason: "Should be refused by guard",
          idempotencyKey: randomUUID(),
        }),
      ).rejects.toMatchObject({ code: "BAD_REQUEST" });

      await expect(
        caller.admin.users.ban({
          userId: targetId,
          reason: "Should be refused by guard",
        }),
      ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    }
  });

  it("recovers cleanly when Supabase ban/unban fails transiently, while rejecting clean duplicates with CONFLICT", async () => {
    const { caller } = await staffCaller();
    const playerId = await createPlayer(`Split-${randomUUID().slice(0, 6)}`);

    // First ban succeeds in DB then fails in Supabase
    supabaseMock.setUserBan.mockRejectedValueOnce(new Error("supabase unavailable"));
    await expect(
      caller.admin.users.ban({ userId: playerId, reason: "Transient Supabase failure test" }),
    ).rejects.toMatchObject({ code: "INTERNAL_SERVER_ERROR" });

    // Retrying ban recovers Supabase state without CONFLICT
    await expect(
      caller.admin.users.ban({ userId: playerId, reason: "Transient Supabase failure test" }),
    ).resolves.toEqual({ banned: true });

    // Clean duplicate ban returns CONFLICT
    await expect(
      caller.admin.users.ban({ userId: playerId, reason: "Already cleanly banned" }),
    ).rejects.toMatchObject({ code: "CONFLICT" });

    // First unban succeeds in DB then fails in Supabase
    supabaseMock.setUserBan.mockRejectedValueOnce(new Error("supabase unavailable"));
    await expect(
      caller.admin.users.unban({ userId: playerId, reason: "Transient Supabase unban test" }),
    ).rejects.toMatchObject({ code: "INTERNAL_SERVER_ERROR" });

    // Retrying unban completes Supabase sync
    await expect(
      caller.admin.users.unban({ userId: playerId, reason: "Transient Supabase unban test" }),
    ).resolves.toEqual({ banned: false });

    // Clean duplicate unban returns CONFLICT
    await expect(
      caller.admin.users.unban({ userId: playerId, reason: "Not banned anymore" }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
  });

  it("writes one signed ledger row per adjustment and refuses a non-admin before any write", async () => {
    const { staffId, caller } = await staffCaller();
    const playerId = await createPlayer(`Sign-${randomUUID().slice(0, 6)}`);
    const outsiderId = await createPlayer(`Outsider-${randomUUID().slice(0, 6)}`);

    await caller.admin.users.adjustPoints({
      userId: playerId,
      delta: 250,
      reason: "Credit for lost round",
      idempotencyKey: randomUUID(),
    });
    await caller.admin.users.adjustPoints({
      userId: playerId,
      delta: -100,
      reason: "Clawback for duplicate",
      idempotencyKey: randomUUID(),
    });

    const rows = await db
      .select({ delta: pointsLedger.delta })
      .from(pointsLedger)
      .where(and(eq(pointsLedger.playerId, playerId), eq(pointsLedger.reason, "admin_adjust")));
    expect(rows.map((r) => r.delta).sort((a, b) => a - b)).toEqual([-100, 250]);

    const summary = await caller.admin.users.get({ userId: playerId });
    expect(summary.balance).toBe(150);

    const outsider = callerAs(aal2Session(outsiderId));
    await expect(
      outsider.admin.users.adjustPoints({
        userId: playerId,
        delta: 999,
        reason: "Self grant attempt",
        idempotencyKey: randomUUID(),
      }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(
      outsider.admin.users.ban({ userId: playerId, reason: "Ban attempt by a player" }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });

    expect(supabaseMock.setUserBan).not.toHaveBeenCalled();
    const after = await caller.admin.users.get({ userId: playerId });
    expect(after.balance).toBe(150);
    const audits = await db
      .select({ id: adminAudit.id })
      .from(adminAudit)
      .where(
        and(
          eq(adminAudit.actorId, staffId),
          eq(adminAudit.action, "user.adjust_points"),
          eq(adminAudit.targetId, playerId),
        ),
      );
    expect(audits).toHaveLength(2);
  });

  it("returns NOT_FOUND for an unknown player on adjust, ban, get and section", async () => {
    const { caller } = await staffCaller();
    const missing = randomUUID();
    await expect(
      caller.admin.users.adjustPoints({
        userId: missing,
        delta: 5,
        reason: "Unknown player",
        idempotencyKey: randomUUID(),
      }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(
      caller.admin.users.ban({ userId: missing, reason: "Unknown player ban" }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(caller.admin.users.get({ userId: missing })).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    await expect(
      caller.admin.users.section({ userId: missing, section: "ledger" }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(supabaseMock.setUserBan).not.toHaveBeenCalled();
  });

  it("pages the points ledger: full page with a cursor, last page with null, no overlap, and only this player's rows", async () => {
    const { caller } = await staffCaller();
    const playerId = await createPlayer(`Led-${randomUUID().slice(0, 6)}`);
    const otherId = await createPlayer(`LedOther-${randomUUID().slice(0, 6)}`);
    await db.insert(pointsLedger).values([
      ...Array.from({ length: ADMIN_PAGE_SIZE + 1 }, () => ({
        playerId,
        delta: 1,
        reason: "admin_adjust",
      })),
      ...Array.from({ length: 3 }, () => ({ playerId: otherId, delta: 9, reason: "admin_adjust" })),
    ]);

    const first = await caller.admin.users.section({ userId: playerId, section: "ledger" });
    expect(first.items).toHaveLength(ADMIN_PAGE_SIZE);
    expect(first.nextCursor).not.toBeNull();
    const second = await caller.admin.users.section({
      userId: playerId,
      section: "ledger",
      cursor: first.nextCursor ?? undefined,
    });
    // 51 of this player's rows; the other player's 3 rows must not be counted.
    expect(second.items).toHaveLength(1);
    expect(second.nextCursor).toBeNull();

    const firstIds = (first.items as Array<{ id: number; delta: number }>).map((r) => r.id);
    const [lastRow] = second.items as Array<{ id: number; delta: number }>;
    expect(firstIds).toEqual([...firstIds].sort((a, b) => b - a));
    expect(lastRow?.id).toBeLessThan(Math.min(...firstIds));
    expect(lastRow?.delta).toBe(1);
  });

  it("pages daily submissions per date and sums depth across rounds of the same date", async () => {
    const { caller } = await staffCaller();
    const playerId = await createPlayer(`Day-${randomUUID().slice(0, 6)}`);
    const rows = Array.from({ length: ADMIN_PAGE_SIZE + 1 }, (_, i) => ({
      playerId,
      date: dayOf(i),
      round: 1,
      confidence: 0.5,
      valid: true,
      depth: i + 1,
    }));
    rows.push({ playerId, date: dayOf(0), round: 2, confidence: 0.5, valid: true, depth: 10 });
    await db.insert(dailySubmissions).values(rows);

    const first = await caller.admin.users.section({ userId: playerId, section: "daily" });
    expect(first.items).toHaveLength(ADMIN_PAGE_SIZE);
    expect(first.items[0]).toMatchObject({ date: dayOf(50), roundsPlayed: 1, totalMetres: 51 });
    expect(first.nextCursor).not.toBeNull();

    const second = await caller.admin.users.section({
      userId: playerId,
      section: "daily",
      cursor: first.nextCursor ?? undefined,
    });
    expect(second.items).toEqual([{ date: dayOf(0), roundsPlayed: 2, totalMetres: 11 }]);
    expect(second.nextCursor).toBeNull();
  });

  it("pages match results for this player only, with defaults when standings lack placement and points", async () => {
    const { caller } = await staffCaller();
    const playerId = await createPlayer(`Match-${randomUUID().slice(0, 6)}`);
    const rivalId = await createPlayer(`Rival-${randomUUID().slice(0, 6)}`);
    const tag = randomUUID().slice(0, 8);
    const rows = Array.from({ length: ADMIN_PAGE_SIZE + 1 }, (_, i) => ({
      matchId: `m-${tag}-${i}`,
      roomCode: "ABCD",
      endedAt: new Date(Date.UTC(2026, 0, 1) + i * 60_000),
      winnerId: i % 2 === 0 ? playerId : rivalId,
      standings:
        i === 0
          ? [{ playerId }]
          : [
              { playerId, placement: 2, points: 5 },
              { playerId: rivalId, placement: 1, points: 9 },
            ],
    }));
    // A match this player is not in must not appear in their list.
    rows.push({
      matchId: `m-${tag}-rival-only`,
      roomCode: "WXYZ",
      endedAt: new Date(Date.UTC(2026, 1, 1)),
      winnerId: rivalId,
      standings: [{ playerId: rivalId, placement: 1, points: 9 }],
    });
    await db.insert(matchResults).values(rows);

    const first = await caller.admin.users.section({ userId: playerId, section: "matches" });
    expect(first.items).toHaveLength(ADMIN_PAGE_SIZE);
    expect(first.items[0]).toMatchObject({
      matchId: `m-${tag}-50`,
      roomCode: "ABCD",
      placement: 2,
      points: 5,
      won: true,
    });

    const second = await caller.admin.users.section({
      userId: playerId,
      section: "matches",
      cursor: first.nextCursor ?? undefined,
    });
    expect(second.items).toHaveLength(1);
    expect(second.nextCursor).toBeNull();
    expect(second.items[0]).toMatchObject({
      matchId: `m-${tag}-0`,
      placement: 1,
      points: 0,
      won: true,
    });
  });

  it("pages owned inventory and reports revoked and suspended rows", async () => {
    const { caller } = await staffCaller();
    const playerId = await createPlayer(`Inv-${randomUUID().slice(0, 6)}`);
    const ids = await makeCosmetics(ADMIN_PAGE_SIZE + 1, `inv-${randomUUID().slice(0, 8)}`, {
      rarity: "common",
      obtain: "starter",
    });
    await db.insert(inventory).values(
      ids.map((cosmeticId, i) => ({
        playerId,
        cosmeticId,
        source: "starter",
        revokedAt: i === 0 ? new Date("2026-03-01T00:00:00.000Z") : null,
        suspendedAt: i === 1 ? new Date("2026-03-02T00:00:00.000Z") : null,
      })),
    );

    const first = await caller.admin.users.section({ userId: playerId, section: "inventory" });
    expect(first.items).toHaveLength(ADMIN_PAGE_SIZE);
    expect(first.nextCursor).not.toBeNull();
    const second = await caller.admin.users.section({
      userId: playerId,
      section: "inventory",
      cursor: first.nextCursor ?? undefined,
    });
    expect(second.items).toHaveLength(1);
    expect(second.nextCursor).toBeNull();

    // Oldest row (inserted first, so last in the newest-first order) is the revoked one.
    const seen = [...first.items, ...second.items] as Array<{
      cosmeticId: string;
      revokedAt: string | null;
      suspendedAt: string | null;
    }>;
    expect(new Set(seen.map((r) => r.cosmeticId)).size).toBe(ADMIN_PAGE_SIZE + 1);
    expect(seen.find((r) => r.cosmeticId === ids[0])).toMatchObject({
      revokedAt: "2026-03-01T00:00:00.000Z",
      suspendedAt: null,
    });
    expect(seen.find((r) => r.cosmeticId === ids[1])).toMatchObject({
      revokedAt: null,
      suspendedAt: "2026-03-02T00:00:00.000Z",
    });
  });

  it("pages sponsor orders once per order id and maps paid, refunded, disputed and revocation-only rows", async () => {
    const { caller } = await staffCaller();
    const playerId = await createPlayer(`Ord-${randomUUID().slice(0, 6)}`);
    const sponsorBase = { rarity: "unobtainable", obtain: "sponsor", kind: "character" };
    const usd2 = await makeCosmetics(ADMIN_PAGE_SIZE - 1, `ord2-${randomUUID().slice(0, 8)}`, {
      ...sponsorBase,
      sponsorTier: "usd-2",
    });
    const [usd10Cos = ""] = await makeCosmetics(1, `ord10-${randomUUID().slice(0, 8)}`, {
      ...sponsorBase,
      sponsorTier: "usd-10",
    });
    const [refundedCos = "", disputedCos = ""] = await makeCosmetics(
      2,
      `ordx-${randomUUID().slice(0, 8)}`,
      { ...sponsorBase, sponsorTier: "usd-2" },
    );
    const paidUsd2Order = randomUUID();
    const paidUsd10Order = randomUUID();
    const refundedOrder = randomUUID();
    const disputedOrder = randomUUID();
    const revocationOnlyOrder = randomUUID();

    // 49 paid usd-2 + 1 paid usd-10 + 1 refunded + 1 disputed = 52 inventory orders.
    await db.insert(inventory).values([
      ...usd2.map((cosmeticId, i) => ({
        playerId,
        cosmeticId,
        source: "sponsor",
        orderId: i === 0 ? paidUsd2Order : randomUUID(),
        revokedAt: null,
        suspendedAt: null,
      })),
      {
        playerId,
        cosmeticId: usd10Cos,
        source: "sponsor",
        orderId: paidUsd10Order,
        revokedAt: null,
        suspendedAt: null,
      },
      {
        playerId,
        cosmeticId: refundedCos,
        source: "sponsor",
        orderId: refundedOrder,
        revokedAt: new Date("2026-04-01T00:00:00.000Z"),
        suspendedAt: null,
      },
      {
        playerId,
        cosmeticId: disputedCos,
        source: "sponsor",
        orderId: disputedOrder,
        revokedAt: null,
        suspendedAt: new Date("2026-04-02T00:00:00.000Z"),
      },
    ]);
    // Refund recorded for an order already in inventory must not appear twice; a revocation with no inventory row must.
    await db.insert(sponsorRevocations).values([
      { orderId: refundedOrder, playerId },
      { orderId: revocationOnlyOrder, playerId },
    ]);

    const first = await caller.admin.users.section({ userId: playerId, section: "orders" });
    expect(first.items).toHaveLength(ADMIN_PAGE_SIZE);
    expect(first.nextCursor).not.toBeNull();
    const second = await caller.admin.users.section({
      userId: playerId,
      section: "orders",
      cursor: first.nextCursor ?? undefined,
    });
    expect(second.nextCursor).toBeNull();

    type Order = {
      orderId: string;
      tier: string;
      status: string;
      amountMinor: number;
      currency: string;
    };
    const all = [...first.items, ...second.items] as Order[];
    // 52 inventory orders plus one revocation-only order; the refunded one is counted once.
    expect(all).toHaveLength(53);
    expect(new Set(all.map((o) => o.orderId)).size).toBe(all.length);

    const byId = new Map(all.map((o) => [o.orderId, o]));
    expect(byId.get(paidUsd2Order)).toMatchObject({
      tier: "usd-2",
      status: "paid",
      amountMinor: PRODUCTS.sponsor_usd_2.amountMinor,
      currency: PRODUCTS.sponsor_usd_2.currency,
    });
    expect(byId.get(paidUsd10Order)).toMatchObject({
      tier: "usd-10",
      status: "paid",
      amountMinor: PRODUCTS.sponsor_usd_10.amountMinor,
    });
    expect(byId.get(refundedOrder)).toMatchObject({ tier: "usd-2", status: "refunded" });
    expect(byId.get(disputedOrder)).toMatchObject({ tier: "usd-2", status: "disputed" });
    expect(byId.get(revocationOnlyOrder)).toEqual({
      orderId: revocationOnlyOrder,
      tier: "unknown",
      status: "refunded",
      amountMinor: 0,
      currency: "USD",
      createdAt: expect.any(String),
    });
  });

  it("pages feedback newest first and reports handledAt", async () => {
    const { caller } = await staffCaller();
    const playerId = await createPlayer(`Fb-${randomUUID().slice(0, 6)}`);
    await db.insert(feedback).values(
      Array.from({ length: ADMIN_PAGE_SIZE + 1 }, (_, i) => ({
        ownerId: playerId,
        kind: "idea",
        body: `Note ${i}`,
        page: "/",
        score: null,
        handledAt: i === 0 ? new Date("2026-05-01T00:00:00.000Z") : null,
      })),
    );

    const first = await caller.admin.users.section({ userId: playerId, section: "feedback" });
    expect(first.items).toHaveLength(ADMIN_PAGE_SIZE);
    const second = await caller.admin.users.section({
      userId: playerId,
      section: "feedback",
      cursor: first.nextCursor ?? undefined,
    });
    expect(second.items).toHaveLength(1);
    expect(second.nextCursor).toBeNull();
    expect(second.items[0]).toMatchObject({
      body: "Note 0",
      kind: "idea",
      handledAt: "2026-05-01T00:00:00.000Z",
    });
  });

  it("pages past bans newest first with lift details", async () => {
    const { caller } = await staffCaller();
    const playerId = await createPlayer(`Bn-${randomUUID().slice(0, 6)}`);
    const liftedBy = randomUUID();
    await db.insert(playerBans).values(
      Array.from({ length: ADMIN_PAGE_SIZE + 1 }, (_, i) => ({
        playerId,
        reason: `Ban ${i}`,
        bannedBy: liftedBy,
        liftedBy,
        liftedAt: new Date("2026-06-01T00:00:00.000Z"),
        liftReason: "Appeal approved",
      })),
    );

    const first = await caller.admin.users.section({ userId: playerId, section: "bans" });
    expect(first.items).toHaveLength(ADMIN_PAGE_SIZE);
    const second = await caller.admin.users.section({
      userId: playerId,
      section: "bans",
      cursor: first.nextCursor ?? undefined,
    });
    expect(second.items).toHaveLength(1);
    expect(second.nextCursor).toBeNull();
    expect(second.items[0]).toMatchObject({
      reason: "Ban 0",
      liftedBy,
      liftedAt: "2026-06-01T00:00:00.000Z",
      liftReason: "Appeal approved",
    });
  });

  it("pages ad entries that share a timestamp without repeating or skipping any", async () => {
    const { caller } = await staffCaller();
    const playerId = await createPlayer(`Ad-${randomUUID().slice(0, 6)}`);
    const inserted = await db
      .insert(campaigns)
      .values(
        Array.from({ length: ADMIN_PAGE_SIZE + 1 }, (_, i) => ({
          description: `Request ${i}`,
          startsAt: new Date("2026-05-01T00:00:00.000Z"),
          endsAt: new Date("2026-05-08T00:00:00.000Z"),
          votingEndsAt: new Date("2026-05-09T00:00:00.000Z"),
          slots: 3,
        })),
      )
      .returning({ id: campaigns.id });
    createdCampaigns.push(...inserted.map((c) => c.id));
    const sameMoment = new Date("2026-05-02T00:00:00.000Z");
    await db.insert(adEntries).values(
      inserted.map((c) => ({
        campaignId: c.id,
        playerId,
        strokes: [],
        moderationState: "approved",
        createdAt: sameMoment,
      })),
    );

    const first = await caller.admin.users.section({ userId: playerId, section: "entries" });
    expect(first.items).toHaveLength(ADMIN_PAGE_SIZE);
    expect(first.nextCursor).not.toBeNull();
    const second = await caller.admin.users.section({
      userId: playerId,
      section: "entries",
      cursor: first.nextCursor ?? undefined,
    });
    expect(second.items).toHaveLength(1);
    expect(second.nextCursor).toBeNull();

    const rows = [...first.items, ...second.items] as Array<{ adId: string; campaignId: string }>;
    expect(new Set(rows.map((r) => r.adId)).size).toBe(ADMIN_PAGE_SIZE + 1);
    expect(new Set(rows.map((r) => r.campaignId))).toEqual(new Set(inserted.map((c) => c.id)));
    expect(second.items[0]).toMatchObject({ state: "approved", pinned: false, place: null });
  });

  it("rejects a tampered or wrong-shape section cursor with BAD_REQUEST", async () => {
    const { caller } = await staffCaller();
    const playerId = await createPlayer(`Tam-${randomUUID().slice(0, 6)}`);

    // A daily cursor (date) sent to the ledger section, which expects an id.
    await expect(
      caller.admin.users.section({
        userId: playerId,
        section: "ledger",
        cursor: encodeCursor({ date: dayOf(0) }),
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(
      caller.admin.users.section({ userId: playerId, section: "ledger", cursor: "not-a-cursor!" }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(
      caller.admin.users.section({
        userId: playerId,
        section: "entries",
        cursor: encodeCursor({ id: 1 }),
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it("looks up users with paging, treats LIKE wildcards literally, and flags a banned user", async () => {
    const { caller } = await staffCaller();
    const prefix = `Lk${randomUUID().slice(0, 6)}`;
    const ids: string[] = [];
    for (let i = 0; i < ADMIN_PAGE_SIZE + 1; i++) {
      ids.push(await createPlayer(`${prefix}-${i}`));
    }
    await caller.admin.users.ban({ userId: ids[0] as string, reason: "Lookup banned flag test" });

    const first = await caller.admin.users.lookup({ q: prefix.toUpperCase() });
    expect(first.items).toHaveLength(ADMIN_PAGE_SIZE);
    expect(first.nextCursor).not.toBeNull();
    const second = await caller.admin.users.lookup({
      q: prefix.toUpperCase(),
      cursor: first.nextCursor ?? undefined,
    });
    expect(second.items).toHaveLength(1);
    expect(second.nextCursor).toBeNull();

    const all = [...first.items, ...second.items];
    expect(new Set(all.map((u) => u.id))).toEqual(new Set(ids));
    expect(all.find((u) => u.id === ids[0])).toMatchObject({ banned: true });
    expect(all.filter((u) => u.banned)).toHaveLength(1);

    await expect(caller.admin.users.lookup({ q: "%" })).resolves.toEqual({
      items: [],
      nextCursor: null,
    });
    await expect(caller.admin.users.lookup({ q: "_" })).resolves.toEqual({
      items: [],
      nextCursor: null,
    });
    await expect(caller.admin.users.lookup({ q: randomUUID() })).resolves.toEqual({
      items: [],
      nextCursor: null,
    });
    await expect(caller.admin.users.lookup({ cursor: "garbage" })).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });
  });
});
