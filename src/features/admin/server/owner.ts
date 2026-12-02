import {
  ADMIN_PAGE_SIZE,
  type AdminAction,
  type AdminRole,
  type AuditRow,
  type OrderIssue,
  type OrderStatus,
  routeContract,
  SPONSOR_TIER_IDS,
  type SponsorTierId,
  timestampSchema,
  uuidSchema,
} from "@repo/shared/contract";
import { TRPCError } from "@trpc/server";
import { and, desc, eq, gte, inArray, lt, sql } from "drizzle-orm";
import { z } from "zod";
import { applySponsorEvent } from "~/features/cosmetics/server";
import { currentFlagsWithSource } from "~/features/shop/server";
import { limits } from "~/server/api/rate-limit";
import { superAdminProcedure } from "~/server/api/trpc";
import { recordAudit } from "~/server/auth/audit";
import type { Db } from "~/server/db";
import {
  adminAudit,
  cosmetics,
  inventory,
  sponsorRevocations,
  webhookEvents,
} from "~/server/db/schema";
import { logError } from "~/server/log";
import { getPaymentProvider } from "~/server/payments";
import { PRODUCTS } from "~/server/payments/products";
import { decodeCursor, encodeCursor } from "./cursor";

const ownerRoute = superAdminProcedure.use(limits.admin);
const auditCursorSchema = z.strictObject({ at: timestampSchema, id: z.number().int() });
const orderCursorSchema = z.strictObject({
  at: timestampSchema,
  orderId: z.string().min(1).max(128),
});

const STUCK_PENDING_MS = 60 * 60 * 1000;

const TIER_TO_PRODUCT: Record<SponsorTierId, { amountMinor: number; currency: string }> = {
  "sgd-5": PRODUCTS.sponsor_sgd_5,
  "sgd-15": PRODUCTS.sponsor_sgd_15,
  "sgd-50": PRODUCTS.sponsor_sgd_50,
};

const isSponsorTier = (value: string | null | undefined): value is SponsorTierId =>
  Boolean(value && (SPONSOR_TIER_IDS as readonly string[]).includes(value));

function eventExpectedStatus(
  eventType: string,
  paymentStatus: string | null,
  objectStatus: string | null,
  objectRefunded: string | null,
): OrderStatus | null {
  switch (eventType) {
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded":
      return paymentStatus === "paid" ? "paid" : null;
    case "charge.refunded":
      return objectRefunded === "false" ? "partially_refunded" : "refunded";
    case "charge.dispute.created":
      return "disputed";
    case "charge.dispute.closed":
      if (objectStatus === "won" || objectStatus === "warning_closed") return "paid";
      if (objectStatus === "lost") return "refunded";
      return null;
    default:
      return null;
  }
}

function isStatusConsistent(stored: OrderStatus, latest: OrderStatus | null): boolean {
  return (
    latest === null || latest === stored || (latest === "partially_refunded" && stored === "paid")
  );
}

type OrderMeta = {
  orderId: string;
  provider: string;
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

async function loadOrderSnapshot(db: Db, filterOrderId?: string): Promise<Map<string, OrderMeta>> {
  const now = Date.now();
  const orderIdExpr = sql`coalesce(
    nullif(payload->'data'->'object'->'metadata'->>'orderId', ''),
    nullif(payload->'data'->'object'->'charge'->'metadata'->>'orderId', ''),
    nullif(payload->'_resolvedMetadata'->>'orderId', '')
  )`;
  const playerIdExpr = sql`coalesce(
    nullif(payload->'data'->'object'->'metadata'->>'playerId', ''),
    nullif(payload->'data'->'object'->'charge'->'metadata'->>'playerId', ''),
    nullif(payload->'_resolvedMetadata'->>'playerId', '')
  )`;
  const tierExpr = sql`coalesce(
    nullif(payload->'data'->'object'->'metadata'->>'tier', ''),
    nullif(payload->'data'->'object'->'charge'->'metadata'->>'tier', ''),
    nullif(payload->'_resolvedMetadata'->>'tier', '')
  )`;
  const events = await db.execute<{
    id: number;
    provider: string;
    type: string;
    status: string;
    created_at: Date;
    order_id: string | null;
    player_id: string | null;
    tier: string | null;
    payment_status: string | null;
    object_status: string | null;
    object_refunded: string | null;
    currency: string | null;
    amount_minor: number | null;
  }>(sql`
    select
      id,
      provider,
      type,
      status,
      created_at,
      ${orderIdExpr} as order_id,
      ${playerIdExpr} as player_id,
      ${tierExpr} as tier,
      payload->'data'->'object'->>'payment_status' as payment_status,
      payload->'data'->'object'->>'status' as object_status,
      payload->'data'->'object'->>'refunded' as object_refunded,
      upper(payload->'data'->'object'->>'currency') as currency,
      coalesce(
        (payload->'data'->'object'->>'amount_total')::int,
        (payload->'data'->'object'->>'amount_refunded')::int,
        (payload->'data'->'object'->>'amount')::int
      ) as amount_minor
    from webhook_events
    where ${orderIdExpr} is not null
      ${filterOrderId ? sql`and ${orderIdExpr} = ${filterOrderId}` : sql``}
    order by created_at asc, id asc
  `);

  const invRows = await db
    .select({
      orderId: inventory.orderId,
      playerId: inventory.playerId,
      tier: cosmetics.sponsorTier,
      revokedAt: inventory.revokedAt,
      suspendedAt: inventory.suspendedAt,
      createdAt: inventory.createdAt,
    })
    .from(inventory)
    .innerJoin(cosmetics, eq(cosmetics.id, inventory.cosmeticId))
    .where(
      filterOrderId
        ? and(eq(inventory.source, "sponsor"), eq(inventory.orderId, filterOrderId))
        : eq(inventory.source, "sponsor"),
    );

  const revRows = await db
    .select({
      orderId: sponsorRevocations.orderId,
      playerId: sponsorRevocations.playerId,
      createdAt: sponsorRevocations.createdAt,
    })
    .from(sponsorRevocations)
    .where(filterOrderId ? eq(sponsorRevocations.orderId, filterOrderId) : undefined);

  const invByOrder = new Map<string, (typeof invRows)[number]>();
  for (const r of invRows) {
    if (r.orderId) invByOrder.set(r.orderId, r);
  }
  const revByOrder = new Map(revRows.map((r) => [r.orderId, r]));

  const orders = new Map<string, OrderMeta>();

  const ensureOrder = (orderId: string, init: Partial<OrderMeta> & { createdAt: Date }) => {
    let entry = orders.get(orderId);
    if (!entry) {
      const inv = invByOrder.get(orderId);
      const rev = revByOrder.get(orderId);
      const storedStatus: OrderStatus =
        rev || inv?.revokedAt
          ? "refunded"
          : inv?.suspendedAt
            ? "disputed"
            : inv
              ? "paid"
              : "pending";
      const tier = isSponsorTier(init.tier)
        ? init.tier
        : isSponsorTier(inv?.tier)
          ? inv.tier
          : null;
      const product = tier ? TIER_TO_PRODUCT[tier] : undefined;
      entry = {
        orderId,
        provider: init.provider ?? "stripe",
        playerId: init.playerId ?? inv?.playerId ?? rev?.playerId ?? null,
        tier,
        amountMinor: init.amountMinor ?? product?.amountMinor ?? 0,
        currency: init.currency ?? product?.currency ?? "SGD",
        storedStatus,
        latestEventStatus: null,
        hasStuckReceived: false,
        stuckEventIds: [],
        createdAt: init.createdAt,
      };
      orders.set(orderId, entry);
    }
    return entry;
  };

  for (const ev of events) {
    if (!ev.order_id || !uuidSchema.safeParse(ev.order_id).success) continue;
    const tier = isSponsorTier(ev.tier) ? ev.tier : null;
    const product = tier ? TIER_TO_PRODUCT[tier] : undefined;
    const currency =
      ev.currency && /^[A-Z]{3}$/.test(ev.currency) ? ev.currency : (product?.currency ?? "SGD");
    const createdAt = new Date(ev.created_at);
    const meta = ensureOrder(ev.order_id, {
      provider: ev.provider,
      playerId: ev.player_id && uuidSchema.safeParse(ev.player_id).success ? ev.player_id : null,
      tier,
      amountMinor: ev.amount_minor ?? product?.amountMinor ?? 0,
      currency,
      createdAt,
    });
    if (tier && !meta.tier) meta.tier = tier;
    if (ev.player_id && uuidSchema.safeParse(ev.player_id).success && !meta.playerId) {
      meta.playerId = ev.player_id;
    }
    if (ev.amount_minor !== null && meta.amountMinor === 0) meta.amountMinor = ev.amount_minor;
    const expected = eventExpectedStatus(
      ev.type,
      ev.payment_status,
      ev.object_status,
      ev.object_refunded,
    );
    if (expected) meta.latestEventStatus = expected;
    if (ev.status === "received") {
      meta.stuckEventIds.push(ev.id);
      if (now - createdAt.getTime() > STUCK_PENDING_MS) {
        meta.hasStuckReceived = true;
      }
    }
  }

  for (const inv of invRows) {
    if (!inv.orderId) continue;
    ensureOrder(inv.orderId, {
      playerId: inv.playerId,
      tier: isSponsorTier(inv.tier) ? inv.tier : null,
      createdAt: inv.createdAt,
    });
  }
  for (const rev of revRows) {
    ensureOrder(rev.orderId, { playerId: rev.playerId, createdAt: rev.createdAt });
  }

  return orders;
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
      const provider = getPaymentProvider(order.provider) ?? getPaymentProvider();
      let providerStatus: OrderStatus | null = null;

      if (provider?.isConfigured() && provider.getOrderStatus) {
        try {
          providerStatus = await provider.getOrderStatus(input.orderId);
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
      } else {
        providerStatus = order.latestEventStatus;
      }

      const targetStatus = providerStatus ?? before;
      const sponsorEvent =
        targetStatus === "paid"
          ? before === "disputed"
            ? ("dispute_won" as const)
            : ("paid" as const)
          : targetStatus === "refunded"
            ? before === "disputed"
              ? ("dispute_lost" as const)
              : ("refunded" as const)
            : targetStatus === "disputed"
              ? ("dispute_opened" as const)
              : targetStatus === "partially_refunded"
                ? ("partially_refunded" as const)
                : null;

      const after = await ctx.db.transaction(async (tx) => {
        if (sponsorEvent && targetStatus !== before && order.playerId && order.tier) {
          await applySponsorEvent(tx, sponsorEvent, {
            orderId: order.orderId,
            playerId: order.playerId,
            tier: order.tier,
          });
        }
        const [[invRow], [revRow]] = await Promise.all([
          tx
            .select({
              revokedAt: inventory.revokedAt,
              suspendedAt: inventory.suspendedAt,
            })
            .from(inventory)
            .where(and(eq(inventory.source, "sponsor"), eq(inventory.orderId, order.orderId)))
            .limit(1),
          tx
            .select({ orderId: sponsorRevocations.orderId })
            .from(sponsorRevocations)
            .where(eq(sponsorRevocations.orderId, order.orderId))
            .limit(1),
        ]);
        const nextStatus: OrderStatus =
          revRow || invRow?.revokedAt
            ? "refunded"
            : invRow?.suspendedAt
              ? "disputed"
              : invRow
                ? "paid"
                : "pending";
        if (order.stuckEventIds.length > 0 && nextStatus !== "pending") {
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
          detail: { before, after: nextStatus, providerStatus },
          result: "ok",
          requestId: ctx.requestId,
        });
        return nextStatus;
      });

      return { before, after };
    }),
};

/** Read-only feature flags registry with value sources (Super_Admin only). */
export const flagRoutes = {
  list: ownerRoute
    .output(routeContract["admin.flags.list"].output)
    .query(() => currentFlagsWithSource()),
};
