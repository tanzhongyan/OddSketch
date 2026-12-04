import { randomUUID } from "node:crypto";
import {
  ADMIN_PAGE_SIZE,
  type AdminAction,
  type AdminRole,
  type AuditRow,
  type OrderIssue,
  type OrderStatus,
  routeContract,
  type SponsorTierId,
  timestampSchema,
} from "@repo/shared/contract";
import { TRPCError } from "@trpc/server";
import { and, asc, desc, eq, gte, inArray, isNotNull, lt, sql } from "drizzle-orm";
import { z } from "zod";
import { SPONSOR_TIERS } from "~/features/cosmetics";
import { consoleFlags, currentFlagsWithSource, setConsoleFlag } from "~/features/shop/server";
import { limits } from "~/server/api/rate-limit";
import { superAdminProcedure } from "~/server/api/trpc";
import { recordAudit } from "~/server/auth/audit";
import type { Db } from "~/server/db";
import { adminAudit, orderStatusAudit, orders, webhookEvents } from "~/server/db/schema";
import { logError } from "~/server/log";
import { applyStatusChange } from "~/server/payments/port/apply";
import { createDbOrderStore } from "~/server/payments/port/db-store";
import { entitlementHook, getOrderProvider } from "~/server/payments/port/registry";
import { invalidateSharedPath } from "~/server/shared-cache";
import { decodeCursor, encodeCursor } from "./cursor";

const ownerRoute = superAdminProcedure.use(limits.admin);
const auditCursorSchema = z.strictObject({ at: timestampSchema, id: z.number().int() });
const orderCursorSchema = z.strictObject({
  at: timestampSchema,
  orderId: z.string().min(1).max(128),
});

const STUCK_PENDING_MS = 60 * 60 * 1000;

function isStatusConsistent(stored: OrderStatus, latest: OrderStatus | null): boolean {
  return latest === null || latest === stored;
}

type OrderMeta = {
  orderId: string;
  provider: string;
  providerRef: string | null;
  playerId: string | null;
  tier: SponsorTierId | null;
  amountMinor: number;
  currency: string;
  storedStatus: OrderStatus;
  latestEventStatus: OrderStatus | null;
  hasStuckReceived: boolean;
  stuckEventIds: number[];
  createdAt: Date;
};

/** Every order with its latest audited status and its unprocessed webhook events (payments-one-port R7). */
async function loadOrderSnapshot(db: Db, filterOrderId?: string): Promise<Map<string, OrderMeta>> {
  const now = Date.now();
  const orderRows = await db
    .select()
    .from(orders)
    .where(filterOrderId ? eq(orders.id, filterOrderId) : undefined);

  const auditRows = await db
    .select({
      orderId: orderStatusAudit.orderId,
      toStatus: orderStatusAudit.toStatus,
    })
    .from(orderStatusAudit)
    .where(filterOrderId ? eq(orderStatusAudit.orderId, filterOrderId) : undefined)
    .orderBy(asc(orderStatusAudit.at), asc(orderStatusAudit.id));
  const latestByOrder = new Map<string, OrderStatus>();
  for (const row of auditRows) latestByOrder.set(row.orderId, row.toStatus as OrderStatus);

  const eventRows = await db
    .select({
      id: webhookEvents.id,
      orderId: webhookEvents.orderId,
      status: webhookEvents.status,
      createdAt: webhookEvents.createdAt,
    })
    .from(webhookEvents)
    .where(
      filterOrderId ? eq(webhookEvents.orderId, filterOrderId) : isNotNull(webhookEvents.orderId),
    );
  const eventsByOrder = new Map<string, typeof eventRows>();
  for (const row of eventRows) {
    if (!row.orderId) continue;
    const list = eventsByOrder.get(row.orderId) ?? [];
    list.push(row);
    eventsByOrder.set(row.orderId, list);
  }

  const orderMap = new Map<string, OrderMeta>();
  for (const row of orderRows) {
    const stuck = (eventsByOrder.get(row.id) ?? []).filter((e) => e.status === "received");
    const tier = SPONSOR_TIERS.find((t) => t.productKey === row.productKey)?.tier ?? null;
    orderMap.set(row.id, {
      orderId: row.id,
      provider: row.provider,
      providerRef: row.providerRef,
      playerId: row.playerId,
      tier,
      amountMinor: row.amountMinor,
      currency: row.currency,
      storedStatus: row.status as OrderStatus,
      latestEventStatus: latestByOrder.get(row.id) ?? null,
      hasStuckReceived: stuck.some((e) => now - new Date(e.createdAt).getTime() > STUCK_PENDING_MS),
      stuckEventIds: stuck.map((e) => e.id),
      createdAt: row.createdAt,
    });
  }
  return orderMap;
}

/** Audit log browser (Super_Admin only). */
export const auditRoutes = {
  list: ownerRoute
    .input(routeContract["admin.audit.list"].input)
    .output(routeContract["admin.audit.list"].output)
    .query(async ({ ctx, input }) => {
      const after = input.cursor ? decodeCursor(input.cursor, auditCursorSchema) : null;
      const atIso = sql<string>`to_char(${adminAudit.at} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`;

      const conditions = [];
      if (input.id !== undefined) {
        conditions.push(eq(adminAudit.id, input.id));
      } else {
        conditions.push(
          gte(adminAudit.at, sql`((${input.from})::date)::timestamp at time zone 'UTC'`),
          lt(adminAudit.at, sql`(((${input.to})::date + 1))::timestamp at time zone 'UTC'`),
        );
      }
      if (input.actorId) conditions.push(eq(adminAudit.actorId, input.actorId));
      if (input.action) conditions.push(eq(adminAudit.action, input.action));
      if (input.targetId) conditions.push(eq(adminAudit.targetId, input.targetId));
      if (input.result) conditions.push(eq(adminAudit.result, input.result));
      if (after) {
        conditions.push(
          sql`(${adminAudit.at} < ${after.at}::timestamptz or (${adminAudit.at} = ${after.at}::timestamptz and ${adminAudit.id} < ${after.id}))`,
        );
      }

      const rows = await ctx.db
        .select({ row: adminAudit, atIso })
        .from(adminAudit)
        .where(conditions.length > 0 ? and(...conditions) : undefined)
        .orderBy(desc(adminAudit.at), desc(adminAudit.id))
        .limit(ADMIN_PAGE_SIZE + 1);

      const hasMore = rows.length > ADMIN_PAGE_SIZE;
      const page = hasMore ? rows.slice(0, ADMIN_PAGE_SIZE) : rows;
      const last = page.at(-1);

      const items: AuditRow[] = page.map(({ row }) => ({
        id: row.id,
        at: row.at.toISOString(),
        actorId: row.actorId,
        actorRole: row.actorRole as AdminRole | null,
        action: row.action as AdminAction,
        targetType: row.targetType,
        targetId: row.targetId,
        detail:
          row.detail && typeof row.detail === "object" && !Array.isArray(row.detail)
            ? (row.detail as Record<string, unknown>)
            : {},
        result: row.result as AuditRow["result"],
        requestId: row.requestId,
      }));

      return {
        items,
        nextCursor: hasMore && last ? encodeCursor({ at: last.atIso, id: last.row.id }) : null,
      };
    }),
};

/** Payment issues list and manual reconciliation (Super_Admin only). */
export const paymentRoutes = {
  issues: ownerRoute
    .input(routeContract["admin.payments.issues"].input)
    .output(routeContract["admin.payments.issues"].output)
    .query(async ({ ctx, input }) => {
      const after = input?.cursor ? decodeCursor(input.cursor, orderCursorSchema) : null;
      const afterAt = after ? new Date(after.at).toISOString() : null;
      const orders = await loadOrderSnapshot(ctx.db);

      const issues: OrderIssue[] = [];
      for (const order of orders.values()) {
        if (order.hasStuckReceived && order.storedStatus === "pending") {
          issues.push({
            orderId: order.orderId,
            provider: order.provider,
            playerId: order.playerId,
            tier: order.tier,
            amountMinor: order.amountMinor,
            currency: order.currency,
            storedStatus: order.storedStatus,
            providerStatus: order.latestEventStatus,
            issue: "stuck_pending",
            createdAt: order.createdAt.toISOString(),
          });
        } else if (!isStatusConsistent(order.storedStatus, order.latestEventStatus)) {
          issues.push({
            orderId: order.orderId,
            provider: order.provider,
            playerId: order.playerId,
            tier: order.tier,
            amountMinor: order.amountMinor,
            currency: order.currency,
            storedStatus: order.storedStatus,
            providerStatus: order.latestEventStatus,
            issue: "status_mismatch",
            createdAt: order.createdAt.toISOString(),
          });
        }
      }

      issues.sort((a, b) =>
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
          ? issues.filter(
              (item) =>
                item.createdAt < afterAt ||
                (item.createdAt === afterAt && item.orderId > after.orderId),
            )
          : issues;
      const slice = filtered.slice(0, ADMIN_PAGE_SIZE + 1);
      const hasMore = slice.length > ADMIN_PAGE_SIZE;
      const page = hasMore ? slice.slice(0, ADMIN_PAGE_SIZE) : slice;
      const last = page.at(-1);
      return {
        items: page,
        nextCursor:
          hasMore && last ? encodeCursor({ at: last.createdAt, orderId: last.orderId }) : null,
      };
    }),

  reconcile: ownerRoute
    .input(routeContract["admin.payments.reconcile"].input)
    .output(routeContract["admin.payments.reconcile"].output)
    .mutation(async ({ ctx, input }) => {
      const orders = await loadOrderSnapshot(ctx.db, input.orderId);
      const order = orders.get(input.orderId);
      if (!order) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Order not found" });
      }

      const before = order.storedStatus;
      const provider = getOrderProvider(order.provider);
      let providerStatus: OrderStatus | null = null;

      if (provider?.isConfigured() && order.providerRef) {
        try {
          providerStatus = await provider.getOrderStatus(order.providerRef);
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          await recordAudit(ctx.db, {
            actorId: ctx.ownerId,
            actorRole: ctx.adminRole,
            action: "payment.reconcile",
            targetType: "order",
            targetId: input.orderId,
            detail: { before, error: message },
            result: "error",
            requestId: ctx.requestId,
          });
          logError({
            requestId: ctx.requestId,
            event: "admin.payment_reconcile_failed",
            error: message,
          });
          throw new TRPCError({
            code: "INTERNAL_SERVER_ERROR",
            message: "Payment provider reconcile check failed",
          });
        }
      }

      const store = createDbOrderStore(ctx.db);
      const record = await store.findById(input.orderId);
      // Reconcile only resolves a pending order. A provider status never moves a disputed or refunded order.
      if (record && before === "pending" && providerStatus && providerStatus !== "pending") {
        await applyStatusChange(
          { store, hooks: entitlementHook, now: () => new Date() },
          record,
          providerStatus,
          `admin:${randomUUID()}`,
        );
      }

      const after = (await store.findById(input.orderId))?.status ?? before;
      await ctx.db.transaction(async (tx) => {
        // Stuck events are marked processed only when this reconcile moved the order out of pending.
        if (before === "pending" && after !== "pending" && order.stuckEventIds.length > 0) {
          await tx
            .update(webhookEvents)
            .set({ status: "processed" })
            .where(inArray(webhookEvents.id, order.stuckEventIds));
        }
        await recordAudit(tx, {
          actorId: ctx.ownerId,
          actorRole: ctx.adminRole,
          action: "payment.reconcile",
          targetType: "order",
          targetId: input.orderId,
          detail: { before, after, providerStatus },
          result: "ok",
          requestId: ctx.requestId,
        });
      });

      return { before, after };
    }),
};

/** Feature flags registry with value sources, and the console switch (Super_Admin only). */
export const flagRoutes = {
  list: ownerRoute
    .output(routeContract["admin.flags.list"].output)
    .query(async () => currentFlagsWithSource()),

  set: ownerRoute
    .input(routeContract["admin.flags.set"].input)
    .output(routeContract["admin.flags.set"].output)
    .mutation(async ({ ctx, input }) => {
      const before = (await currentFlagsWithSource()).find((row) => row.name === input.name);
      await ctx.db.transaction(async (tx) => {
        await setConsoleFlag(tx, { ...input, actorId: ctx.ownerId });
        await recordAudit(tx, {
          actorId: ctx.ownerId,
          actorRole: ctx.adminRole,
          action: "flag.set",
          targetType: "flag",
          targetId: input.name,
          detail: { before: before?.value ?? null, after: input.value },
          result: "ok",
          requestId: ctx.requestId,
        });
      });
      await consoleFlags.reload();
      invalidateSharedPath("/board");
      const after = (await currentFlagsWithSource()).find((row) => row.name === input.name);
      if (!after) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      return after;
    }),
};
