import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { db } from "~/server/db";
import { adminAllowlist, adminAudit } from "~/server/db/schema";
import { recordAudit } from "./audit";

const DAY_MS = 86_400_000;

const rowsOf = (requestId: string) =>
  db.select().from(adminAudit).where(eq(adminAudit.requestId, requestId));

describe("recordAudit", () => {
  it("writes one row with every field", async () => {
    const requestId = randomUUID();
    const actorId = randomUUID();
    await recordAudit(db, {
      actorId,
      actorRole: "super_admin",
      action: "staff.grant",
      targetType: "user",
      targetId: "target-1",
      detail: { reason: "on call" },
      result: "ok",
      requestId,
    });
    const rows = await rowsOf(requestId);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      actorId,
      actorRole: "super_admin",
      action: "staff.grant",
      targetType: "user",
      targetId: "target-1",
      detail: { reason: "on call" },
      result: "ok",
    });
  });

  it("commits and rolls back with the caller's transaction", async () => {
    const requestId = randomUUID();
    await expect(
      db.transaction(async (tx) => {
        await recordAudit(tx, {
          actorId: null,
          actorRole: null,
          action: "access.denied",
          result: "denied",
          requestId,
        });
        throw new Error("rollback");
      }),
    ).rejects.toThrow("rollback");
    expect(await rowsOf(requestId)).toHaveLength(0);
  });
});

describe("admin_audit append-only trigger", () => {
  it("rejects an update", async () => {
    const requestId = randomUUID();
    await recordAudit(db, {
      actorId: null,
      actorRole: null,
      action: "access.denied",
      result: "denied",
      requestId,
    });
    await expect(
      db.update(adminAudit).set({ result: "ok" }).where(eq(adminAudit.requestId, requestId)),
    ).rejects.toThrow();
    expect((await rowsOf(requestId))[0]?.result).toBe("denied");
  });

  it("rejects a delete of a row younger than 365 days", async () => {
    const requestId = randomUUID();
    await db.insert(adminAudit).values({
      at: new Date(Date.now() - 364 * DAY_MS),
      action: "access.denied",
      result: "denied",
      requestId,
    });
    await expect(
      db.delete(adminAudit).where(eq(adminAudit.requestId, requestId)),
    ).rejects.toThrow();
    expect(await rowsOf(requestId)).toHaveLength(1);
  });

  it("allows a delete of a row older than 365 days", async () => {
    const requestId = randomUUID();
    await db.insert(adminAudit).values({
      at: new Date(Date.now() - 366 * DAY_MS),
      action: "access.denied",
      result: "denied",
      requestId,
    });
    await db.delete(adminAudit).where(eq(adminAudit.requestId, requestId));
    expect(await rowsOf(requestId)).toHaveLength(0);
  });

  it("both admin tables have row-level security on and no policy", async () => {
    const rows = await db.execute<{ relname: string; relrowsecurity: boolean; policies: number }>(
      sql`select c.relname, c.relrowsecurity,
            (select count(*)::int from pg_policies p where p.tablename = c.relname) as policies
          from pg_class c
          where c.relname in ('admin_allowlist', 'admin_audit')`,
    );
    expect(rows).toHaveLength(2);
    for (const row of rows) {
      expect(row.relrowsecurity, row.relname).toBe(true);
      expect(row.policies, row.relname).toBe(0);
    }
  });

  it("the allowlist refuses a super_admin row", async () => {
    await expect(
      db
        .insert(adminAllowlist)
        .values({ userId: randomUUID(), role: "super_admin", grantedBy: randomUUID() }),
    ).rejects.toThrow();
  });
});
