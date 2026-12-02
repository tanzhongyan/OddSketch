import { and, eq, lt } from "drizzle-orm";
import type { db as database } from "~/server/db";
import { orderStatusAudit, orders } from "~/server/db/schema";
import { logRequest } from "~/server/log";
import type { OrderRecord, OrderStatus, OrderStore } from "./types";

type Db = typeof database;

const toRecord = (row: typeof orders.$inferSelect): OrderRecord => ({
  ...row,
  status: row.status as OrderStatus,
});

/**
 * Orders over Postgres. `transition` is a compare-and-set update in a transaction.
 * The audit row (`order_status_audit`) is written in the same transaction as the change.
 */
export function createDbOrderStore(db: Db): OrderStore {
  return {
    async findById(id) {
      const [row] = await db.select().from(orders).where(eq(orders.id, id)).limit(1);
      return row ? toRecord(row) : null;
    },
    async findByRef(provider, providerRef) {
      const [row] = await db
        .select()
        .from(orders)
        .where(and(eq(orders.provider, provider), eq(orders.providerRef, providerRef)))
        .limit(1);
      return row ? toRecord(row) : null;
    },
    async listPendingBefore(provider, cutoff) {
      const rows = await db
        .select()
        .from(orders)
        .where(
          and(
            eq(orders.provider, provider),
            eq(orders.status, "pending"),
            lt(orders.createdAt, cutoff),
          ),
        );
      return rows.map(toRecord);
    },
    async transition(input, afterChange) {
      return db.transaction(async (tx) => {
        const updated = await tx
          .update(orders)
          .set({ status: input.to, updatedAt: input.at })
          .where(and(eq(orders.id, input.orderId), eq(orders.status, input.from)))
          .returning({ id: orders.id });
        if (updated.length === 0) return false;
        await tx.insert(orderStatusAudit).values({
          orderId: input.orderId,
          eventId: input.eventId,
          fromStatus: input.from,
          toStatus: input.to,
          at: input.at,
        });
        await afterChange?.();
        logRequest({
          requestId: input.eventId,
          event: "payments.order_status_changed",
          orderId: input.orderId,
          from: input.from,
          to: input.to,
        });
        return true;
      });
    },
  };
}
