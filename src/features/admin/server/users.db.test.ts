import { randomUUID } from "node:crypto";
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
import { adminAudit, feedback, playerBans, players, pointsLedger } from "~/server/db/schema";

const createdPlayers: string[] = [];

beforeEach(() => {
  supabaseMock.setUserBan.mockReset();
  supabaseMock.setUserBan.mockResolvedValue(undefined);
});

afterEach(async () => {
  for (const id of createdPlayers.splice(0)) {
    await db.delete(feedback).where(eq(feedback.ownerId, id));
    await db.delete(playerBans).where(eq(playerBans.playerId, id));
    await db.delete(players).where(eq(players.id, id));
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
});
