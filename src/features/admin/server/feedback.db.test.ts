import { randomUUID } from "node:crypto";
import { ADMIN_PAGE_SIZE } from "@repo/shared/contract";
import { and, eq } from "drizzle-orm";
import { afterEach, describe, expect, it } from "vitest";
import { aal2Session, callerAs, grantStaffForTest } from "~/server/api/test-session";
import { db } from "~/server/db";
import { adminAudit, feedback, players } from "~/server/db/schema";

const createdFeedback: number[] = [];
const createdPlayers: string[] = [];

afterEach(async () => {
  for (const id of createdFeedback.splice(0)) {
    await db.delete(feedback).where(eq(feedback.id, id));
  }
  for (const id of createdPlayers.splice(0)) {
    await db.delete(players).where(eq(players.id, id));
  }
});

async function staffCaller() {
  const staffId = randomUUID();
  await grantStaffForTest(staffId);
  return { staffId, caller: callerAs(aal2Session(staffId)) };
}

describe("admin feedback routes", () => {
  it("filters by date range, kind, page, handled, and text search, counts per day/page, and marks handled with audit", async () => {
    const { staffId, caller } = await staffCaller();
    const senderId = randomUUID();
    createdPlayers.push(senderId);
    await db
      .insert(players)
      .values({ id: senderId, handle: "Feedback Sender", linkedProvider: "google" });

    const token = `needle-${randomUUID().slice(0, 8)}`;
    const day = "2028-05-10";
    const createdAt = new Date(`${day}T14:00:00.000Z`);

    const [row1] = await db
      .insert(feedback)
      .values({
        ownerId: senderId,
        kind: "bug",
        score: null,
        body: `Canvas freeze on ${token}`,
        page: "/daily",
        createdAt,
      })
      .returning({ id: feedback.id });
    const [row2] = await db
      .insert(feedback)
      .values({
        ownerId: senderId,
        kind: "rating",
        score: 3,
        body: "Loved it",
        page: "/shop",
        createdAt,
      })
      .returning({ id: feedback.id });
    if (!row1 || !row2) throw new Error("Missing feedback");
    createdFeedback.push(row1.id, row2.id);

    const searched = await caller.admin.feedback.list({
      from: day,
      to: day,
      kind: "bug",
      page: "/daily",
      handled: false,
      q: token.toUpperCase(),
    });
    expect(searched.items).toHaveLength(1);
    expect(searched.items[0]).toMatchObject({
      id: row1.id,
      senderHandle: "Feedback Sender",
      senderLinked: true,
      handledAt: null,
      handledBy: null,
    });

    const counts = await caller.admin.feedback.counts({ from: day, to: day });
    expect(counts.byDay).toContainEqual({ date: day, count: 2 });
    expect(counts.byPage).toEqual(
      expect.arrayContaining([
        { page: "/daily", count: 1 },
        { page: "/shop", count: 1 },
      ]),
    );

    const marked = await caller.admin.feedback.mark({ id: row1.id, handled: true });
    expect(marked.handledBy).toBe(staffId);
    expect(marked.handledAt).toBeTruthy();

    // Unhandled filter no longer includes row1
    const unhandled = await caller.admin.feedback.list({
      from: day,
      to: day,
      handled: false,
      q: token,
    });
    expect(unhandled.items).toHaveLength(0);

    // Unmark clears who and when
    const unmarked = await caller.admin.feedback.mark({ id: row1.id, handled: false });
    expect(unmarked.handledAt).toBeNull();
    expect(unmarked.handledBy).toBeNull();

    const audits = await db
      .select()
      .from(adminAudit)
      .where(
        and(
          eq(adminAudit.actorId, staffId),
          eq(adminAudit.action, "feedback.mark"),
          eq(adminAudit.targetId, String(row1.id)),
        ),
      );
    expect(audits).toHaveLength(2);
  });
});

describe("admin feedback edge cases", () => {
  it("returns empty counts for a range with no feedback", async () => {
    const { caller } = await staffCaller();
    await expect(
      caller.admin.feedback.counts({ from: "2028-07-01", to: "2028-07-01" }),
    ).resolves.toEqual({ byDay: [], byPage: [] });
  });

  it("treats q as literal text: % and _ do not act as wildcards", async () => {
    const { caller } = await staffCaller();
    const page = `/esc-${randomUUID().slice(0, 8)}`;
    const day = "2028-06-03";
    const ownerId = randomUUID();
    const rows = await db
      .insert(feedback)
      .values([
        {
          ownerId,
          kind: "idea",
          score: null,
          body: "100% sure about this",
          page,
          createdAt: new Date(`${day}T10:00:00.000Z`),
        },
        {
          ownerId,
          kind: "idea",
          score: null,
          body: "100 sure about this",
          page,
          createdAt: new Date(`${day}T10:01:00.000Z`),
        },
      ])
      .returning({ id: feedback.id });
    createdFeedback.push(...rows.map((r) => r.id));

    const literal = await caller.admin.feedback.list({ from: day, to: day, page, q: "100%" });
    expect(literal.items.map((i) => i.body)).toEqual(["100% sure about this"]);

    const underscore = await caller.admin.feedback.list({ from: day, to: day, page, q: "1_0" });
    expect(underscore.items).toHaveLength(0);
  });

  it("reports an unlinked sender with null handle, and pages 50 items then the rest", async () => {
    const { caller } = await staffCaller();
    const page = `/paging-${randomUUID().slice(0, 8)}`;
    const day = "2028-06-04";
    const ownerId = randomUUID(); // not a player: the sender join finds nothing
    const rows = await db
      .insert(feedback)
      .values(
        Array.from({ length: ADMIN_PAGE_SIZE + 1 }, (_, i) => ({
          ownerId,
          kind: "bug",
          score: null,
          body: `page fill ${i}`,
          page,
          createdAt: new Date(`${day}T09:00:00.000Z`),
        })),
      )
      .returning({ id: feedback.id });
    createdFeedback.push(...rows.map((r) => r.id));

    const first = await caller.admin.feedback.list({ from: day, to: day, page });
    expect(first.items).toHaveLength(ADMIN_PAGE_SIZE);
    expect(first.items[0]).toMatchObject({ senderHandle: null, senderLinked: false });
    expect(first.nextCursor).not.toBeNull();

    const second = await caller.admin.feedback.list({
      from: day,
      to: day,
      page,
      cursor: first.nextCursor ?? undefined,
    });
    expect(second.items).toHaveLength(1);
    expect(second.nextCursor).toBeNull();
    const firstIds = new Set(first.items.map((i) => i.id));
    expect(firstIds.has(second.items[0]?.id ?? -1)).toBe(false);
  });

  it("filters by handled=true and refuses to mark a missing item without writing audit", async () => {
    const { staffId, caller } = await staffCaller();
    const page = `/handled-${randomUUID().slice(0, 8)}`;
    const day = "2028-06-05";
    const [row] = await db
      .insert(feedback)
      .values({
        ownerId: randomUUID(),
        kind: "bug",
        score: null,
        body: "done one",
        page,
        createdAt: new Date(`${day}T08:00:00.000Z`),
      })
      .returning({ id: feedback.id });
    if (!row) throw new Error("Missing feedback");
    createdFeedback.push(row.id);

    expect(
      (await caller.admin.feedback.list({ from: day, to: day, page, handled: true })).items,
    ).toHaveLength(0);
    await caller.admin.feedback.mark({ id: row.id, handled: true });
    const handled = await caller.admin.feedback.list({ from: day, to: day, page, handled: true });
    expect(handled.items.map((i) => i.id)).toEqual([row.id]);

    const missing = 2147483000;
    await expect(caller.admin.feedback.mark({ id: missing, handled: true })).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    const audits = await db
      .select()
      .from(adminAudit)
      .where(and(eq(adminAudit.actorId, staffId), eq(adminAudit.targetId, String(missing))));
    expect(audits).toHaveLength(0);
  });
});
