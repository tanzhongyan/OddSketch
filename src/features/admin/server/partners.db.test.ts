import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { aal2Session, callerAs, grantStaffForTest } from "~/server/api/test-session";
import { db } from "~/server/db";
import { adminAudit, partnerApplications } from "~/server/db/schema";

async function staffCaller() {
  const staffId = randomUUID();
  await grantStaffForTest(staffId);
  return { staffId, caller: callerAs(aal2Session(staffId)) };
}

async function seed(
  brand: string,
  overrides: Partial<typeof partnerApplications.$inferInsert> = {},
) {
  const [row] = await db
    .insert(partnerApplications)
    .values({
      brand,
      contactName: "Ada Lee",
      email: `${brand.toLowerCase().replaceAll(" ", "-")}@brand.example`,
      idea: "Draw our logo",
      timing: "month",
      ...overrides,
    })
    .returning();
  if (!row) throw new Error("seed failed");
  return row;
}

describe("admin.partners", () => {
  it("is hidden from guests, players and staff below AAL2", async () => {
    const playerId = randomUUID();
    const player = callerAs({
      id: playerId,
      linked: true,
      provider: "google",
      aal: "aal1",
      totpAt: null,
    });
    const id = randomUUID();
    for (const caller of [callerAs(null), player]) {
      await expect(caller.admin.partners.list({})).rejects.toMatchObject({ code: "NOT_FOUND" });
      await expect(caller.admin.partners.update({ id, status: "contacted" })).rejects.toMatchObject(
        { code: "NOT_FOUND" },
      );
    }
    const staffId = randomUUID();
    await grantStaffForTest(staffId);
    const stepUp = callerAs({
      id: staffId,
      linked: true,
      provider: "google",
      aal: "aal1",
      totpAt: null,
    });
    await expect(stepUp.admin.partners.list({})).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("lists newest first with a new count, a status filter and search by brand or email", async () => {
    const { caller } = await staffCaller();
    const tag = randomUUID().slice(0, 8);
    const older = await seed(`Older ${tag}`, { createdAt: new Date(Date.now() - 60_000) });
    const newer = await seed(`Newer ${tag}`);
    const contacted = await seed(`Contacted ${tag}`, { status: "contacted" });

    const all = await caller.admin.partners.list({ q: tag });
    expect(all.items.map((row) => row.id)).toEqual([contacted.id, newer.id, older.id]);
    expect(all.newCount).toBeGreaterThanOrEqual(2);

    const onlyNew = await caller.admin.partners.list({ q: tag, status: "new" });
    expect(onlyNew.items.map((row) => row.id)).toEqual([newer.id, older.id]);

    const byEmail = await caller.admin.partners.list({ q: older.email.toUpperCase() });
    expect(byEmail.items.map((row) => row.id)).toEqual([older.id]);

    const wildcard = await caller.admin.partners.list({ q: `%${tag}` });
    expect(wildcard.items).toEqual([]);
  });

  it("pages with a cursor and repeats no row", async () => {
    const { caller } = await staffCaller();
    const tag = randomUUID().slice(0, 8);
    const base = Date.now() - 3_600_000;
    for (let i = 0; i < 52; i++) {
      await seed(`Page ${tag} ${i}`, { createdAt: new Date(base + i * 1000) });
    }
    const first = await caller.admin.partners.list({ q: `page ${tag}` });
    expect(first.items).toHaveLength(50);
    expect(first.nextCursor).not.toBeNull();
    const second = await caller.admin.partners.list({
      q: `page ${tag}`,
      cursor: first.nextCursor ?? undefined,
    });
    expect(second.items.map((row) => row.brand)).toEqual([`Page ${tag} 1`, `Page ${tag} 0`]);
    expect(second.nextCursor).toBeNull();
  });

  it("changes the status and the note, and audits each change with the staff member", async () => {
    const { staffId, caller } = await staffCaller();
    const row = await seed(`Audit ${randomUUID().slice(0, 8)}`);

    const approved = await caller.admin.partners.update({
      id: row.id,
      status: "approved",
      note: "  Call on Monday  ",
    });
    expect(approved).toMatchObject({
      status: "approved",
      adminNote: "Call on Monday",
      handledBy: staffId,
    });

    const cleared = await caller.admin.partners.update({ id: row.id, note: "" });
    expect(cleared).toMatchObject({ status: "approved", adminNote: null });

    const audits = await db
      .select()
      .from(adminAudit)
      .where(and(eq(adminAudit.action, "partner.update"), eq(adminAudit.targetId, row.id)));
    expect(audits).toHaveLength(2);
    expect(audits.every((audit) => audit.actorId === staffId && audit.actorRole === "staff")).toBe(
      true,
    );
    expect(audits.map((audit) => audit.detail)).toEqual(
      expect.arrayContaining([
        { before: { status: "new" }, after: { status: "approved" }, noteChanged: true },
        { before: { status: "approved" }, after: { status: "approved" }, noteChanged: true },
      ]),
    );
  });

  it("answers NOT_FOUND for an unknown id and BAD_REQUEST for an empty change", async () => {
    const { caller } = await staffCaller();
    await expect(
      caller.admin.partners.update({ id: randomUUID(), status: "declined" }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(caller.admin.partners.update({ id: randomUUID() })).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });
  });
});
