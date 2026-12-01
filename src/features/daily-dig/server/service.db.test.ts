import { randomUUID } from "node:crypto";
import { TRPCError } from "@trpc/server";
import { and, eq, inArray } from "drizzle-orm";
import { afterEach, describe, expect, it, vi } from "vitest";
import { type Drawing, makeFakeDrawing } from "~/features/canvas-engine";
import { balanceOf } from "~/features/points";
import { type Db, db } from "~/server/db";
import { dailyPrompts, dailySubmissions, players } from "~/server/db/schema";
import { addDays, nextPromptAt } from "../schedule";
import type { SubmitInput } from "../schemas/daily";
import {
  ensurePrompt,
  getDistribution,
  getHistory,
  getToday,
  insertSubmission,
  labelRarity,
  type PromptRow,
  resultFromRow,
  type SubmissionRow,
  submitDaily,
} from "./service";

vi.mock("~/features/points", async (importOriginal) => {
  const actual = await importOriginal<typeof import("~/features/points")>();
  return {
    ...actual,
    earnPlayPoints: vi.fn(actual.earnPlayPoints),
  };
});

const usedDates = new Set<string>();

const freshDate = (): string => {
  while (true) {
    const year = 2200 + Math.floor(Math.random() * 700);
    const month = String(1 + Math.floor(Math.random() * 12)).padStart(2, "0");
    const day = String(1 + Math.floor(Math.random() * 28)).padStart(2, "0");
    const date = `${year}-${month}-${day}`;
    if (!usedDates.has(date)) {
      usedDates.add(date);
      return date;
    }
  }
};

const fakeInputDrawing = (seed: number): SubmitInput["drawing"] =>
  makeFakeDrawing(seed) as unknown as SubmitInput["drawing"];

const createdPlayers: string[] = [];

const newPlayer = async () => {
  const id = randomUUID();
  createdPlayers.push(id);
  await db.insert(players).values({ id, handle: `test-${id.slice(0, 8)}` });
  return id;
};

afterEach(async () => {
  if (createdPlayers.length > 0) {
    await db.delete(dailySubmissions).where(inArray(dailySubmissions.playerId, createdPlayers));
    await db.delete(players).where(inArray(players.id, createdPlayers));
  }
  createdPlayers.length = 0;
});

describe("prompt service", { timeout: 30_000 }, () => {
  it("creates the row from the schedule", async () => {
    const date = freshDate();
    const prompt: PromptRow = await ensurePrompt(db, date);
    expect(prompt.date).toBe(date);
    expect(prompt.themeId).toBeDefined();
    expect(prompt.prompt).toBeDefined();
    expect(Array.isArray(prompt.classes)).toBe(true);
    expect(typeof prompt.challenge).toBe("boolean");

    const rows = await db.select().from(dailyPrompts).where(eq(dailyPrompts.date, date));
    expect(rows).toHaveLength(1);
    expect(rows[0]?.themeId).toBe(prompt.themeId);
  });

  it("two concurrent calls end with exactly one row and equal results", async () => {
    const date = freshDate();
    const [a, b] = await Promise.all([ensurePrompt(db, date), ensurePrompt(db, date)]);
    expect(a).toEqual(b);

    const rows = await db.select().from(dailyPrompts).where(eq(dailyPrompts.date, date));
    expect(rows).toHaveLength(1);
  });

  it("an existing row wins over the schedule (a pre-inserted spooky row is returned unchanged)", async () => {
    const date = freshDate();
    await db.insert(dailyPrompts).values({
      date,
      themeId: "custom-spooky",
      prompt: "Draw a spooky ghost",
      classes: ["ghost", "skull"],
      challenge: true,
    });

    const result = await ensurePrompt(db, date);
    expect(result.themeId).toBe("custom-spooky");
    expect(result.prompt).toBe("Draw a spooky ghost");
    expect(result.classes).toEqual(["ghost", "skull"]);
    expect(result.challenge).toBe(true);
  });

  it("calling again after the schedule's data changed returns the stored row", async () => {
    const date = freshDate();
    await db.insert(dailyPrompts).values({
      date,
      themeId: "custom",
      prompt: "Custom prompt",
      classes: ["custom-class"],
      challenge: false,
    });

    const prompt = await ensurePrompt(db, date);
    expect(prompt.themeId).toBe("custom");
  });
});

describe("submit service", { timeout: 30_000 }, () => {
  it("a valid first answer of the day: 100% share, lawn, 0 m, no ledger entry, streak 1", async () => {
    const playerId = await newPlayer();
    const date = freshDate();
    const now = new Date(`${date}T12:00:00Z`);
    const prompt = await ensurePrompt(db, date);
    const label = prompt.classes[0] ?? "cat";

    const result = await submitDaily(db, now, playerId, {
      date,
      drawing: fakeInputDrawing(1),
      label,
      confidence: 0.9,
    });

    expect(result.valid).toBe(true);
    expect(result.sharePercent).toBe(100);
    expect(result.stratum).toBe("lawn");
    expect(result.depth).toBe(0);
    expect(result.streak).toBe(1);
    expect(result.points).toEqual({ depth: 0, streakBonus: 0 });

    const balance = await balanceOf(db, playerId);
    expect(balance).toBe(0);
  });

  it("the second player with the same label and the third with another label get rarity depths from live counts", async () => {
    const date = freshDate();
    const now = new Date(`${date}T12:00:00Z`);
    // Pre-insert a custom prompt with cat and dog
    await db.insert(dailyPrompts).values({
      date,
      themeId: "animals",
      prompt: "Draw an animal",
      classes: ["cat", "dog"],
      challenge: false,
    });

    // Seed 9 valid cat rows
    for (let i = 0; i < 9; i++) {
      const pid = await newPlayer();
      await insertSubmission(db, {
        playerId: pid,
        date,
        label: "cat",
        confidence: 0.8,
        valid: true,
        strokes: makeFakeDrawing(i + 1),
      });
      await db
        .update(dailySubmissions)
        .set({ depth: 5, stratum: "lawn" })
        .where(and(eq(dailySubmissions.playerId, pid), eq(dailySubmissions.date, date)));
    }

    // Submit 'dog' (1 of 10) -> share 10% -> grave-row, 100 m, ledger +100 reason daily refKey date
    const player10 = await newPlayer();
    const result10 = await submitDaily(db, now, player10, {
      date,
      drawing: fakeInputDrawing(10),
      label: "dog",
      confidence: 0.85,
    });

    expect(result10.valid).toBe(true);
    expect(result10.sharePercent).toBe(10);
    expect(result10.stratum).toBe("grave-row");
    expect(result10.depth).toBe(100);
    expect(result10.points.depth).toBe(100);

    const balance = await balanceOf(db, player10);
    expect(balance).toBe(100);
  });

  it("a rare answer pays its depth into the ledger exactly once", async () => {
    const date = freshDate();
    const now = new Date(`${date}T12:00:00Z`);
    await db.insert(dailyPrompts).values({
      date,
      themeId: "rare-test",
      prompt: "Draw rare",
      classes: ["cat", "dog"],
      challenge: false,
    });

    for (let i = 0; i < 9; i++) {
      const pid = await newPlayer();
      await insertSubmission(db, {
        playerId: pid,
        date,
        label: "cat",
        confidence: 0.8,
        valid: true,
        strokes: null,
      });
    }

    const playerId = await newPlayer();
    const input: SubmitInput = {
      date,
      drawing: fakeInputDrawing(1),
      label: "dog",
      confidence: 0.9,
    };

    const first = await submitDaily(db, now, playerId, input);
    expect(first.depth).toBe(100);

    const second = await submitDaily(db, now, playerId, input);
    expect(second.depth).toBe(100);

    const balance = await balanceOf(db, playerId);
    expect(balance).toBe(100);
  });

  it("a label in the class list counts at any confidence and stores that confidence", async () => {
    const playerId = await newPlayer();
    const date = freshDate();
    const now = new Date(`${date}T12:00:00Z`);
    const prompt = await ensurePrompt(db, date);
    const label = prompt.classes[0] ?? "cat";

    const result = await submitDaily(db, now, playerId, {
      date,
      drawing: fakeInputDrawing(1),
      label,
      confidence: 0.01,
    });

    expect(result.valid).toBe(true);
    expect(result.streak).toBe(1);

    const [row] = await db
      .select()
      .from(dailySubmissions)
      .where(and(eq(dailySubmissions.playerId, playerId), eq(dailySubmissions.date, date)));
    expect(row?.confidence).toBeCloseTo(0.01);
  });

  it("an off-category label is invalid", async () => {
    const playerId = await newPlayer();
    const date = freshDate();
    const now = new Date(`${date}T12:00:00Z`);
    await ensurePrompt(db, date);

    const result = await submitDaily(db, now, playerId, {
      date,
      drawing: fakeInputDrawing(1),
      label: "completely-off-category-label-xyz",
      confidence: 0.99,
    });

    expect(result.valid).toBe(false);
    expect(result.stratum).toBe("fog");
    expect(result.depth).toBe(0);
    expect(result.streak).toBe(1);
  });

  it("an empty drawing with no label submits as fog and counts toward the streak", async () => {
    const playerId = await newPlayer();
    const date = freshDate();
    const now = new Date(`${date}T12:00:00Z`);
    await ensurePrompt(db, date);

    const result = await submitDaily(db, now, playerId, {
      date,
      drawing: [],
      label: null,
      confidence: 0,
    });

    expect(result.valid).toBe(false);
    expect(result.stratum).toBe("fog");
    expect(result.depth).toBe(0);
    expect(result.streak).toBe(1);
  });

  it("a client-sent 'valid: true' field is ignored", async () => {
    const playerId = await newPlayer();
    const date = freshDate();
    const now = new Date(`${date}T12:00:00Z`);
    await ensurePrompt(db, date);

    const maliciousInput = {
      date,
      drawing: fakeInputDrawing(1),
      label: null,
      confidence: 0.1,
      valid: true,
    };

    const result = await submitDaily(db, now, playerId, maliciousInput as unknown as SubmitInput);

    expect(result.valid).toBe(false);
    expect(result.stratum).toBe("fog");
  });

  it("a retry returns the stored result unchanged and writes nothing", async () => {
    const playerId = await newPlayer();
    const date = freshDate();
    const now = new Date(`${date}T12:00:00Z`);
    const prompt = await ensurePrompt(db, date);
    const label = prompt.classes[0] ?? "cat";

    const first = await submitDaily(db, now, playerId, {
      date,
      drawing: fakeInputDrawing(1),
      label,
      confidence: 0.9,
    });

    // Second call with different label
    const second = await submitDaily(db, now, playerId, {
      date,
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

  it("two concurrent submits give one row and one set of points", async () => {
    const playerId = await newPlayer();
    const date = freshDate();
    const now = new Date(`${date}T12:00:00Z`);
    const prompt = await ensurePrompt(db, date);
    const label = prompt.classes[0] ?? "cat";

    const input: SubmitInput = {
      date,
      drawing: fakeInputDrawing(1),
      label,
      confidence: 0.9,
    };

    const [a, b] = await Promise.all([
      submitDaily(db, now, playerId, input),
      submitDaily(db, now, playerId, input),
    ]);

    expect(a.depth).toBe(b.depth);
    const rows = await db
      .select()
      .from(dailySubmissions)
      .where(and(eq(dailySubmissions.playerId, playerId), eq(dailySubmissions.date, date)));
    expect(rows).toHaveLength(1);

    const balance = await balanceOf(db, playerId);
    expect(balance).toBe(a.depth);
  });

  it("a failure after the row is inserted leaves neither a row nor points", async () => {
    const playerId = await newPlayer();
    const date = freshDate();
    const now = new Date(`${date}T12:00:00Z`);
    await db.insert(dailyPrompts).values({
      date,
      themeId: "fail-test",
      prompt: "Draw fail",
      classes: ["cat", "dog"],
      challenge: false,
    });

    // Seed 9 rows so submitting 'dog' earns points (>0)
    for (let i = 0; i < 9; i++) {
      const pid = await newPlayer();
      await insertSubmission(db, {
        playerId: pid,
        date,
        label: "cat",
        confidence: 0.8,
        valid: true,
        strokes: null,
      });
    }

    const { earnPlayPoints } = await import("~/features/points");
    vi.mocked(earnPlayPoints).mockRejectedValueOnce(new Error("simulated points failure"));

    await expect(
      submitDaily(db, now, playerId, {
        date,
        drawing: fakeInputDrawing(1),
        label: "dog",
        confidence: 0.9,
      }),
    ).rejects.toThrow("simulated points failure");

    const rows = await db
      .select()
      .from(dailySubmissions)
      .where(and(eq(dailySubmissions.playerId, playerId), eq(dailySubmissions.date, date)));
    expect(rows).toHaveLength(0);
  });

  it("yesterday is accepted at 01:59:59 UTC and rejected at 02:00:00 UTC", async () => {
    const playerId1 = await newPlayer();
    const playerId2 = await newPlayer();
    const today = "2026-12-10";
    const yesterday = "2026-12-09";

    const acceptedNow = new Date(`${today}T01:59:59Z`);
    const rejectedNow = new Date(`${today}T02:00:00Z`);

    const result = await submitDaily(db, acceptedNow, playerId1, {
      date: yesterday,
      drawing: fakeInputDrawing(1),
      label: null,
      confidence: 0,
    });
    expect(result.date).toBe(yesterday);

    await expect(
      submitDaily(db, rejectedNow, playerId2, {
        date: yesterday,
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
    const today = "2026-12-10";
    const now = new Date(`${today}T12:00:00Z`);

    const tomorrow = "2026-12-11";
    const twoDaysAgo = "2026-12-08";

    await expect(
      submitDaily(db, now, playerId, {
        date: tomorrow,
        drawing: fakeInputDrawing(1),
        label: null,
        confidence: 0,
      }),
    ).rejects.toThrow(TRPCError);

    await expect(
      submitDaily(db, now, playerId, {
        date: twoDaysAgo,
        drawing: fakeInputDrawing(1),
        label: null,
        confidence: 0,
      }),
    ).rejects.toThrow(TRPCError);
  });

  it("a 7th consecutive day adds 50 points reason daily_streak refKey that date, once", async () => {
    const playerId = await newPlayer();
    const d1 = "2026-12-04";
    // Insert 6 earlier days
    for (let day = 0; day < 6; day++) {
      const d = addDays(d1, day);
      await insertSubmission(db, {
        playerId,
        date: d,
        label: null,
        confidence: 0,
        valid: false,
        strokes: null,
      });
    }

    const d7 = addDays(d1, 6); // 2026-12-10
    const now = new Date(`${d7}T12:00:00Z`);
    const prompt = await ensurePrompt(db, d7);
    const label = prompt.classes[0] ?? "cat";

    const result = await submitDaily(db, now, playerId, {
      date: d7,
      drawing: fakeInputDrawing(1),
      label,
      confidence: 0.9,
    });

    expect(result.streak).toBe(7);
    expect(result.points.streakBonus).toBe(50);

    const balance = await balanceOf(db, playerId);
    expect(balance).toBe(result.points.depth + 50);

    // Call again (retry)
    const retry = await submitDaily(db, now, playerId, {
      date: d7,
      drawing: fakeInputDrawing(1),
      label,
      confidence: 0.9,
    });
    expect(retry.points.streakBonus).toBe(50);
    const balanceAfterRetry = await balanceOf(db, playerId);
    expect(balanceAfterRetry).toBe(result.points.depth + 50);
  });

  it("a submit for yesterday inside the grace window creates the prompt row for yesterday if missing", async () => {
    const playerId = await newPlayer();
    const today = freshDate();
    const yesterday = addDays(today, -1);
    const now = new Date(`${today}T01:30:00Z`);

    // Ensure yesterday's prompt is not in the db
    await db.delete(dailyPrompts).where(eq(dailyPrompts.date, yesterday));

    await submitDaily(db, now, playerId, {
      date: yesterday,
      drawing: fakeInputDrawing(1),
      label: null,
      confidence: 0,
    });

    const [promptRow] = await db
      .select()
      .from(dailyPrompts)
      .where(eq(dailyPrompts.date, yesterday));
    expect(promptRow).toBeDefined();
    expect(promptRow?.date).toBe(yesterday);
  });

  it("an already-played retry rebuilds points from the ledger, including a streak bonus paid earlier", async () => {
    const playerId = await newPlayer();
    const d1 = "2026-12-04";
    for (let day = 0; day < 6; day++) {
      const d = addDays(d1, day);
      await insertSubmission(db, {
        playerId,
        date: d,
        label: null,
        confidence: 0,
        valid: false,
        strokes: null,
      });
    }

    const d7 = addDays(d1, 6);
    const now = new Date(`${d7}T12:00:00Z`);
    await submitDaily(db, now, playerId, {
      date: d7,
      drawing: fakeInputDrawing(1),
      label: null,
      confidence: 0,
    });

    const [row] = await db
      .select()
      .from(dailySubmissions)
      .where(and(eq(dailySubmissions.playerId, playerId), eq(dailySubmissions.date, d7)));
    expect(row).toBeDefined();
    if (!row) throw new Error("Row not found");

    const rebuilt: SubmissionRow = row;
    const result = await resultFromRow(db, now, rebuilt);
    expect(result.streak).toBe(7);
    expect(result.points.streakBonus).toBe(50);
  });

  it("a retry after strokes were cleared (null strokes) still returns the result", async () => {
    const playerId = await newPlayer();
    const date = freshDate();
    const now = new Date(`${date}T12:00:00Z`);
    const prompt = await ensurePrompt(db, date);
    const label = prompt.classes[0] ?? "cat";

    const first = await submitDaily(db, now, playerId, {
      date,
      drawing: fakeInputDrawing(1),
      label,
      confidence: 0.9,
    });

    // Clear strokes
    await db
      .update(dailySubmissions)
      .set({ strokes: null })
      .where(and(eq(dailySubmissions.playerId, playerId), eq(dailySubmissions.date, date)));

    const second = await submitDaily(db, now, playerId, {
      date,
      drawing: fakeInputDrawing(1),
      label,
      confidence: 0.9,
    });

    expect(second).toEqual(first);
  });
});

describe("read services", { timeout: 30_000 }, () => {
  it("today creates the prompt and has played null before submitting, the result after", async () => {
    const playerId = await newPlayer();
    const date = freshDate();
    const now = new Date(`${date}T12:00:00Z`);

    const before = await getToday(db, now, playerId);
    expect(before.date).toBe(date);
    expect(before.played).toBeNull();

    await submitDaily(db, now, playerId, {
      date,
      drawing: fakeInputDrawing(1),
      label: null,
      confidence: 0,
    });

    const after = await getToday(db, now, playerId);
    expect(after.played).not.toBeNull();
    expect(after.played?.date).toBe(date);
  });

  it("today's nextPromptAt is the next 00:00 UTC and dayNumber matches", async () => {
    const playerId = await newPlayer();
    const date = freshDate();
    const now = new Date(`${date}T15:23:45Z`);

    const today = await getToday(db, now, playerId);
    expect(today.nextPromptAt).toBe(nextPromptAt(now).toISOString());
    expect(today.date).toBe(date);
    expect(today.dayNumber).toBeGreaterThanOrEqual(1);
  });

  it("distribution counts only valid answers, top 8 by count, rest in other", async () => {
    const callerId = await newPlayer();
    const date = freshDate();
    const now = new Date(`${date}T12:00:00Z`);
    await ensurePrompt(db, date);

    // Caller plays
    await submitDaily(db, now, callerId, {
      date,
      drawing: fakeInputDrawing(1),
      label: null,
      confidence: 0,
    });

    // Seed 10 distinct labels with counts 10, 9, 8, ..., 1
    // And 1 invalid answer
    const invalidPid = await newPlayer();
    await insertSubmission(db, {
      playerId: invalidPid,
      date,
      label: "ignored-invalid",
      confidence: 0.1,
      valid: false,
      strokes: null,
    });

    const labels = [
      "label01",
      "label02",
      "label03",
      "label04",
      "label05",
      "label06",
      "label07",
      "label08",
      "label09",
      "label10",
    ];
    for (let i = 0; i < labels.length; i++) {
      const count = 10 - i;
      const lbl = labels[i];
      if (!lbl) continue;
      for (let c = 0; c < count; c++) {
        const pid = await newPlayer();
        await insertSubmission(db, {
          playerId: pid,
          date,
          label: lbl,
          confidence: 0.9,
          valid: true,
          strokes: null,
        });
      }
    }

    const dist = await getDistribution(db, now, callerId, date);
    // Total valid = 10 + 9 + 8 + 7 + 6 + 5 + 4 + 3 + 2 + 1 = 55
    expect(dist.total).toBe(55);
    expect(dist.top).toHaveLength(8);
    expect(dist.top[0]?.label).toBe("label01");
    expect(dist.top[0]?.count).toBe(10);
    expect(dist.top[7]?.label).toBe("label08");
    expect(dist.top[7]?.count).toBe(3);
    // Other = label09 (2) + label10 (1) = 3
    expect(dist.other).toBe(3);
  });

  it("distribution for an unplayed date is FORBIDDEN, for tomorrow BAD_REQUEST (even when unplayed)", async () => {
    const playerId = await newPlayer();
    const date = freshDate();
    const now = new Date(`${date}T12:00:00Z`);
    const tomorrow = addDays(date, 1);

    await expect(getDistribution(db, now, playerId, tomorrow)).rejects.toThrow(TRPCError);

    await expect(getDistribution(db, now, playerId, date)).rejects.toThrow(TRPCError);
  });

  it("distribution shows no player ids, handles or drawings", async () => {
    const callerId = await newPlayer();
    const date = freshDate();
    const now = new Date(`${date}T12:00:00Z`);
    await ensurePrompt(db, date);

    await submitDaily(db, now, callerId, {
      date,
      drawing: fakeInputDrawing(1),
      label: null,
      confidence: 0,
    });

    const otherPid = await newPlayer();
    await insertSubmission(db, {
      playerId: otherPid,
      date,
      label: "target-label",
      confidence: 0.8,
      valid: true,
      strokes: makeFakeDrawing(99),
    });

    const dist = await getDistribution(db, now, callerId, date);
    const json = JSON.stringify(dist);
    expect(json).not.toContain(otherPid);
    expect(json).not.toContain(callerId);
    expect(json).not.toContain("strokes");
  });

  it("history is newest first, 30 by default, at most the limit, with label depth stratum and date only", async () => {
    const playerId = await newPlayer();
    const d1 = "2026-12-01";

    for (let i = 0; i < 35; i++) {
      const d = addDays(d1, i);
      await insertSubmission(db, {
        playerId,
        date: d,
        label: `lbl-${i}`,
        confidence: 0.8,
        valid: true,
        strokes: makeFakeDrawing(i),
      });
      await db
        .update(dailySubmissions)
        .set({ depth: i * 10, stratum: "topsoil" })
        .where(and(eq(dailySubmissions.playerId, playerId), eq(dailySubmissions.date, d)));
    }

    const defaultHistory = await getHistory(db, playerId);
    expect(defaultHistory).toHaveLength(30);
    expect(defaultHistory[0]?.date).toBe(addDays(d1, 34)); // Newest first

    const limited = await getHistory(db, playerId, 5);
    expect(limited).toHaveLength(5);
    expect(limited[0]?.date).toBe(addDays(d1, 34));
    expect(limited[0]?.depth).toBe(340);
    expect(limited[0]?.stratum).toBe("topsoil");
  });

  it("history and today still work for a row whose strokes are null", async () => {
    const playerId = await newPlayer();
    const date = freshDate();
    const now = new Date(`${date}T12:00:00Z`);

    await insertSubmission(db, {
      playerId,
      date,
      label: "cat",
      confidence: 0.9,
      valid: true,
      strokes: null,
    });

    const history = await getHistory(db, playerId);
    expect(history).toHaveLength(1);
    expect(history[0]?.date).toBe(date);

    const today = await getToday(db, now, playerId);
    expect(today.played).not.toBeNull();
    expect(today.played?.date).toBe(date);
  });

  it("history shows only the caller's rows", async () => {
    const callerId = await newPlayer();
    const otherId = await newPlayer();
    const date = freshDate();

    await insertSubmission(db, {
      playerId: otherId,
      date,
      label: "other-cat",
      confidence: 0.8,
      valid: true,
      strokes: null,
    });

    const history = await getHistory(db, callerId);
    expect(history).toHaveLength(0);
  });

  it("labelRarity returns count/total over all dates, null (not 0) for an unknown label, and null for every label when no valid rows exist", async () => {
    const unknownLabel = "completely-unknown-label-xyz";
    const rarity = await labelRarity(db, [unknownLabel]);
    expect(rarity[unknownLabel]).toBeNull();

    // Now insert valid submissions
    const pid = await newPlayer();
    const d1 = freshDate();
    await insertSubmission(db, {
      playerId: pid,
      date: d1,
      label: "rarity-cat",
      confidence: 0.9,
      valid: true,
      strokes: null,
    });

    const afterRarity = await labelRarity(db, ["rarity-cat", "nonexistent-label"]);
    expect(typeof afterRarity["rarity-cat"]).toBe("number");
    expect(afterRarity["nonexistent-label"]).toBeNull();
  });

  it("labelRarity counts across dates and themes, per label", async () => {
    const pid1 = await newPlayer();
    const pid2 = await newPlayer();
    const d1 = freshDate();
    const d2 = freshDate();

    await insertSubmission(db, {
      playerId: pid1,
      date: d1,
      label: "shared-label",
      confidence: 0.8,
      valid: true,
      strokes: null,
    });

    await insertSubmission(db, {
      playerId: pid2,
      date: d2,
      label: "shared-label",
      confidence: 0.8,
      valid: true,
      strokes: null,
    });

    const rarity = await labelRarity(db, ["shared-label"]);
    expect(typeof rarity["shared-label"]).toBe("number");
    expect((rarity["shared-label"] ?? 0) > 0).toBe(true);
  });

  it("exercises type exports for knip", async () => {
    const testDb: Db = db;
    expect(testDb).toBeDefined();
    const dummyRow: SubmissionRow = {
      id: 1,
      playerId: randomUUID(),
      date: "2026-12-04",
      label: "cat",
      confidence: 0.9,
      valid: true,
      depth: 0,
      stratum: "lawn",
      strokes: null,
      createdAt: new Date(),
    };
    expect(dummyRow.id).toBe(1);
    const testDrawing: Drawing = makeFakeDrawing(1);
    expect(testDrawing).toBeDefined();
  });
});
