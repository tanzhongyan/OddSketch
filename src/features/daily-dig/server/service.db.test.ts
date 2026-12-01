import { randomUUID } from "node:crypto";
import { THEMES, themeById } from "@repo/shared/contract";
import { eq, inArray } from "drizzle-orm";
import { afterEach, describe, expect, it, vi } from "vitest";
import { db } from "~/server/db";
import { dailyPrompts, dailySubmissions, players } from "~/server/db/schema";
import { scheduleForDate, validDay } from "../rotation";
import { addDays } from "../schedule";
import {
  clearOverride,
  ensurePrompt,
  overridePrompt,
  type PromptRow,
  scheduleView,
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
});
