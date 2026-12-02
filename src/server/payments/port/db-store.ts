import { and, eq, lt } from "drizzle-orm";
import type { db as database } from "~/server/db";
import { orders } from "~/server/db/schema";
import { logRequest } from "~/server/log";
import type { OrderRecord, OrderStatus, OrderStore } from "./types";

type Db = typeof database;

const toRecord = (row: typeof orders.$inferSelect): OrderRecord => ({
  ...row,
  status: row.status as OrderStatus,
});

/**
 * Orders over Postgres. `transition` is a compare-and-set update in a transaction.
 * shortcut: the audit row is a JSON log line until Server-A adds an order audit table
 * (see build-server-b.md "Needs from Server-A"); then write the row in this transaction.
 * Not run against a database yet: the local schema was behind migration 0016.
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
