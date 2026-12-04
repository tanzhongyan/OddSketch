import { randomUUID } from "node:crypto";
import { THEMES, themeLabels } from "@repo/shared/contract";
import { and, eq } from "drizzle-orm";
import { afterEach, describe, expect, it } from "vitest";
import { getToday } from "~/features/daily-dig/server";
import { aal2Session, callerAs, grantStaffForTest } from "~/server/api/test-session";
import { db } from "~/server/db";
import { adminAudit, dailyPrompts, dailySubmissions, players } from "~/server/db/schema";

const cleanupDates: string[] = [];
const cleanupPlayers: string[] = [];

afterEach(async () => {
  for (const date of cleanupDates.splice(0)) {
    await db.delete(dailySubmissions).where(eq(dailySubmissions.date, date));
    await db.delete(dailyPrompts).where(eq(dailyPrompts.date, date));
  }
  for (const id of cleanupPlayers.splice(0)) {
    await db.delete(players).where(eq(players.id, id));
  }
});

async function staffCaller() {
  const staffId = randomUUID();
  await grantStaffForTest(staffId);
  return { staffId, caller: callerAs(aal2Session(staffId)) };
}

function findOverlappingPair(): [string, string, string[]] {
  for (let i = 0; i < THEMES.length; i += 1) {
    const a = THEMES[i];
    if (!a) continue;
    const setA = new Set(themeLabels(a));
    for (let j = i + 1; j < THEMES.length; j += 1) {
      const b = THEMES[j];
      if (!b) continue;
      const shared = themeLabels(b).filter((label) => setA.has(label));
      if (shared.length > 2) return [a.id, b.id, shared];
    }
  }
  throw new Error("Expected at least one pair of themes sharing > 2 classes");
}

describe("admin daily schedule and fail-rate routes", () => {
  it("override and clearOverride show on the very next getToday read", async () => {
    const { caller } = await staffCaller();
    const date = "2028-05-02";
    cleanupDates.push(date);
    const playerId = randomUUID();
    cleanupPlayers.push(playerId);
    await db.insert(players).values({ id: playerId, handle: "Cache Tester" });
    const now = new Date(`${date}T12:00:00Z`);
    const rotation = (await getToday(db, now, playerId)).themes.map((t) => t.themeId);
    const swapped = [...rotation].reverse();

    await caller.admin.daily.override({ date, themeIds: swapped });
    expect((await getToday(db, now, playerId)).themes.map((t) => t.themeId)).toEqual(swapped);

    await caller.admin.daily.clearOverride({ date });
    expect((await getToday(db, now, playerId)).themes.map((t) => t.themeId)).toEqual(rotation);
  });

  it("schedule returns rotation days, override metadata from admin_audit, and played flag", async () => {
    const { staffId, caller } = await staffCaller();
    const d1 = "2028-04-10";
    const d2 = "2028-04-11";
    cleanupDates.push(d1, d2);

    const initial = await caller.admin.daily.schedule({ from: d1, to: d2 });
    expect(initial).toHaveLength(2);
    expect(initial[0]).toMatchObject({ date: d1, source: "rotation", played: false });
    expect(initial[0]?.override).toBeUndefined();

    // Reverse the 7 themes of d1 for a guaranteed-valid override that differs from rotation.
    const rotated = [...(initial[0]?.themeIds ?? [])].reverse();
    const overridden = await caller.admin.daily.override({ date: d1, themeIds: rotated });
    expect(overridden).toMatchObject({
      date: d1,
      themeIds: rotated,
      source: "override",
      played: false,
      override: { by: staffId },
    });

    const after = await caller.admin.daily.schedule({ from: d1, to: d2 });
    expect(after[0]).toMatchObject({
      date: d1,
      themeIds: rotated,
      source: "override",
      played: false,
      override: { by: staffId },
    });

    const audits = await db
      .select()
      .from(adminAudit)
      .where(
        and(
          eq(adminAudit.actorId, staffId),
          eq(adminAudit.action, "daily.override"),
          eq(adminAudit.targetId, d1),
        ),
      );
    expect(audits).toHaveLength(1);
    expect(audits[0]).toMatchObject({ actorId: staffId, result: "ok" });

    const cleared = await caller.admin.daily.clearOverride({ date: d1 });
    expect(cleared).toMatchObject({
      date: d1,
      themeIds: initial[0]?.themeIds,
      source: "rotation",
      played: false,
    });
    expect(cleared.override).toBeUndefined();

    const clearAudits = await db
      .select()
      .from(adminAudit)
      .where(
        and(
          eq(adminAudit.actorId, staffId),
          eq(adminAudit.action, "daily.clear_override"),
          eq(adminAudit.targetId, d1),
        ),
      );
    expect(clearAudits).toHaveLength(1);
  });

  it("refuses an override breaking the shared-classes rule, names themes and classes, and writes nothing", async () => {
    const { staffId, caller } = await staffCaller();
    const date = "2028-04-12";
    cleanupDates.push(date);

    const [a, b, shared] = findOverlappingPair();
    const base = await caller.admin.daily.schedule({ from: date, to: date });
    const rest = (base[0]?.themeIds ?? []).filter((id) => id !== a && id !== b).slice(0, 5);
    const badMix = [a, b, ...rest];

    const err = await caller.admin.daily.override({ date, themeIds: badMix }).then(
      () => ({ code: undefined as string | undefined, message: undefined as string | undefined }),
      (e: unknown) => e as { code?: string; message?: string },
    );

    expect(err.code).toBe("BAD_REQUEST");
    expect(err.message).toContain(a);
    expect(err.message).toContain(b);
    for (const label of shared) {
      expect(err.message).toContain(label);
    }

    const stored = await db.select().from(dailyPrompts).where(eq(dailyPrompts.date, date));
    expect(stored).toHaveLength(0);
    const audits = await db
      .select()
      .from(adminAudit)
      .where(
        and(
          eq(adminAudit.actorId, staffId),
          eq(adminAudit.action, "daily.override"),
          eq(adminAudit.targetId, date),
        ),
      );
    expect(audits).toHaveLength(0);
  });

  it("returns CONFLICT and writes no audit row when a date has a stored round, today included", async () => {
    const { staffId, caller } = await staffCaller();
    const today = new Date().toISOString().slice(0, 10);
    cleanupDates.push(today);
    const playerId = randomUUID();
    cleanupPlayers.push(playerId);

    const [day] = await caller.admin.daily.schedule({ from: today, to: today });
    const themeIds = day?.themeIds ?? [];
    await db
      .insert(dailyPrompts)
      .values({ date: today, themeIds, challenge: false })
      .onConflictDoNothing();
    await db.insert(players).values({ id: playerId, handle: "Daily Tester 1" });
    await db.insert(dailySubmissions).values({
      playerId,
      date: today,
      round: 1,
      label: null,
      confidence: 0,
      valid: false,
      tier: null,
      depth: 0,
    });

    const reversed = [...themeIds].reverse();
    await expect(
      caller.admin.daily.override({ date: today, themeIds: reversed }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(caller.admin.daily.clearOverride({ date: today })).rejects.toMatchObject({
      code: "CONFLICT",
    });

    const [afterView] = await caller.admin.daily.schedule({ from: today, to: today });
    expect(afterView?.played).toBe(true);

    const audits = await db
      .select()
      .from(adminAudit)
      .where(
        and(
          eq(adminAudit.actorId, staffId),
          eq(adminAudit.action, "daily.override"),
          eq(adminAudit.targetId, today),
        ),
      );
    expect(audits).toHaveLength(0);
  });

  it("themeFailRates computes failRate, timeoutShare and per-class confirmed counts", async () => {
    const { caller } = await staffCaller();
    const date = "2028-04-15";
    cleanupDates.push(date);

    const [day] = await caller.admin.daily.schedule({ from: date, to: date });
    const themeIds = day?.themeIds ?? [];
    const themeId = themeIds[0] ?? "";
    const theme = THEMES.find((t) => t.id === themeId);
    if (!theme) throw new Error("Missing theme");
    const validLabel = themeLabels(theme)[0] ?? "";

    await db.insert(dailyPrompts).values({ date, themeIds, challenge: false });
    const p1 = randomUUID();
    const p2 = randomUUID();
    cleanupPlayers.push(p1, p2);
    await db.insert(players).values([
      { id: p1, handle: "Rate P1" },
      { id: p2, handle: "Rate P2" },
    ]);
    await db.insert(dailySubmissions).values([
      {
        playerId: p1,
        date,
        round: 1,
        label: validLabel,
        confidence: 0.9,
        valid: true,
        tier: 2,
        depth: 10,
      },
      {
        playerId: p2,
        date,
        round: 1,
        label: null,
        confidence: 0,
        valid: false,
        tier: null,
        depth: 0,
      },
    ]);

    const rates = await caller.admin.themeFailRates({ from: date, to: date });
    const row = rates.find((r) => r.themeId === themeId);
    expect(row).toEqual({
      themeId,
      rounds: 2,
      failRounds: 1,
      failRate: 0.5,
      timeoutShare: 0.5,
      classes: [{ label: validLabel, confirmed: 1 }],
    });
  });

  it("refuses a pre-epoch date before writing daily_prompts or admin_audit", async () => {
    const { staffId, caller } = await staffCaller();
    const preEpoch = "2025-12-31";
    const sampleDay = await caller.admin.daily.schedule({
      from: "2028-04-10",
      to: "2028-04-10",
    });
    const themeIds = sampleDay[0]?.themeIds ?? [];

    await expect(caller.admin.daily.override({ date: preEpoch, themeIds })).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });

    expect(
      await db.select().from(dailyPrompts).where(eq(dailyPrompts.date, preEpoch)),
    ).toHaveLength(0);
    expect(
      await db
        .select()
        .from(adminAudit)
        .where(and(eq(adminAudit.actorId, staffId), eq(adminAudit.targetId, preEpoch))),
    ).toHaveLength(0);
  });
});

describe("admin daily override edge cases", () => {
  it("refuses an unknown theme id and writes no override", async () => {
    const { caller } = await staffCaller();
    const date = "2028-04-20";
    cleanupDates.push(date);
    const [day] = await caller.admin.daily.schedule({ from: date, to: date });
    const themeIds = [...(day?.themeIds ?? [])];
    themeIds[0] = "no-such-theme";

    await expect(caller.admin.daily.override({ date, themeIds })).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });
    expect(await db.select().from(dailyPrompts).where(eq(dailyPrompts.date, date))).toHaveLength(0);
  });

  it("refuses a theme listed twice before any write (input schema rejects duplicates)", async () => {
    const { staffId, caller } = await staffCaller();
    const date = "2028-04-21";
    cleanupDates.push(date);
    const [day] = await caller.admin.daily.schedule({ from: date, to: date });
    const [first, ...rest] = day?.themeIds ?? [];
    if (!first) throw new Error("Missing theme");
    const themeIds = [first, first, ...rest.slice(0, 5)];

    await expect(caller.admin.daily.override({ date, themeIds })).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });

    const audits = await db
      .select()
      .from(adminAudit)
      .where(and(eq(adminAudit.actorId, staffId), eq(adminAudit.targetId, date)));
    expect(audits).toHaveLength(0);
  });

  it("shows the most recent override when the same date is overridden twice", async () => {
    const { staffId, caller } = await staffCaller();
    const date = "2028-04-22";
    cleanupDates.push(date);
    const [day] = await caller.admin.daily.schedule({ from: date, to: date });
    const rotated = [...(day?.themeIds ?? [])].reverse();

    await caller.admin.daily.override({ date, themeIds: rotated });
    await caller.admin.daily.override({ date, themeIds: rotated });

    const [view] = await caller.admin.daily.schedule({ from: date, to: date });
    expect(view).toMatchObject({ source: "override", override: { by: staffId } });
    expect(typeof view?.override?.at).toBe("string");

    const audits = await db
      .select()
      .from(adminAudit)
      .where(and(eq(adminAudit.actorId, staffId), eq(adminAudit.targetId, date)));
    expect(audits).toHaveLength(2);
  });
});

describe("admin daily hard-theme limit", () => {
  it("refuses a day with more than three hard themes and names them", async () => {
    const { staffId, caller } = await staffCaller();
    const date = "2028-04-23";
    cleanupDates.push(date);

    // Greedy pick of 7 themes with no pair sharing more than 2 classes, hard themes first.
    const ordered = [...THEMES].sort(
      (x, y) => (x.difficulty === "hard" ? 0 : 1) - (y.difficulty === "hard" ? 0 : 1),
    );
    const picked: (typeof THEMES)[number][] = [];
    for (const theme of ordered) {
      const labels = new Set(themeLabels(theme));
      const fits = picked.every(
        (other) => themeLabels(other).filter((label) => labels.has(label)).length <= 2,
      );
      if (fits) picked.push(theme);
      if (picked.length === 7) break;
    }
    const hardCount = picked.filter((t) => t.difficulty === "hard").length;
    expect(hardCount).toBeGreaterThan(3);

    const err = await caller.admin.daily.override({ date, themeIds: picked.map((t) => t.id) }).then(
      () => undefined,
      (e: unknown) => e as { code?: string; message?: string },
    );
    expect(err?.code).toBe("BAD_REQUEST");
    expect(err?.message).toContain("At most 3 hard themes");

    const audits = await db
      .select()
      .from(adminAudit)
      .where(and(eq(adminAudit.actorId, staffId), eq(adminAudit.targetId, date)));
    expect(audits).toHaveLength(0);
  });
});
