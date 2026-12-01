import { randomUUID } from "node:crypto";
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
      .values({ id: senderId, handle: "Feedback Sender", linkedProvider: "discord" });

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
