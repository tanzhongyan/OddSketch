import { createHash } from "node:crypto";
import {
  ADMIN_PAGE_SIZE,
  type AdminItem,
  type AdminPowerUp,
  ITEM_ART_MAX_BYTES,
  ITEM_ART_MAX_SIDE_PX,
  POWER_UP_DEFS,
  POWER_UP_IDS,
  POWER_UP_PRICE_FLOOR,
  type PowerUpId,
  routeContract,
} from "@repo/shared/contract";
import { TRPCError } from "@trpc/server";
import {
  and,
  asc,
  eq,
  gt,
  gte,
  inArray,
  isNotNull,
  isNull,
  lt,
  lte,
  ne,
  or,
  sql,
} from "drizzle-orm";
import { z } from "zod";
import { limits } from "~/server/api/rate-limit";
import { adminProcedure } from "~/server/api/trpc";
import { recordAudit } from "~/server/auth/audit";
import type { Db } from "~/server/db";
import { isUniqueViolation } from "~/server/db/errors";
import {
  cosmetics,
  inventory,
  itemArt,
  powerUpLedger,
  powerUps,
  powerUpUses,
} from "~/server/db/schema";
import { sniffImage } from "~/server/images/sniff";
import { checkItemChange, type ExistingItem, itemSaleState } from "../lib/item-rules";
import { decodeCursor, encodeCursor } from "./cursor";

const consoleRoute = adminProcedure.use(limits.admin);
const BASE64 = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;
const catalogCursorSchema = z.strictObject({ id: z.string().min(1) });

const utcToday = (now = new Date()) => now.toISOString().slice(0, 10);

function toExisting(row: typeof cosmetics.$inferSelect): ExistingItem {
  return {
    id: row.id,
    kind: row.kind as ExistingItem["kind"],
    name: row.name,
    description: row.description,
    image: row.image,
    rarity: row.rarity as ExistingItem["rarity"],
    obtain: row.obtain as ExistingItem["obtain"],
    pricePoints: row.pricePoints,
    sponsorTier: row.sponsorTier,
    stock: row.stock,
    endsAt: row.endsAt,
    grantsPowerUp: row.grantsPowerUp as ExistingItem["grantsPowerUp"],
    retiredAt: row.retiredAt,
  };
}

function toAdminItem(
  row: typeof cosmetics.$inferSelect,
  unitsSold: number,
  today: string,
): AdminItem {
  return {
    ...toExisting(row),
    unitsSold,
    state: itemSaleState(row, today),
    retiredAt: row.retiredAt ? row.retiredAt.toISOString() : null,
  };
}

const changedFields = (before: ExistingItem | null, after: ExistingItem) => {
  const keys = (Object.keys(after) as (keyof ExistingItem)[]).filter(
    (key) => key !== "retiredAt" && (before === null || before[key] !== after[key]),
  );
  return {
    before: before ? Object.fromEntries(keys.map((key) => [key, before[key]])) : null,
    after: Object.fromEntries(keys.map((key) => [key, after[key]])),
  };
};

async function unitsSoldMap(db: Db, ids: readonly string[]): Promise<Map<string, number>> {
  const map = new Map<string, number>();
  if (ids.length === 0) return map;
  const rows = await db
    .select({
      cosmeticId: inventory.cosmeticId,
      count: sql<number>`count(*)::int`,
    })
    .from(inventory)
    .where(inArray(inventory.cosmeticId, [...ids]))
    .groupBy(inventory.cosmeticId);
  for (const r of rows) map.set(r.cosmeticId, r.count);
  return map;
}

/** Shop catalogue management and item art upload routes. */
export const catalogRoutes = {
  list: consoleRoute
    .input(routeContract["admin.catalog.list"].input)
    .output(routeContract["admin.catalog.list"].output)
    .query(async ({ ctx, input }) => {
      const today = utcToday();
      const after = input?.cursor ? decodeCursor(input.cursor, catalogCursorSchema) : null;
      const conditions = [];

      if (input?.kind) conditions.push(eq(cosmetics.kind, input.kind));
      if (input?.rarity) conditions.push(eq(cosmetics.rarity, input.rarity));
      if (input?.q) {
        const escaped = input.q.replace(/[\\%_]/g, "\\$&").toLowerCase();
        const pattern = `%${escaped}%`;
        conditions.push(
          or(
            sql`lower(${cosmetics.name}) like ${pattern} escape '\\'`,
            sql`lower(${cosmetics.id}) like ${pattern} escape '\\'`,
          ),
        );
      }
      if (input?.state) {
        switch (input.state) {
          case "retired":
            conditions.push(isNotNull(cosmetics.retiredAt));
            break;
          case "not_for_sale":
            conditions.push(and(isNull(cosmetics.retiredAt), ne(cosmetics.obtain, "points")));
            break;
          case "ended":
            conditions.push(
              and(
                isNull(cosmetics.retiredAt),
                eq(cosmetics.obtain, "points"),
                isNotNull(cosmetics.endsAt),
                lt(cosmetics.endsAt, today),
              ),
            );
            break;
          case "sold_out":
            conditions.push(
              and(
                isNull(cosmetics.retiredAt),
                eq(cosmetics.obtain, "points"),
                or(isNull(cosmetics.endsAt), gte(cosmetics.endsAt, today)),
                eq(cosmetics.stock, 0),
              ),
            );
            break;
          case "on_sale":
            conditions.push(
              and(
                isNull(cosmetics.retiredAt),
                eq(cosmetics.obtain, "points"),
                or(isNull(cosmetics.endsAt), gte(cosmetics.endsAt, today)),
                or(isNull(cosmetics.stock), gt(cosmetics.stock, 0)),
              ),
            );
            break;
        }
      }
      if (after) conditions.push(gt(cosmetics.id, after.id));

      const rows = await ctx.db
        .select()
        .from(cosmetics)
        .where(conditions.length > 0 ? and(...conditions) : undefined)
        .orderBy(asc(cosmetics.id))
        .limit(ADMIN_PAGE_SIZE + 1);

      const hasMore = rows.length > ADMIN_PAGE_SIZE;
      const pageRows = hasMore ? rows.slice(0, ADMIN_PAGE_SIZE) : rows;
      const sold = await unitsSoldMap(
        ctx.db,
        pageRows.map((r) => r.id),
      );

      const last = pageRows.at(-1);
      return {
        items: pageRows.map((row) => toAdminItem(row, sold.get(row.id) ?? 0, today)),
        nextCursor: hasMore && last ? encodeCursor({ id: last.id }) : null,
      };
    }),

  create: consoleRoute
    .input(routeContract["admin.catalog.create"].input)
    .output(routeContract["admin.catalog.create"].output)
    .mutation(async ({ ctx, input }) => {
      const now = new Date();
      const check = checkItemChange(null, input, 0, now, ctx.adminRole);
      if (!check.ok) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: check.issues.map((i) => `${i.path}: ${i.message}`).join("; "),
        });
      }

      return ctx.db.transaction(async (tx) => {
        try {
          const [stored] = await tx.insert(cosmetics).values(input).returning();
          if (!stored) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
          await recordAudit(tx, {
            actorId: ctx.ownerId,
            actorRole: ctx.adminRole,
            action: "item.create",
            targetType: "cosmetic",
            targetId: stored.id,
            detail: changedFields(null, toExisting(stored)),
            result: "ok",
            requestId: ctx.requestId,
          });
          return toAdminItem(stored, 0, utcToday(now));
        } catch (error) {
          if (isUniqueViolation(error)) {
            throw new TRPCError({
              code: "CONFLICT",
              message: `An item with id "${input.id}" already exists`,
            });
          }
          throw error;
        }
      });
    }),

  update: consoleRoute
    .input(routeContract["admin.catalog.update"].input)
    .output(routeContract["admin.catalog.update"].output)
    .mutation(async ({ ctx, input }) => {
      const now = new Date();
      return ctx.db.transaction(async (tx) => {
        const [existing] = await tx
          .select()
          .from(cosmetics)
          .where(eq(cosmetics.id, input.id))
          .for("update");
        if (!existing) {
          throw new TRPCError({ code: "NOT_FOUND", message: "Item not found" });
        }

        const [soldRow] = await tx
          .select({ count: sql<number>`count(*)::int` })
          .from(inventory)
          .where(eq(inventory.cosmeticId, input.id));
        const sold = soldRow?.count ?? 0;

        const before = toExisting(existing);
        const check = checkItemChange(before, input, sold, now, ctx.adminRole);
        if (!check.ok) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: check.issues.map((i) => `${i.path}: ${i.message}`).join("; "),
          });
        }

        const [stored] = await tx
          .update(cosmetics)
          .set({
            kind: input.kind,
            name: input.name,
            description: input.description,
            image: input.image,
            rarity: input.rarity,
            obtain: input.obtain,
            pricePoints: input.pricePoints,
            sponsorTier: input.sponsorTier,
            stock: input.stock,
            endsAt: input.endsAt,
            grantsPowerUp: input.grantsPowerUp,
          })
          .where(eq(cosmetics.id, input.id))
          .returning();
        if (!stored) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });

        await recordAudit(tx, {
          actorId: ctx.ownerId,
          actorRole: ctx.adminRole,
          action: "item.update",
          targetType: "cosmetic",
          targetId: stored.id,
          detail: changedFields(before, toExisting(stored)),
          result: "ok",
          requestId: ctx.requestId,
        });
        return toAdminItem(stored, sold, utcToday(now));
      });
    }),

  retire: consoleRoute
    .input(routeContract["admin.catalog.retire"].input)
    .output(routeContract["admin.catalog.retire"].output)
    .mutation(async ({ ctx, input }) => {
      const now = new Date();
      return ctx.db.transaction(async (tx) => {
        const [existing] = await tx
          .select()
          .from(cosmetics)
          .where(eq(cosmetics.id, input.id))
          .for("update");
        if (!existing) {
          throw new TRPCError({ code: "NOT_FOUND", message: "Item not found" });
        }
        if (existing.retiredAt !== null) {
          throw new TRPCError({ code: "CONFLICT", message: "Item is already retired" });
        }

        const [stored] = await tx
          .update(cosmetics)
          .set({ retiredAt: now })
          .where(eq(cosmetics.id, input.id))
          .returning();
        if (!stored) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });

        const [soldRow] = await tx
          .select({ count: sql<number>`count(*)::int` })
          .from(inventory)
          .where(eq(inventory.cosmeticId, input.id));

        await recordAudit(tx, {
          actorId: ctx.ownerId,
          actorRole: ctx.adminRole,
          action: "item.retire",
          targetType: "cosmetic",
          targetId: stored.id,
          detail: { reason: input.reason },
          result: "ok",
          requestId: ctx.requestId,
        });
        return toAdminItem(stored, soldRow?.count ?? 0, utcToday(now));
      });
    }),

  uploadArt: consoleRoute
    .input(routeContract["admin.catalog.uploadArt"].input)
    .output(routeContract["admin.catalog.uploadArt"].output)
    .mutation(async ({ ctx, input }) => {
      const bytes = BASE64.test(input.base64)
        ? new Uint8Array(Buffer.from(input.base64, "base64"))
        : null;
      const sniffed = bytes
        ? sniffImage(bytes, {
            maxBytes: ITEM_ART_MAX_BYTES,
            maxSidePx: ITEM_ART_MAX_SIDE_PX,
            allowedTypes: ["image/png", "image/webp"],
          })
        : null;
      if (!bytes || !sniffed) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Art must be a PNG or WebP up to 128 KiB and 512 px per side",
        });
      }

      const sha256 = createHash("sha256").update(bytes).digest("hex");
      return ctx.db.transaction(async (tx) => {
        const [inserted] = await tx
          .insert(itemArt)
          .values({
            bytes,
            mime: sniffed.contentType,
            width: sniffed.width,
            height: sniffed.height,
            sha256,
            uploadedBy: ctx.ownerId,
          })
          .onConflictDoNothing({ target: itemArt.sha256 })
          .returning({
            id: itemArt.id,
            width: itemArt.width,
            height: itemArt.height,
          });

        const stored =
          inserted ??
          (
            await tx
              .select({ id: itemArt.id, width: itemArt.width, height: itemArt.height })
              .from(itemArt)
              .where(eq(itemArt.sha256, sha256))
          )[0];

        if (!stored) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });

        await recordAudit(tx, {
          actorId: ctx.ownerId,
          actorRole: ctx.adminRole,
          action: "item.art_upload",
          targetType: "item_art",
          targetId: stored.id,
          detail: {
            mime: sniffed.contentType,
            width: stored.width,
            height: stored.height,
            alt: input.alt,
            reused: !inserted,
          },
          result: "ok",
          requestId: ctx.requestId,
        });

        return {
          artId: stored.id,
          url: `/api/item-art/${stored.id}`,
          width: stored.width,
          height: stored.height,
        };
      });
    }),
};

async function powerUpStats(
  db: Db,
  from: string,
  to: string,
): Promise<{ bought: Map<string, number>; used: Map<string, number> }> {
  const [boughtRows, usedRows] = await Promise.all([
    db
      .select({
        powerUpId: powerUpLedger.powerUpId,
        count: sql<number>`count(*)::int`,
      })
      .from(powerUpLedger)
      .where(
        and(
          eq(powerUpLedger.reason, "buy"),
          gte(powerUpLedger.createdAt, sql`((${from})::date)::timestamp at time zone 'UTC'`),
          lt(powerUpLedger.createdAt, sql`(((${to})::date + 1))::timestamp at time zone 'UTC'`),
        ),
      )
      .groupBy(powerUpLedger.powerUpId),
    db
      .select({
        powerUpId: powerUpUses.powerUpId,
        count: sql<number>`count(*)::int`,
      })
      .from(powerUpUses)
      .where(
        and(
          isNull(powerUpUses.voidedAt),
          gte(powerUpUses.useDay, from),
          lte(powerUpUses.useDay, to),
        ),
      )
      .groupBy(powerUpUses.powerUpId),
  ]);

  const bought = new Map<string, number>();
  const used = new Map<string, number>();
  for (const r of boughtRows) bought.set(r.powerUpId, r.count);
  for (const r of usedRows) used.set(r.powerUpId, r.count);
  return { bought, used };
}

/** Power-up pricing and enable switch routes. */
export const powerupRoutes = {
  list: consoleRoute
    .input(routeContract["admin.powerups.list"].input)
    .output(routeContract["admin.powerups.list"].output)
    .query(async ({ ctx, input }): Promise<AdminPowerUp[]> => {
      const [rows, stats] = await Promise.all([
        ctx.db.select().from(powerUps),
        powerUpStats(ctx.db, input.from, input.to),
      ]);
      const byId = new Map(rows.map((r) => [r.id, r]));
      return POWER_UP_IDS.flatMap((id) => {
        const row = byId.get(id);
        if (!row) return [];
        const def = POWER_UP_DEFS[id];
        return [
          {
            id,
            name: def.name,
            effect: def.effect,
            pricePoints: row.pricePoints,
            enabled: row.enabled,
            bought: stats.bought.get(id) ?? 0,
            used: stats.used.get(id) ?? 0,
          },
        ];
      });
    }),

  update: consoleRoute
    .input(routeContract["admin.powerups.update"].input)
    .output(routeContract["admin.powerups.update"].output)
    .mutation(async ({ ctx, input }): Promise<AdminPowerUp> => {
      if (
        (input.id === "peek" || input.id === "hint") &&
        input.pricePoints <= POWER_UP_PRICE_FLOOR
      ) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: `Price for ${input.id} must be above ${POWER_UP_PRICE_FLOOR} points`,
        });
      }

      const now = new Date();
      const updated = await ctx.db.transaction(async (tx) => {
        const [before] = await tx
          .select()
          .from(powerUps)
          .where(eq(powerUps.id, input.id))
          .for("update");
        if (!before) {
          throw new TRPCError({ code: "NOT_FOUND", message: "Power-up not found" });
        }

        const [after] = await tx
          .update(powerUps)
          .set({ pricePoints: input.pricePoints, enabled: input.enabled, updatedAt: now })
          .where(eq(powerUps.id, input.id))
          .returning();
        if (!after) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });

        await recordAudit(tx, {
          actorId: ctx.ownerId,
          actorRole: ctx.adminRole,
          action: "power_up.update",
          targetType: "power_up",
          targetId: input.id,
          detail: {
            before: { pricePoints: before.pricePoints, enabled: before.enabled },
            after: { pricePoints: after.pricePoints, enabled: after.enabled },
          },
          result: "ok",
          requestId: ctx.requestId,
        });
        return after;
      });

      const to = utcToday(now);
      const from = utcToday(new Date(now.getTime() - 29 * 86_400_000));
      const stats = await powerUpStats(ctx.db, from, to);
      const id = updated.id as PowerUpId;
      const def = POWER_UP_DEFS[id];
      return {
        id,
        name: def.name,
        effect: def.effect,
        pricePoints: updated.pricePoints,
        enabled: updated.enabled,
        bought: stats.bought.get(id) ?? 0,
        used: stats.used.get(id) ?? 0,
      };
    }),
};
