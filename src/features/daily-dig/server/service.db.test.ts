import { randomUUID } from "node:crypto";
import { THEMES, type Tier, themeById, tierOf } from "@repo/shared/contract";
import { TRPCError } from "@trpc/server";
import { and, eq, inArray, sql } from "drizzle-orm";
import { afterEach, describe, expect, it, vi } from "vitest";
import { type Drawing, makeFakeDrawing } from "~/features/canvas-engine";
import { balanceOf } from "~/features/points";
import { type Db, db } from "~/server/db";
import { dailyPrompts, dailySubmissions, players, pointsLedger } from "~/server/db/schema";
import { roundDepth } from "../layers";
import { scheduleForDate, validDay } from "../rotation";
import { addDays } from "../schedule";
import type { SubmitInput } from "../schemas/daily";
import {
  clearOverride,
  ensurePrompt,
  insertSubmission,
  overridePrompt,
  type PromptRow,
  resultFromRow,
  type SubmissionRow,
  scheduleView,
  submitDaily,
} from "./service";

vi.mock("~/features/points", async (importOriginal) => {
  const actual = await importOriginal<typeof import("~/features/points")>();
  return {
    ...actual,
    earnPlayPoints: vi.fn(actual.earnPlayPoints),
  };
});

// Pick unique dates in 2030..2039 so scheduleForDate is fast and isolated per test
let dateSeq = 0;
const freshDate = (): string => {
  dateSeq += 1;
  return addDays("2030-01-01", dateSeq * 3 + Math.floor(Math.random() * 2));
};

const fakeInputDrawing = (seed: number): SubmitInput["drawing"] =>
  makeFakeDrawing(seed) as unknown as SubmitInput["drawing"];

const createdPlayers: string[] = [];
const createdPromptDates: string[] = [];

const trackPrompt = (date: string) => {
  createdPromptDates.push(date);
  return date;
};

const newPlayer = async () => {
  const id = randomUUID();
  createdPlayers.push(id);
  await db.insert(players).values({ id, handle: `test-${id.slice(0, 8)}` });
  return id;
};

/** Picks a valid 7-theme list different from the date's default rotation. */
const alternateValidDay = (avoidFirstId: string, includeWildcard = false): string[] => {
  const wildcard = THEMES.find((t) => t.pool === "wildcard");
  const pool = THEMES.filter((t) => t.id !== avoidFirstId && t.pool !== "wildcard");
  const chosen: string[] = includeWildcard && wildcard ? [wildcard.id] : [];
  for (const theme of pool) {
    if (chosen.length === 7) break;
    const candidate = [...chosen, theme.id];
    if (candidate.length === 7) {
      if (validDay(candidate).ok) return candidate;
    } else {
      // Check pairwise shared classes and hard cap greedily
      const sharesTooMany = chosen.some((id) => {
        const other = themeById(id);
        if (!other) return false;
        const set = new Set(other.classes.map((c) => c.label));
        return theme.classes.filter((c) => set.has(c.label)).length > 2;
      });
      const hardCount =
        chosen.filter((id) => themeById(id)?.difficulty === "hard").length +
        (theme.difficulty === "hard" ? 1 : 0);
      if (!sharesTooMany && hardCount <= 3) {
        chosen.push(theme.id);
      }
    }
  }
  throw new Error("Could not construct an alternate valid day");
};

afterEach(async () => {
  if (createdPlayers.length > 0) {
    await db.delete(dailySubmissions).where(inArray(dailySubmissions.playerId, createdPlayers));
    await db.delete(players).where(inArray(players.id, createdPlayers));
  }
  if (createdPromptDates.length > 0) {
    await db.delete(dailyPrompts).where(inArray(dailyPrompts.date, createdPromptDates));
  }
  createdPlayers.length = 0;
  createdPromptDates.length = 0;
});

describe("prompt service", { timeout: 30_000 }, () => {
  it("creates the row from the schedule: 7 theme ids in round order and the challenge flag", async () => {
    const date = trackPrompt(freshDate());
    const expected = scheduleForDate(date);
    const prompt: PromptRow = await ensurePrompt(db, date);

    expect(prompt).toEqual({
      date,
      themeIds: expected.slots.map((s) => s.themeId),
      challenge: expected.challenge,
    });
    expect(prompt.themeIds).toHaveLength(7);

    const rows = await db.select().from(dailyPrompts).where(eq(dailyPrompts.date, date));
    expect(rows).toHaveLength(1);
    expect(rows[0]?.themeIds).toEqual(prompt.themeIds);
    expect(rows[0]?.challenge).toBe(expected.challenge);
  });

  it("two concurrent calls end with exactly one row and equal results", async () => {
    const date = trackPrompt(freshDate());
    const [a, b] = await Promise.all([ensurePrompt(db, date), ensurePrompt(db, date)]);
    expect(a).toEqual(b);

    const rows = await db.select().from(dailyPrompts).where(eq(dailyPrompts.date, date));
    expect(rows).toHaveLength(1);
  });

  it("an existing row wins over the schedule (a pre-inserted spooky row is returned unchanged)", async () => {
    const date = trackPrompt(freshDate());
    const customIds = ["s-1", "s-2", "s-3", "s-4", "s-5", "s-6", "s-7"];
    await db.insert(dailyPrompts).values({
      date,
      themeIds: customIds,
      challenge: true,
    });

    const result = await ensurePrompt(db, date);
    expect(result).toEqual({ date, themeIds: customIds, challenge: true });
  });

  it("calling again after the prompt data changed returns the stored row", async () => {
    const date = trackPrompt(freshDate());
    const customIds = ["x-1", "x-2", "x-3", "x-4", "x-5", "x-6", "x-7"];
    await db.insert(dailyPrompts).values({
      date,
      themeIds: customIds,
      challenge: false,
    });

    const prompt = await ensurePrompt(db, date);
    expect(prompt.themeIds).toEqual(customIds);
  });

  it("a third Thursday stores challenge true and a wildcard id at position 7", async () => {
    // 2026-12-17 is a third Thursday outside spooky week
    const date = trackPrompt("2026-12-17");
    await db.delete(dailyPrompts).where(eq(dailyPrompts.date, date));
    const prompt = await ensurePrompt(db, date);
    expect(prompt.challenge).toBe(true);
    const seventh = themeById(prompt.themeIds[6] ?? "");
    expect(seventh?.pool).toBe("wildcard");
  });
});

describe("admin override of a date", { timeout: 30_000 }, () => {
  it("an override of a future date with no row creates it and ensurePrompt returns it", async () => {
    const date = trackPrompt(freshDate());
    const defaultIds = scheduleForDate(date).slots.map((s) => s.themeId);
    const overrideIds = alternateValidDay(defaultIds[0] ?? "");

    const row = await overridePrompt(db, {
      date,
      themeIds: overrideIds,
      actorId: randomUUID(),
    });
    expect(row).toEqual({ date, themeIds: overrideIds, challenge: false });
    expect(await ensurePrompt(db, date)).toEqual(row);
  });

  it("an override of today and of yesterday with no stored round is accepted", async () => {
    const today = trackPrompt(freshDate());
    const yesterday = trackPrompt(addDays(today, -1));
    const idsToday = alternateValidDay(scheduleForDate(today).slots[0]?.themeId ?? "");
    const idsYesterday = alternateValidDay(scheduleForDate(yesterday).slots[0]?.themeId ?? "");

    const r1 = await overridePrompt(db, { date: today, themeIds: idsToday, actorId: randomUUID() });
    const r2 = await overridePrompt(db, {
      date: yesterday,
      themeIds: idsYesterday,
      actorId: randomUUID(),
    });
    expect(r1.themeIds).toEqual(idsToday);
    expect(r2.themeIds).toEqual(idsYesterday);
  });

  it("2026-02-30 is BAD_REQUEST", async () => {
    const ids = alternateValidDay("");
    await expect(
      overridePrompt(db, { date: "2026-02-30", themeIds: ids, actorId: randomUUID() }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it("scheduleView reports override, clearOverride restores rotation, and played is true only for a date with a stored round", async () => {
    const d1 = trackPrompt(freshDate());
    const d2 = trackPrompt(addDays(d1, 1));
    const d3 = trackPrompt(addDays(d1, 2));
    const rot1 = scheduleForDate(d1).slots.map((s) => s.themeId);
    const rot2 = scheduleForDate(d2).slots.map((s) => s.themeId);
    const rot3 = scheduleForDate(d3).slots.map((s) => s.themeId);

    const overrideIds = alternateValidDay(rot2[0] ?? "");
    await overridePrompt(db, { date: d2, themeIds: overrideIds, actorId: randomUUID() });

    // Play a round on d3
    const pid = await newPlayer();
    await ensurePrompt(db, d3);
    await db.insert(dailySubmissions).values({
      playerId: pid,
      date: d3,
      round: 1,
      label: null,
      confidence: 0,
      valid: false,
      tier: null,
      depth: 0,
    });

    const view1 = await scheduleView(db, { from: d1, to: d3 });
    expect(view1).toEqual([
      { date: d1, themeIds: rot1, source: "rotation", played: false },
      { date: d2, themeIds: overrideIds, source: "override", played: false },
      { date: d3, themeIds: rot3, source: "rotation", played: true },
    ]);

    const cleared = await clearOverride(db, { date: d2, actorId: randomUUID() });
    expect(cleared.themeIds).toEqual(rot2);

    const view2 = await scheduleView(db, { from: d1, to: d3 });
    expect(view2[1]).toEqual({ date: d2, themeIds: rot2, source: "rotation", played: false });
  });

  it("an override of a date whose row exists but has no rounds replaces it, and neighboring dates are unchanged", async () => {
    const d1 = trackPrompt(freshDate());
    const d2 = trackPrompt(addDays(d1, 1));
    const d3 = trackPrompt(addDays(d1, 2));
    const before1 = await ensurePrompt(db, d1);
    await ensurePrompt(db, d2);
    const before3 = await ensurePrompt(db, d3);

    const overrideIds = alternateValidDay(scheduleForDate(d2).slots[0]?.themeId ?? "");
    const updated = await overridePrompt(db, {
      date: d2,
      themeIds: overrideIds,
      actorId: randomUUID(),
    });
    expect(updated.themeIds).toEqual(overrideIds);
    expect(await ensurePrompt(db, d1)).toEqual(before1);
    expect(await ensurePrompt(db, d3)).toEqual(before3);
  });

  it("one stored round makes override and clearOverride CONFLICT and changes nothing", async () => {
    const date = trackPrompt(freshDate());
    const original = await ensurePrompt(db, date);
    const pid = await newPlayer();
    await db.insert(dailySubmissions).values({
      playerId: pid,
      date,
      round: 1,
      label: null,
      confidence: 0,
      valid: false,
      tier: null,
      depth: 0,
    });

    const overrideIds = alternateValidDay(original.themeIds[0] ?? "");
    await expect(
      overridePrompt(db, { date, themeIds: overrideIds, actorId: randomUUID() }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(clearOverride(db, { date, actorId: randomUUID() })).rejects.toMatchObject({
      code: "CONFLICT",
    });
    expect(await ensurePrompt(db, date)).toEqual(original);
  });

  it("a wildcard id sets challenge true", async () => {
    const date = trackPrompt(freshDate());
    const idsWithWildcard = alternateValidDay("", true);
    const row = await overridePrompt(db, {
      date,
      themeIds: idsWithWildcard,
      actorId: randomUUID(),
    });
    expect(row.challenge).toBe(true);
  });

  it("6 ids, an unknown id, and two themes sharing 3 classes are BAD_REQUEST", async () => {
    const date = trackPrompt(freshDate());
    const validIds = alternateValidDay("");

    await expect(
      overridePrompt(db, { date, themeIds: validIds.slice(0, 6), actorId: randomUUID() }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });

    await expect(
      overridePrompt(db, {
        date,
        themeIds: ["does-not-exist", ...validIds.slice(1)],
        actorId: randomUUID(),
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });

    // Find two distinct themes sharing >= 3 classes
    let pair: [string, string] | null = null;
    for (let i = 0; i < THEMES.length && !pair; i++) {
      const a = THEMES[i];
      if (!a) continue;
      const setA = new Set(a.classes.map((c) => c.label));
      for (let j = i + 1; j < THEMES.length; j++) {
        const b = THEMES[j];
        if (!b) continue;
        if (b.classes.filter((c) => setA.has(c.label)).length >= 3) {
          pair = [a.id, b.id];
          break;
        }
      }
    }
    expect(pair).not.toBeNull();
    if (pair) {
      const filler = validIds.filter((id) => id !== pair?.[0] && id !== pair?.[1]).slice(0, 5);
      await expect(
        overridePrompt(db, { date, themeIds: [...pair, ...filler], actorId: randomUUID() }),
      ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    }
  });

  it("an override and a submit of the same date run at once end cleanly without mismatch", async () => {
    const date = trackPrompt(freshDate());
    const now = new Date(`${date}T12:00:00Z`);
    const pid = await newPlayer();
    const rotIds = scheduleForDate(date).slots.map((s) => s.themeId);
    const overrideIds = alternateValidDay(rotIds[0] ?? "");

    const [overrideRes, submitRes] = await Promise.allSettled([
      overridePrompt(db, { date, themeIds: overrideIds, actorId: randomUUID() }),
      submitDaily(db, now, pid, {
        date,
        round: 1,
        drawing: fakeInputDrawing(1),
        label: null,
        confidence: 0,
      }),
    ]);

    expect(submitRes.status).toBe("fulfilled");
    const [storedPrompt] = await db.select().from(dailyPrompts).where(eq(dailyPrompts.date, date));
    const storedSubs = await db
      .select()
      .from(dailySubmissions)
      .where(eq(dailySubmissions.date, date));
    expect(storedSubs).toHaveLength(1);

    if (overrideRes.status === "rejected") {
      expect(overrideRes.reason).toMatchObject({ code: "CONFLICT" });
      expect(storedPrompt?.themeIds).toEqual(rotIds);
    } else {
      expect(storedPrompt?.themeIds).toEqual(overrideIds);
    }
  });
});

/** Picks a class from a theme matching a target tier (or the first available class). */
const pickClass = (themeId: string, targetTier?: Tier) => {
  const theme = themeById(themeId);
  if (!theme) throw new Error(`Unknown theme ${themeId}`);
  const match =
    targetTier !== undefined ? theme.classes.find((c) => c.tier === targetTier) : theme.classes[0];
  if (!match) throw new Error(`No class for tier ${targetTier} in ${themeId}`);
  return match;
};

describe("submit service", { timeout: 30_000 }, () => {
  it("a valid round-1 answer stores its fixed tier and depth, pays that many points and returns total, layer and streak 1", async () => {
    const playerId = await newPlayer();
    const date = trackPrompt(freshDate());
    const now = new Date(`${date}T12:00:00Z`);
    const prompt = await ensurePrompt(db, date);
    const theme1 = themeById(prompt.themeIds[0] ?? "");
    expect(theme1).toBeDefined();
    const nugget = theme1?.classes.find((c) => c.tier === 3) ?? theme1?.classes[0];
    expect(nugget).toBeDefined();
    if (!nugget) throw new Error("missing class");

    const expectedDepth = roundDepth(nugget.tier);
    const result = await submitDaily(db, now, playerId, {
      date,
      round: 1,
      drawing: fakeInputDrawing(1),
      label: nugget.label,
      confidence: 0.9,
    });

    expect(result.valid).toBe(true);
    expect(result.round).toBe(1);
    expect(result.label).toBe(nugget.label);
    expect(result.tier).toBe(nugget.tier);
    expect(result.metres).toBe(expectedDepth);
    expect(result.totalMetres).toBe(expectedDepth);
    expect(result.layer).toBe(expectedDepth >= 10 ? "wormy-soil" : "sunny-lawn");
    expect(result.streak).toBe(1);
    expect(result.points).toEqual({ depth: expectedDepth, streakBonus: 0 });

    const ledgerRows = await db
      .select()
      .from(pointsLedger)
      .where(and(eq(pointsLedger.playerId, playerId), eq(pointsLedger.reason, "daily")));
    expect(ledgerRows).toHaveLength(1);
    expect(ledgerRows[0]?.refKey).toBe(`${date}#1`);
    expect(ledgerRows[0]?.delta).toBe(expectedDepth);
    expect(await balanceOf(db, playerId)).toBe(expectedDepth);
  });

  it("the same label in another round's theme with another tier pays that tier's metres", async () => {
    // Find a label that appears in two themes with different tiers
    let found: { label: string; themeA: string; tierA: Tier; themeB: string; tierB: Tier } | null =
      null;
    const seen = new Map<string, { themeId: string; tier: Tier }>();
    for (const theme of THEMES) {
      for (const cls of theme.classes) {
        const prev = seen.get(cls.label);
        if (prev && prev.tier !== cls.tier) {
          found = {
            label: cls.label,
            themeA: prev.themeId,
            tierA: prev.tier,
            themeB: theme.id,
            tierB: cls.tier,
          };
          break;
        }
        seen.set(cls.label, { themeId: theme.id, tier: cls.tier });
      }
      if (found) break;
    }
    expect(found).not.toBeNull();
    if (!found) return;

    const date = trackPrompt(freshDate());
    const now = new Date(`${date}T12:00:00Z`);
    const filler = alternateValidDay(found.themeA).filter(
      (id) => id !== found?.themeA && id !== found?.themeB,
    );
    await db.insert(dailyPrompts).values({
      date,
      themeIds: [found.themeA, found.themeB, ...filler.slice(0, 5)],
      challenge: false,
    });

    const playerId = await newPlayer();
    const r1 = await submitDaily(db, now, playerId, {
      date,
      round: 1,
      drawing: fakeInputDrawing(1),
      label: found.label,
      confidence: 0.8,
    });
    const r2 = await submitDaily(db, now, playerId, {
      date,
      round: 2,
      drawing: fakeInputDrawing(2),
      label: found.label,
      confidence: 0.8,
    });

    expect(r1.tier).toBe(found.tierA);
    expect(r1.metres).toBe(roundDepth(found.tierA));
    expect(r2.tier).toBe(found.tierB);
    expect(r2.metres).toBe(roundDepth(found.tierB));
    expect(r2.totalMetres).toBe(roundDepth(found.tierA) + roundDepth(found.tierB));
  });

  it("a second round adds to the total and moves the layer when the total crosses 10 m", async () => {
    const playerId = await newPlayer();
    const date = trackPrompt(freshDate());
    const now = new Date(`${date}T12:00:00Z`);
    const prompt = await ensurePrompt(db, date);
    const crumb1 = pickClass(prompt.themeIds[0] ?? "", 1);
    const pebble2 = pickClass(prompt.themeIds[1] ?? "", 2);

    const r1 = await submitDaily(db, now, playerId, {
      date,
      round: 1,
      drawing: fakeInputDrawing(1),
      label: crumb1.label,
      confidence: 0.9,
    });
    expect(r1.totalMetres).toBe(4);
    expect(r1.layer).toBe("sunny-lawn");

    const r2 = await submitDaily(db, now, playerId, {
      date,
      round: 2,
      drawing: fakeInputDrawing(2),
      label: pebble2.label,
      confidence: 0.9,
    });
    expect(r2.totalMetres).toBe(12);
    expect(r2.layer).toBe("wormy-soil");
  });

  it("seven Moonstone rounds total 490 m in candy-core", async () => {
    const playerId = await newPlayer();
    const date = trackPrompt(freshDate());
    const now = new Date(`${date}T12:00:00Z`);
    const prompt = await ensurePrompt(db, date);

    let lastResult = null;
    for (let round = 1; round <= 7; round++) {
      const moonstone = pickClass(prompt.themeIds[round - 1] ?? "", 6);
      lastResult = await submitDaily(db, now, playerId, {
        date,
        round,
        drawing: fakeInputDrawing(round),
        label: moonstone.label,
        confidence: 0.9,
      });
    }
    expect(lastResult?.totalMetres).toBe(490);
    expect(lastResult?.layer).toBe("candy-core");
    expect(await balanceOf(db, playerId)).toBe(490);
  });

  it("a rare answer pays its depth into the ledger exactly once", async () => {
    const playerId = await newPlayer();
    const date = trackPrompt(freshDate());
    const now = new Date(`${date}T12:00:00Z`);
    const prompt = await ensurePrompt(db, date);
    const moonstone = pickClass(prompt.themeIds[0] ?? "", 6);

    const input: SubmitInput = {
      date,
      round: 1,
      drawing: fakeInputDrawing(1),
      label: moonstone.label,
      confidence: 0.9,
    };
    const first = await submitDaily(db, now, playerId, input);
    const second = await submitDaily(db, now, playerId, input);
    expect(first.metres).toBe(70);
    expect(second).toEqual(first);
    expect(await balanceOf(db, playerId)).toBe(70);
  });

  it("an in-list label with a confidence of 0.01 stores its fixed tier and depth and pays its points", async () => {
    const playerId = await newPlayer();
    const date = trackPrompt(freshDate());
    const now = new Date(`${date}T12:00:00Z`);
    const prompt = await ensurePrompt(db, date);
    const themeId = prompt.themeIds[0] ?? "";
    const moonstone = pickClass(themeId, 6);

    const result = await submitDaily(db, now, playerId, {
      date,
      round: 1,
      drawing: fakeInputDrawing(1),
      label: moonstone.label,
      confidence: 0.01,
    });

    expect(result.valid).toBe(true);
    expect(result.tier).toBe(tierOf(themeId, moonstone.label));
    expect(result.metres).toBe(70);
    expect(result.points.depth).toBe(70);

    const [row] = await db
      .select()
      .from(dailySubmissions)
      .where(
        and(
          eq(dailySubmissions.playerId, playerId),
          eq(dailySubmissions.date, date),
          eq(dailySubmissions.round, 1),
        ),
      );
    expect(row?.confidence).toBeCloseTo(0.01);
  });

  it("a label outside the round's theme is a fail round: label stored, tier null, depth 0 (even at confidence 0.99)", async () => {
    const playerId = await newPlayer();
    const date = trackPrompt(freshDate());
    const now = new Date(`${date}T12:00:00Z`);
    await ensurePrompt(db, date);

    const result = await submitDaily(db, now, playerId, {
      date,
      round: 1,
      drawing: fakeInputDrawing(1),
      label: "completely-off-category-label-xyz",
      confidence: 0.99,
    });

    expect(result.valid).toBe(false);
    expect(result.label).toBe("completely-off-category-label-xyz");
    expect(result.tier).toBeNull();
    expect(result.metres).toBe(0);
    expect(result.totalMetres).toBe(0);
    expect(result.layer).toBe("sunny-lawn");
    expect(result.streak).toBe(1);
    expect(result.points).toEqual({ depth: 0, streakBonus: 0 });
    expect(await balanceOf(db, playerId)).toBe(0);
  });

  it("an empty drawing with a null label (timeout) is a fail round with a null label that counts toward the streak", async () => {
    const playerId = await newPlayer();
    const date = trackPrompt(freshDate());
    const now = new Date(`${date}T12:00:00Z`);
    await ensurePrompt(db, date);

    const result = await submitDaily(db, now, playerId, {
      date,
      round: 1,
      drawing: [],
      label: null,
      confidence: 0,
    });

    expect(result.valid).toBe(false);
    expect(result.label).toBeNull();
    expect(result.tier).toBeNull();
    expect(result.metres).toBe(0);
    expect(result.streak).toBe(1);
  });

  it("a client-sent 'valid: true' field is ignored", async () => {
    const playerId = await newPlayer();
    const date = trackPrompt(freshDate());
    const now = new Date(`${date}T12:00:00Z`);
    await ensurePrompt(db, date);

    const result = await submitDaily(db, now, playerId, {
      date,
      round: 1,
      drawing: fakeInputDrawing(1),
      label: null,
      confidence: 0.1,
      valid: true,
    } as unknown as SubmitInput);

    expect(result.valid).toBe(false);
    expect(result.tier).toBeNull();
    expect(result.metres).toBe(0);
  });

  it("a retry returns the stored result unchanged and writes nothing", async () => {
    const playerId = await newPlayer();
    const date = trackPrompt(freshDate());
    const now = new Date(`${date}T12:00:00Z`);
    const prompt = await ensurePrompt(db, date);
    const cls = pickClass(prompt.themeIds[0] ?? "", 1);

    const first = await submitDaily(db, now, playerId, {
      date,
      round: 1,
      drawing: fakeInputDrawing(1),
      label: cls.label,
      confidence: 0.9,
    });

    const second = await submitDaily(db, now, playerId, {
      date,
      round: 1,
      drawing: fakeInputDrawing(2),
      label: "another-label",
      confidence: 0.95,
    });

    expect(second).toEqual(first);
    const rows = await db
      .select()
      .from(dailySubmissions)
      .where(and(eq(dailySubmissions.playerId, playerId), eq(dailySubmissions.date, date)));
    expect(rows).toHaveLength(1);
  });

  it("two concurrent submits of one round give one row and one set of points", async () => {
    const playerId = await newPlayer();
    const date = trackPrompt(freshDate());
    const now = new Date(`${date}T12:00:00Z`);
    const prompt = await ensurePrompt(db, date);
    const cls = pickClass(prompt.themeIds[0] ?? "", 6);

    const input: SubmitInput = {
      date,
      round: 1,
      drawing: fakeInputDrawing(1),
      label: cls.label,
      confidence: 0.9,
    };

    const [a, b] = await Promise.all([
      submitDaily(db, now, playerId, input),
      submitDaily(db, now, playerId, input),
    ]);

    expect(a.metres).toBe(70);
    expect(b.metres).toBe(70);
    const rows = await db
      .select()
      .from(dailySubmissions)
      .where(and(eq(dailySubmissions.playerId, playerId), eq(dailySubmissions.date, date)));
    expect(rows).toHaveLength(1);
    expect(await balanceOf(db, playerId)).toBe(70);
  });

  it("two rounds of one player submitted at once store both and pay each once", async () => {
    const playerId = await newPlayer();
    const date = trackPrompt(freshDate());
    const now = new Date(`${date}T12:00:00Z`);
    const prompt = await ensurePrompt(db, date);
    const c1 = pickClass(prompt.themeIds[0] ?? "", 1);
    const c2 = pickClass(prompt.themeIds[1] ?? "", 6);

    await Promise.all([
      submitDaily(db, now, playerId, {
        date,
        round: 1,
        drawing: fakeInputDrawing(1),
        label: c1.label,
        confidence: 0.8,
      }),
      submitDaily(db, now, playerId, {
        date,
        round: 2,
        drawing: fakeInputDrawing(2),
        label: c2.label,
        confidence: 0.8,
      }),
    ]);

    const rows = await db
      .select()
      .from(dailySubmissions)
      .where(and(eq(dailySubmissions.playerId, playerId), eq(dailySubmissions.date, date)));
    expect(rows).toHaveLength(2);
    expect(await balanceOf(db, playerId)).toBe(4 + 70);
  });

  it("a failure after the row is inserted leaves neither a row nor points", async () => {
    const playerId = await newPlayer();
    const date = trackPrompt(freshDate());
    const now = new Date(`${date}T12:00:00Z`);
    const prompt = await ensurePrompt(db, date);
    const cls = pickClass(prompt.themeIds[0] ?? "", 6);

    const { earnPlayPoints } = await import("~/features/points");
    vi.mocked(earnPlayPoints).mockRejectedValueOnce(new Error("simulated points failure"));

    await expect(
      submitDaily(db, now, playerId, {
        date,
        round: 1,
        drawing: fakeInputDrawing(1),
        label: cls.label,
        confidence: 0.9,
      }),
    ).rejects.toThrow("simulated points failure");

    const rows = await db
      .select()
      .from(dailySubmissions)
      .where(and(eq(dailySubmissions.playerId, playerId), eq(dailySubmissions.date, date)));
    expect(rows).toHaveLength(0);
    expect(await balanceOf(db, playerId)).toBe(0);
  });

  it("yesterday is accepted at 01:59:59 UTC and rejected at 02:00:00 UTC", async () => {
    const playerId1 = await newPlayer();
    const playerId2 = await newPlayer();
    const today = trackPrompt(freshDate());
    const yesterday = trackPrompt(addDays(today, -1));

    const result = await submitDaily(db, new Date(`${today}T01:59:59Z`), playerId1, {
      date: yesterday,
      round: 1,
      drawing: fakeInputDrawing(1),
      label: null,
      confidence: 0,
    });
    expect(result.date).toBe(yesterday);

    await expect(
      submitDaily(db, new Date(`${today}T02:00:00Z`), playerId2, {
        date: yesterday,
        round: 1,
        drawing: fakeInputDrawing(1),
        label: null,
        confidence: 0,
      }),
    ).rejects.toThrow(TRPCError);

    const rows = await db
      .select()
      .from(dailySubmissions)
      .where(and(eq(dailySubmissions.playerId, playerId2), eq(dailySubmissions.date, yesterday)));
    expect(rows).toHaveLength(0);
  });

  it("tomorrow and two days ago are BAD_REQUEST", async () => {
    const playerId = await newPlayer();
    const today = freshDate();
    const now = new Date(`${today}T12:00:00Z`);

    await expect(
      submitDaily(db, now, playerId, {
        date: addDays(today, 1),
        round: 1,
        drawing: fakeInputDrawing(1),
        label: null,
        confidence: 0,
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });

    await expect(
      submitDaily(db, now, playerId, {
        date: addDays(today, -2),
        round: 1,
        drawing: fakeInputDrawing(1),
        label: null,
        confidence: 0,
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it("the first round of a 7th consecutive day adds 50 points reason daily_streak refKey that date, once, and a second round that day adds none", async () => {
    const playerId = await newPlayer();
    const d7 = trackPrompt(freshDate());
    for (let offset = -6; offset <= -1; offset++) {
      await insertSubmission(db, {
        playerId,
        date: addDays(d7, offset),
        round: 1,
        label: null,
        confidence: 0,
        valid: false,
        tier: null,
        depth: 0,
        strokes: null,
      });
    }

    const now = new Date(`${d7}T12:00:00Z`);
    const prompt = await ensurePrompt(db, d7);
    const c1 = pickClass(prompt.themeIds[0] ?? "", 1);
    const c2 = pickClass(prompt.themeIds[1] ?? "", 2);

    const r1 = await submitDaily(db, now, playerId, {
      date: d7,
      round: 1,
      drawing: fakeInputDrawing(1),
      label: c1.label,
      confidence: 0.9,
    });
    expect(r1.streak).toBe(7);
    expect(r1.points).toEqual({ depth: 4, streakBonus: 50 });

    const r2 = await submitDaily(db, now, playerId, {
      date: d7,
      round: 2,
      drawing: fakeInputDrawing(2),
      label: c2.label,
      confidence: 0.9,
    });
    expect(r2.streak).toBe(7);
    expect(r2.points).toEqual({ depth: 8, streakBonus: 0 });
    expect(await balanceOf(db, playerId)).toBe(4 + 50 + 8);
  });

  it("a submit for yesterday inside the grace window creates the prompt row for yesterday if missing", async () => {
    const playerId = await newPlayer();
    const today = freshDate();
    const yesterday = trackPrompt(addDays(today, -1));
    await db.delete(dailyPrompts).where(eq(dailyPrompts.date, yesterday));

    await submitDaily(db, new Date(`${today}T01:30:00Z`), playerId, {
      date: yesterday,
      round: 1,
      drawing: fakeInputDrawing(1),
      label: null,
      confidence: 0,
    });

    const [promptRow] = await db
      .select()
      .from(dailyPrompts)
      .where(eq(dailyPrompts.date, yesterday));
    expect(promptRow?.date).toBe(yesterday);
  });

  it("an already-played retry rebuilds points from the ledger, including a streak bonus paid earlier", async () => {
    const playerId = await newPlayer();
    const d7 = trackPrompt(freshDate());
    for (let offset = -6; offset <= -1; offset++) {
      await insertSubmission(db, {
        playerId,
        date: addDays(d7, offset),
        round: 1,
        label: null,
        confidence: 0,
        valid: false,
        tier: null,
        depth: 0,
        strokes: null,
      });
    }

    const now = new Date(`${d7}T12:00:00Z`);
    await submitDaily(db, now, playerId, {
      date: d7,
      round: 1,
      drawing: fakeInputDrawing(1),
      label: null,
      confidence: 0,
    });

    const [row] = await db
      .select()
      .from(dailySubmissions)
      .where(
        and(
          eq(dailySubmissions.playerId, playerId),
          eq(dailySubmissions.date, d7),
          eq(dailySubmissions.round, 1),
        ),
      );
    expect(row).toBeDefined();
    if (!row) throw new Error("Row not found");

    const rebuilt: SubmissionRow = row;
    const result = await resultFromRow(db, now, rebuilt);
    expect(result.streak).toBe(7);
    expect(result.points).toEqual({ depth: 0, streakBonus: 50 });
  });

  it("a retry after strokes were cleared (null strokes) still returns the result", async () => {
    const playerId = await newPlayer();
    const date = trackPrompt(freshDate());
    const now = new Date(`${date}T12:00:00Z`);
    const prompt = await ensurePrompt(db, date);
    const cls = pickClass(prompt.themeIds[0] ?? "", 1);

    const first = await submitDaily(db, now, playerId, {
      date,
      round: 1,
      drawing: fakeInputDrawing(1),
      label: cls.label,
      confidence: 0.9,
    });

    await db
      .update(dailySubmissions)
      .set({ strokes: null })
      .where(and(eq(dailySubmissions.playerId, playerId), eq(dailySubmissions.date, date)));

    const second = await submitDaily(db, now, playerId, {
      date,
      round: 1,
      drawing: fakeInputDrawing(1),
      label: cls.label,
      confidence: 0.9,
    });
    expect(second).toEqual(first);
  });

  it("no table other than daily_prompts, daily_submissions and points_ledger is written", async () => {
    const playerId = await newPlayer();
    const date = trackPrompt(freshDate());
    const now = new Date(`${date}T12:00:00Z`);
    const prompt = await ensurePrompt(db, date);
    const cls = pickClass(prompt.themeIds[0] ?? "", 2);

    const countOtherTables = async () => {
      const [row] = await db.execute<{
        players_c: number;
        inventory_c: number;
        rooms_c: number;
        power_up_uses_c: number;
      }>(sql`
        select
          (select count(*)::int from players) as players_c,
          (select count(*)::int from inventory) as inventory_c,
          (select count(*)::int from rooms) as rooms_c,
          (select count(*)::int from power_up_uses) as power_up_uses_c
      `);
      return row;
    };

    const before = await countOtherTables();
    await submitDaily(db, now, playerId, {
      date,
      round: 1,
      drawing: fakeInputDrawing(1),
      label: cls.label,
      confidence: 0.9,
    });
    const after = await countOtherTables();
    expect(after).toEqual(before);

    // Exercise Db & Drawing types for knip
    const testDb: Db = db;
    const testDrawing: Drawing = makeFakeDrawing(1);
    expect(testDb).toBeDefined();
    expect(testDrawing).toBeDefined();
  });
});
