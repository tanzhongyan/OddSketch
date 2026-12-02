import {
  ADMIN_PAGE_SIZE,
  type AdminRole,
  dateSchema,
  type OrderStatus,
  routeContract,
  timestampSchema,
  type UserRow,
  type UserSectionName,
  type UserSectionRow,
  type UserSummary,
  uuidSchema,
} from "@repo/shared/contract";
import { TRPCError } from "@trpc/server";
import { and, desc, eq, inArray, isNull, lt, sql } from "drizzle-orm";
import { z } from "zod";
import { balanceOf, type Tx } from "~/features/points";
import { limits } from "~/server/api/rate-limit";
import { adminProcedure } from "~/server/api/trpc";
import { superAdminIds } from "~/server/auth/admin";
import { recordAudit } from "~/server/auth/audit";
import { setUserBan } from "~/server/auth/supabase-admin";
import type { Db } from "~/server/db";
import {
  adEntries,
  adminAllowlist,
  adminAudit,
  cosmetics,
  dailySubmissions,
  feedback,
  inventory,
  matchResults,
  playerBans,
  players,
  pointsLedger,
  sponsorRevocations,
  votes,
} from "~/server/db/schema";
import { logError } from "~/server/log";
import { PRODUCTS } from "~/server/payments/products";
import { decodeCursor, encodeCursor } from "./cursor";

const consoleRoute = adminProcedure.use(limits.admin);

const numCursorSchema = z.strictObject({ id: z.number().int() });
const dateCursorSchema = z.strictObject({ date: dateSchema });
const timeUuidCursorSchema = z.strictObject({ at: timestampSchema, id: z.uuid() });
const orderCursorSchema = z.strictObject({
  at: timestampSchema,
  orderId: z.string().min(1).max(128),
});

const TIER_TO_PRODUCT = {
  "sgd-5": PRODUCTS.sponsor_sgd_5,
  "sgd-15": PRODUCTS.sponsor_sgd_15,
  "sgd-50": PRODUCTS.sponsor_sgd_50,
} as const;

async function targetAdminRole(db: Db | Tx, userId: string): Promise<AdminRole | null> {
  if (superAdminIds().includes(userId)) return "super_admin";
  const [staff] = await db
    .select({ userId: adminAllowlist.userId })
    .from(adminAllowlist)
    .where(eq(adminAllowlist.userId, userId));
  return staff ? "staff" : null;
}

async function assertNotSelfOrAdmin(db: Db | Tx, actorId: string, targetId: string): Promise<void> {
  if (actorId === targetId) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "Cannot target your own account" });
  }
  const role = await targetAdminRole(db, targetId);
  if (role !== null) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "Cannot target another admin" });
  }
}

async function hasUnresolvedSupabaseFailure(
  tx: Db | Tx,
  action: "user.ban" | "user.unban",
  userId: string,
): Promise<boolean> {
  const [latest] = await tx
    .select({ result: adminAudit.result, detail: adminAudit.detail })
    .from(adminAudit)
    .where(and(eq(adminAudit.action, action), eq(adminAudit.targetId, userId)))
    .orderBy(desc(adminAudit.id))
    .limit(1);
  if (latest?.result !== "error") return false;
  const detail =
    latest.detail && typeof latest.detail === "object" && !Array.isArray(latest.detail)
      ? (latest.detail as Record<string, unknown>)
      : null;
  return detail?.phase === "supabase";
}

async function openBannedSet(db: Db, ids: readonly string[]): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  const rows = await db
    .select({ playerId: playerBans.playerId })
    .from(playerBans)
    .where(and(inArray(playerBans.playerId, [...ids]), isNull(playerBans.liftedAt)));
  return new Set(rows.map((r) => r.playerId));
}

function toUserRow(row: typeof players.$inferSelect, banned: boolean): UserRow {
  return {
    id: row.id,
    handle: row.handle,
    linked: row.linkedProvider !== null,
    provider: row.linkedProvider,
    createdAt: row.createdAt.toISOString(),
    banned,
  };
}

async function loadLedgerSection(db: Db, userId: string, cursor?: string) {
  const after = cursor ? decodeCursor(cursor, numCursorSchema) : null;
  const rows = await db
    .select()
    .from(pointsLedger)
    .where(
      after
        ? and(eq(pointsLedger.playerId, userId), lt(pointsLedger.id, after.id))
        : eq(pointsLedger.playerId, userId),
    )
    .orderBy(desc(pointsLedger.id))
    .limit(ADMIN_PAGE_SIZE + 1);

  const hasMore = rows.length > ADMIN_PAGE_SIZE;
  const page = hasMore ? rows.slice(0, ADMIN_PAGE_SIZE) : rows;
  const last = page.at(-1);
  return {
    items: page.map((r) => ({
      id: r.id,
      delta: r.delta,
      reason: r.reason,
      refKey: r.refKey,
      createdAt: r.createdAt.toISOString(),
    })),
    nextCursor: hasMore && last ? encodeCursor({ id: last.id }) : null,
  };
}

async function loadDailySection(db: Db, userId: string, cursor?: string) {
  const after = cursor ? decodeCursor(cursor, dateCursorSchema) : null;
  const rows = await db
    .select({
      date: dailySubmissions.date,
      roundsPlayed: sql<number>`count(*)::int`,
      totalMetres: sql<number>`coalesce(sum(${dailySubmissions.depth}), 0)::int`,
    })
    .from(dailySubmissions)
    .where(
      after
        ? and(eq(dailySubmissions.playerId, userId), lt(dailySubmissions.date, after.date))
        : eq(dailySubmissions.playerId, userId),
    )
    .groupBy(dailySubmissions.date)
    .orderBy(desc(dailySubmissions.date))
    .limit(ADMIN_PAGE_SIZE + 1);

  const hasMore = rows.length > ADMIN_PAGE_SIZE;
  const page = hasMore ? rows.slice(0, ADMIN_PAGE_SIZE) : rows;
  const last = page.at(-1);
  return {
    items: page,
    nextCursor: hasMore && last ? encodeCursor({ date: last.date }) : null,
  };
}

async function loadMatchesSection(db: Db, userId: string, cursor?: string) {
  const after = cursor ? decodeCursor(cursor, numCursorSchema) : null;
  const rows = await db
    .select({
      id: matchResults.id,
      matchId: matchResults.matchId,
      roomCode: matchResults.roomCode,
      endedAt: matchResults.endedAt,
      winnerId: matchResults.winnerId,
      standings: matchResults.standings,
    })
    .from(matchResults)
    .where(
      and(
        sql`exists (
          select 1 from jsonb_array_elements(${matchResults.standings}) elem
          where elem->>'playerId' = ${userId}
        )`,
        after ? lt(matchResults.id, after.id) : undefined,
      ),
    )
    .orderBy(desc(matchResults.id))
    .limit(ADMIN_PAGE_SIZE + 1);

  const hasMore = rows.length > ADMIN_PAGE_SIZE;
  const page = hasMore ? rows.slice(0, ADMIN_PAGE_SIZE) : rows;
  const last = page.at(-1);
  return {
    items: page.map((row) => {
      const standings = Array.isArray(row.standings)
        ? (row.standings as Array<{ playerId?: string; placement?: number; points?: number }>)
        : [];
      const mine = standings.find((s) => s.playerId === userId);
      return {
        matchId: row.matchId,
        roomCode: row.roomCode,
        endedAt: row.endedAt.toISOString(),
        placement: typeof mine?.placement === "number" ? mine.placement : 1,
        points: typeof mine?.points === "number" ? mine.points : 0,
        won: row.winnerId === userId,
      };
    }),
    nextCursor: hasMore && last ? encodeCursor({ id: last.id }) : null,
  };
}

async function loadEntriesSection(db: Db, userId: string, cursor?: string) {
  const after = cursor ? decodeCursor(cursor, timeUuidCursorSchema) : null;
  const createdIso = sql<string>`to_char(${adEntries.createdAt} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`;
  const rows = await db
    .select({
      adId: adEntries.id,
      campaignId: adEntries.campaignId,
      state: adEntries.moderationState,
      pinned: adEntries.pinned,
      place: adEntries.place,
      createdAt: adEntries.createdAt,
      createdIso,
    })
    .from(adEntries)
    .where(
      and(
        eq(adEntries.playerId, userId),
        after
          ? sql`(${adEntries.createdAt} < ${after.at}::timestamptz or (${adEntries.createdAt} = ${after.at}::timestamptz and ${adEntries.id} < ${after.id}::uuid))`
          : undefined,
      ),
    )
    .orderBy(desc(adEntries.createdAt), desc(adEntries.id))
    .limit(ADMIN_PAGE_SIZE + 1);

  const hasMore = rows.length > ADMIN_PAGE_SIZE;
  const page = hasMore ? rows.slice(0, ADMIN_PAGE_SIZE) : rows;
  const last = page.at(-1);
  return {
    items: page.map((r) => ({
      adId: r.adId,
      campaignId: r.campaignId,
      state: r.state as "pending" | "approved" | "rejected" | "hidden",
      pinned: r.pinned,
      place: r.place,
      createdAt: r.createdAt.toISOString(),
    })),
    nextCursor: hasMore && last ? encodeCursor({ at: last.createdIso, id: last.adId }) : null,
  };
}

async function loadInventorySection(db: Db, userId: string, cursor?: string) {
  const after = cursor ? decodeCursor(cursor, numCursorSchema) : null;
  const rows = await db
    .select()
    .from(inventory)
    .where(
      after
        ? and(eq(inventory.playerId, userId), lt(inventory.id, after.id))
        : eq(inventory.playerId, userId),
    )
    .orderBy(desc(inventory.id))
    .limit(ADMIN_PAGE_SIZE + 1);

  const hasMore = rows.length > ADMIN_PAGE_SIZE;
  const page = hasMore ? rows.slice(0, ADMIN_PAGE_SIZE) : rows;
  const last = page.at(-1);
  return {
    items: page.map((r) => ({
      cosmeticId: r.cosmeticId,
      source: r.source as "starter" | "shop" | "sponsor" | "campaign" | "event",
      revokedAt: r.revokedAt ? r.revokedAt.toISOString() : null,
      suspendedAt: r.suspendedAt ? r.suspendedAt.toISOString() : null,
      createdAt: r.createdAt.toISOString(),
    })),
    nextCursor: hasMore && last ? encodeCursor({ id: last.id }) : null,
  };
}

async function loadOrdersSection(db: Db, userId: string, cursor?: string) {
  const after = cursor ? decodeCursor(cursor, orderCursorSchema) : null;
  const afterAt = after ? new Date(after.at).toISOString() : null;

  const [invRows, revRows] = await Promise.all([
    db
      .select({
        orderId: inventory.orderId,
        tier: cosmetics.sponsorTier,
        revokedAt: inventory.revokedAt,
        suspendedAt: inventory.suspendedAt,
        createdAt: inventory.createdAt,
      })
      .from(inventory)
      .innerJoin(cosmetics, eq(cosmetics.id, inventory.cosmeticId))
      .where(and(eq(inventory.playerId, userId), eq(inventory.source, "sponsor")))
      .orderBy(desc(inventory.createdAt)),
    db
      .select({
        orderId: sponsorRevocations.orderId,
        createdAt: sponsorRevocations.createdAt,
      })
      .from(sponsorRevocations)
      .where(eq(sponsorRevocations.playerId, userId)),
  ]);

  const seen = new Set<string>();
  const all: Array<{
    orderId: string;
    tier: string;
    status: OrderStatus;
    amountMinor: number;
    currency: string;
    createdAt: string;
  }> = [];

  for (const row of invRows) {
    if (!row.orderId) continue;
    seen.add(row.orderId);
    const tier = row.tier ?? "sgd-5";
    const product = TIER_TO_PRODUCT[tier as keyof typeof TIER_TO_PRODUCT];
    const status: OrderStatus = row.revokedAt ? "refunded" : row.suspendedAt ? "disputed" : "paid";
    all.push({
      orderId: row.orderId,
      tier,
      status,
      amountMinor: product?.amountMinor ?? 0,
      currency: product?.currency ?? "SGD",
      createdAt: row.createdAt.toISOString(),
    });
  }

  for (const rev of revRows) {
    if (seen.has(rev.orderId)) continue;
    all.push({
      orderId: rev.orderId,
      tier: "unknown",
      status: "refunded",
      amountMinor: 0,
      currency: "SGD",
      createdAt: rev.createdAt.toISOString(),
    });
  }

  all.sort((a, b) =>
    a.createdAt < b.createdAt
      ? 1
      : a.createdAt > b.createdAt
        ? -1
        : a.orderId < b.orderId
          ? -1
          : a.orderId > b.orderId
            ? 1
            : 0,
  );
  const filtered =
    after && afterAt
      ? all.filter(
          (item) =>
            item.createdAt < afterAt ||
            (item.createdAt === afterAt && item.orderId > after.orderId),
        )
      : all;
  const slice = filtered.slice(0, ADMIN_PAGE_SIZE + 1);
  const hasMore = slice.length > ADMIN_PAGE_SIZE;
  const page = hasMore ? slice.slice(0, ADMIN_PAGE_SIZE) : slice;
  const last = page.at(-1);
  return {
    items: page,
    nextCursor:
      hasMore && last ? encodeCursor({ at: last.createdAt, orderId: last.orderId }) : null,
  };
}

async function loadFeedbackSection(db: Db, userId: string, cursor?: string) {
  const after = cursor ? decodeCursor(cursor, numCursorSchema) : null;
  const rows = await db
    .select()
    .from(feedback)
    .where(
      after
        ? and(eq(feedback.ownerId, userId), lt(feedback.id, after.id))
        : eq(feedback.ownerId, userId),
    )
    .orderBy(desc(feedback.id))
    .limit(ADMIN_PAGE_SIZE + 1);

  const hasMore = rows.length > ADMIN_PAGE_SIZE;
  const page = hasMore ? rows.slice(0, ADMIN_PAGE_SIZE) : rows;
  const last = page.at(-1);
  return {
    items: page.map((r) => ({
      id: r.id,
      kind: r.kind as "bug" | "idea" | "praise" | "rating",
      score: r.score,
      body: r.body,
      page: r.page,
      createdAt: r.createdAt.toISOString(),
      handledAt: r.handledAt ? r.handledAt.toISOString() : null,
    })),
    nextCursor: hasMore && last ? encodeCursor({ id: last.id }) : null,
  };
}

async function loadBansSection(db: Db, userId: string, cursor?: string) {
  const after = cursor ? decodeCursor(cursor, numCursorSchema) : null;
  const rows = await db
    .select()
    .from(playerBans)
    .where(
      after
        ? and(eq(playerBans.playerId, userId), lt(playerBans.id, after.id))
        : eq(playerBans.playerId, userId),
    )
    .orderBy(desc(playerBans.id))
    .limit(ADMIN_PAGE_SIZE + 1);

  const hasMore = rows.length > ADMIN_PAGE_SIZE;
  const page = hasMore ? rows.slice(0, ADMIN_PAGE_SIZE) : rows;
  const last = page.at(-1);
  return {
    items: page.map((r) => ({
      id: r.id,
      reason: r.reason,
      bannedBy: r.bannedBy,
      bannedAt: r.bannedAt.toISOString(),
      liftedBy: r.liftedBy,
      liftedAt: r.liftedAt ? r.liftedAt.toISOString() : null,
      liftReason: r.liftReason,
    })),
    nextCursor: hasMore && last ? encodeCursor({ id: last.id }) : null,
  };
}

/** User lookup, inspection, manual points adjustment and ban management routes. */
export const userRoutes = {
  lookup: consoleRoute
    .input(routeContract["admin.users.lookup"].input)
    .output(routeContract["admin.users.lookup"].output)
    .query(async ({ ctx, input }) => {
      const q = input.q?.trim() ?? "";
      const after = input.cursor ? decodeCursor(input.cursor, timeUuidCursorSchema) : null;
      const createdIso = sql<string>`to_char(${players.createdAt} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`;

      const conditions = [];
      if (q.length > 0) {
        if (uuidSchema.safeParse(q).success) {
          conditions.push(eq(players.id, q));
        } else {
          const escaped = q.replace(/[\\%_]/g, "\\$&").toLowerCase();
          conditions.push(sql`lower(${players.handle}) like ${`${escaped}%`} escape '\\'`);
        }
      }
      if (after) {
        conditions.push(
          sql`(${players.createdAt} < ${after.at}::timestamptz or (${players.createdAt} = ${after.at}::timestamptz and ${players.id} < ${after.id}::uuid))`,
        );
      }

      const rows = await ctx.db
        .select({ row: players, createdIso })
        .from(players)
        .where(conditions.length > 0 ? and(...conditions) : undefined)
        .orderBy(desc(players.createdAt), desc(players.id))
        .limit(ADMIN_PAGE_SIZE + 1);

      const hasMore = rows.length > ADMIN_PAGE_SIZE;
      const page = hasMore ? rows.slice(0, ADMIN_PAGE_SIZE) : rows;
      const banned = await openBannedSet(
        ctx.db,
        page.map((r) => r.row.id),
      );
      const last = page.at(-1);

      return {
        items: page.map((r) => toUserRow(r.row, banned.has(r.row.id))),
        nextCursor: hasMore && last ? encodeCursor({ at: last.createdIso, id: last.row.id }) : null,
      };
    }),

  get: consoleRoute
    .input(routeContract["admin.users.get"].input)
    .output(routeContract["admin.users.get"].output)
    .query(async ({ ctx, input }): Promise<UserSummary> => {
      const [player] = await ctx.db.select().from(players).where(eq(players.id, input.userId));
      if (!player) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Player not found" });
      }

      await recordAudit(ctx.db, {
        actorId: ctx.ownerId,
        actorRole: ctx.adminRole,
        action: "user.view",
        targetType: "user",
        targetId: input.userId,
        result: "ok",
        requestId: ctx.requestId,
      });

      const [
        banned,
        balance,
        voteRow,
        role,
        ledger,
        daily,
        matches,
        entries,
        inv,
        orders,
        fb,
        bans,
      ] = await Promise.all([
        openBannedSet(ctx.db, [input.userId]),
        balanceOf(ctx.db, input.userId),
        ctx.db
          .select({ count: sql<number>`count(*)::int` })
          .from(votes)
          .where(eq(votes.voterId, input.userId)),
        targetAdminRole(ctx.db, input.userId),
        loadLedgerSection(ctx.db, input.userId),
        loadDailySection(ctx.db, input.userId),
        loadMatchesSection(ctx.db, input.userId),
        loadEntriesSection(ctx.db, input.userId),
        loadInventorySection(ctx.db, input.userId),
        loadOrdersSection(ctx.db, input.userId),
        loadFeedbackSection(ctx.db, input.userId),
        loadBansSection(ctx.db, input.userId),
      ]);

      return {
        user: toUserRow(player, banned.has(player.id)),
        balance,
        voteCount: voteRow[0]?.count ?? 0,
        role,
        sections: {
          ledger,
          daily,
          matches,
          entries,
          inventory: inv,
          orders,
          feedback: fb,
          bans,
        },
      };
    }),

  section: consoleRoute
    .input(routeContract["admin.users.section"].input)
    .output(routeContract["admin.users.section"].output)
    .query(
      async ({ ctx, input }): Promise<{ items: UserSectionRow[]; nextCursor: string | null }> => {
        const [player] = await ctx.db
          .select({ id: players.id })
          .from(players)
          .where(eq(players.id, input.userId));
        if (!player) {
          throw new TRPCError({ code: "NOT_FOUND", message: "Player not found" });
        }
        await recordAudit(ctx.db, {
          actorId: ctx.ownerId,
          actorRole: ctx.adminRole,
          action: "user.view",
          targetType: "user",
          targetId: input.userId,
          detail: { section: input.section, cursor: input.cursor ?? null },
          result: "ok",
          requestId: ctx.requestId,
        });
        const loaders: Record<
          UserSectionName,
          () => Promise<{ items: UserSectionRow[]; nextCursor: string | null }>
        > = {
          ledger: () => loadLedgerSection(ctx.db, input.userId, input.cursor),
          daily: () => loadDailySection(ctx.db, input.userId, input.cursor),
          matches: () => loadMatchesSection(ctx.db, input.userId, input.cursor),
          entries: () => loadEntriesSection(ctx.db, input.userId, input.cursor),
          inventory: () => loadInventorySection(ctx.db, input.userId, input.cursor),
          orders: () => loadOrdersSection(ctx.db, input.userId, input.cursor),
          feedback: () => loadFeedbackSection(ctx.db, input.userId, input.cursor),
          bans: () => loadBansSection(ctx.db, input.userId, input.cursor),
        };
        return loaders[input.section]();
      },
    ),

  adjustPoints: consoleRoute
    .input(routeContract["admin.users.adjustPoints"].input)
    .output(routeContract["admin.users.adjustPoints"].output)
    .mutation(async ({ ctx, input }) => {
      return ctx.db.transaction(async (tx) => {
        await tx.execute(
          sql`select pg_advisory_xact_lock(hashtext(${`points_adjust:${input.userId}`}))`,
        );
        await assertNotSelfOrAdmin(tx, ctx.ownerId, input.userId);
        const [player] = await tx
          .select({ id: players.id })
          .from(players)
          .where(eq(players.id, input.userId))
          .for("update");
        if (!player) {
          throw new TRPCError({ code: "NOT_FOUND", message: "Player not found" });
        }

        const [existingLedger] = await tx
          .select({ id: pointsLedger.id, delta: pointsLedger.delta })
          .from(pointsLedger)
          .where(
            and(
              eq(pointsLedger.playerId, input.userId),
              eq(pointsLedger.reason, "admin_adjust"),
              eq(pointsLedger.refKey, input.idempotencyKey),
            ),
          );

        if (existingLedger) {
          if (existingLedger.delta !== input.delta) {
            throw new TRPCError({
              code: "CONFLICT",
              message: "Idempotency key already used with a different delta",
            });
          }
          const [existingAudit] = await tx
            .select({ id: adminAudit.id })
            .from(adminAudit)
            .where(
              and(
                eq(adminAudit.action, "user.adjust_points"),
                eq(adminAudit.targetId, input.userId),
                sql`${adminAudit.detail}->>'idempotencyKey' = ${input.idempotencyKey}`,
              ),
            )
            .orderBy(desc(adminAudit.id))
            .limit(1);

          return {
            balance: await balanceOf(tx, input.userId),
            ledgerId: existingLedger.id,
            auditId: existingAudit?.id ?? 0,
          };
        }

        const currentBalance = await balanceOf(tx, input.userId);
        const nextBalance = currentBalance + input.delta;
        if (nextBalance < 0) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: `Balance is ${currentBalance}; adjustment of ${input.delta} would make it negative`,
          });
        }

        const [ledgerRow] = await tx
          .insert(pointsLedger)
          .values({
            playerId: input.userId,
            delta: input.delta,
            reason: "admin_adjust",
            refKey: input.idempotencyKey,
          })
          .returning({ id: pointsLedger.id });
        if (!ledgerRow) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });

        const auditId = await recordAudit(tx, {
          actorId: ctx.ownerId,
          actorRole: ctx.adminRole,
          action: "user.adjust_points",
          targetType: "user",
          targetId: input.userId,
          detail: {
            delta: input.delta,
            reason: input.reason,
            idempotencyKey: input.idempotencyKey,
            ledgerId: ledgerRow.id,
            before: { balance: currentBalance },
            after: { balance: nextBalance },
          },
          result: "ok",
          requestId: ctx.requestId,
        });

        return { balance: nextBalance, ledgerId: ledgerRow.id, auditId };
      });
    }),

  ban: consoleRoute
    .input(routeContract["admin.users.ban"].input)
    .output(routeContract["admin.users.ban"].output)
    .mutation(async ({ ctx, input }) => {
      await ctx.db.transaction(async (tx) => {
        await assertNotSelfOrAdmin(tx, ctx.ownerId, input.userId);
        const [player] = await tx
          .select({ id: players.id })
          .from(players)
          .where(eq(players.id, input.userId))
          .for("update");
        if (!player) {
          throw new TRPCError({ code: "NOT_FOUND", message: "Player not found" });
        }

        // A unique violation would abort the transaction (25P02), so conflict is read from the result.
        const inserted = await tx
          .insert(playerBans)
          .values({ playerId: input.userId, reason: input.reason, bannedBy: ctx.ownerId })
          .onConflictDoNothing()
          .returning({ id: playerBans.id });
        if (inserted.length === 0) {
          if (await hasUnresolvedSupabaseFailure(tx, "user.ban", input.userId)) {
            return;
          }
          throw new TRPCError({ code: "CONFLICT", message: "Player is already banned" });
        }

        await recordAudit(tx, {
          actorId: ctx.ownerId,
          actorRole: ctx.adminRole,
          action: "user.ban",
          targetType: "user",
          targetId: input.userId,
          detail: { reason: input.reason, phase: "db" },
          result: "ok",
          requestId: ctx.requestId,
        });
      });

      try {
        await setUserBan(input.userId, true);
        await recordAudit(ctx.db, {
          actorId: ctx.ownerId,
          actorRole: ctx.adminRole,
          action: "user.ban",
          targetType: "user",
          targetId: input.userId,
          detail: { reason: input.reason, phase: "supabase", banDuration: "876000h" },
          result: "ok",
          requestId: ctx.requestId,
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        await recordAudit(ctx.db, {
          actorId: ctx.ownerId,
          actorRole: ctx.adminRole,
          action: "user.ban",
          targetType: "user",
          targetId: input.userId,
          detail: { reason: input.reason, phase: "supabase", error: message },
          result: "error",
          requestId: ctx.requestId,
        });
        logError({ requestId: ctx.requestId, event: "admin.ban_supabase_failed", error: message });
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Recorded ban in app, but Supabase auth ban failed",
        });
      }

      return { banned: true };
    }),

  unban: consoleRoute
    .input(routeContract["admin.users.unban"].input)
    .output(routeContract["admin.users.unban"].output)
    .mutation(async ({ ctx, input }) => {
      await ctx.db.transaction(async (tx) => {
        await assertNotSelfOrAdmin(tx, ctx.ownerId, input.userId);
        const [player] = await tx
          .select({ id: players.id })
          .from(players)
          .where(eq(players.id, input.userId))
          .for("update");
        if (!player) {
          throw new TRPCError({ code: "NOT_FOUND", message: "Player not found" });
        }

        const lifted = await tx
          .update(playerBans)
          .set({ liftedBy: ctx.ownerId, liftedAt: new Date(), liftReason: input.reason })
          .where(and(eq(playerBans.playerId, input.userId), isNull(playerBans.liftedAt)))
          .returning({ id: playerBans.id });
        if (lifted.length === 0) {
          if (await hasUnresolvedSupabaseFailure(tx, "user.unban", input.userId)) {
            return;
          }
          throw new TRPCError({ code: "CONFLICT", message: "Player is not banned" });
        }

        await recordAudit(tx, {
          actorId: ctx.ownerId,
          actorRole: ctx.adminRole,
          action: "user.unban",
          targetType: "user",
          targetId: input.userId,
          detail: { reason: input.reason, phase: "db" },
          result: "ok",
          requestId: ctx.requestId,
        });
      });

      try {
        await setUserBan(input.userId, false);
        await recordAudit(ctx.db, {
          actorId: ctx.ownerId,
          actorRole: ctx.adminRole,
          action: "user.unban",
          targetType: "user",
          targetId: input.userId,
          detail: { reason: input.reason, phase: "supabase", banDuration: "none" },
          result: "ok",
          requestId: ctx.requestId,
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        await recordAudit(ctx.db, {
          actorId: ctx.ownerId,
          actorRole: ctx.adminRole,
          action: "user.unban",
          targetType: "user",
          targetId: input.userId,
          detail: { reason: input.reason, phase: "supabase", error: message },
          result: "error",
          requestId: ctx.requestId,
        });
        logError({
          requestId: ctx.requestId,
          event: "admin.unban_supabase_failed",
          error: message,
        });
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Lifted ban in app, but Supabase auth unban failed",
        });
      }

      return { banned: false };
    }),
};
