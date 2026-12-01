import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { THEMES, themeById, tierOf } from "@repo/shared/contract";
import { and, eq, inArray, sql } from "drizzle-orm";
import { afterEach, describe, expect, it } from "vitest";
import { addDays, roundDepth, validDay } from "~/features/daily-dig";
import { ensurePrompt } from "~/features/daily-dig/server";
import { db } from "~/server/db";
import { dailyPrompts, dailySubmissions, players, pointsLedger } from "~/server/db/schema";
import { seedDailyDemo } from "./seed-daily-demo";
import { unseed } from "./unseed";

let dateCounter = 0;
const freshRecordingDay = (): string => {
  dateCounter++;
  return addDays("2038-01-15", dateCounter * 20);
};

const seededPromptDates: string[] = [];
const trackRange = (recordingDay: string) => {
  for (let offset = -14; offset <= 0; offset++) {
    seededPromptDates.push(addDays(recordingDay, offset));
  }
  return recordingDay;
};

const validOverrideThemes = (): string[] => {
  const chosen: string[] = [];
  for (const theme of THEMES) {
    if (chosen.length === 7) break;
    if (theme.pool === "wildcard") continue;
    const candidate = [...chosen, theme.id];
    if (candidate.length === 7) {
      if (validDay(candidate).ok) return candidate;
    } else {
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
  throw new Error("Could not construct valid override themes");
};

afterEach(async () => {
  await unseed(db);
  if (seededPromptDates.length > 0) {
    await db.delete(dailyPrompts).where(inArray(dailyPrompts.date, seededPromptDates));
    seededPromptDates.length = 0;
  }
});

describe("seedDailyDemo", { timeout: 60_000 }, () => {
  it("creates fake players with is_seed true and fake rounds 1 to 7 for 15 days", async () => {
    const recordingDay = trackRange(freshRecordingDay());
    const result = await seedDailyDemo(db, { recordingDay });

    expect(result.players).toBe(60);
    expect(result.submissions).toBe(60 * 15 * 7);

    const seedPlayers = await db.select().from(players).where(eq(players.isSeed, true));
    expect(seedPlayers).toHaveLength(60);

    const playerIds = seedPlayers.map((p) => p.id);
    const dates = await db
      .selectDistinct({ date: dailySubmissions.date })
      .from(dailySubmissions)
      .where(inArray(dailySubmissions.playerId, playerIds));
    expect(dates).toHaveLength(15);

    const dateStrings = dates.map((d) => d.date);
    for (let offset = -14; offset <= 0; offset++) {
      expect(dateStrings).toContain(addDays(recordingDay, offset));
    }

    const rounds = await db
      .selectDistinct({ round: dailySubmissions.round })
      .from(dailySubmissions)
      .where(
        and(inArray(dailySubmissions.playerId, playerIds), eq(dailySubmissions.date, recordingDay)),
      );
    expect(rounds.map((r) => r.round).sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it("running it twice adds no rows", async () => {
    const recordingDay = trackRange(freshRecordingDay());
    const result1 = await seedDailyDemo(db, { recordingDay, players: 20 });
    expect(result1.players).toBe(20);
    expect(result1.submissions).toBe(20 * 15 * 7);

    const seededPlayerIds = Array.from(
      { length: 20 },
      (_, i) => `00000000-0000-4000-8000-${String(i + 1).padStart(12, "0")}`,
    );

    const [playersBefore] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(players)
      .where(inArray(players.id, seededPlayerIds));
    const [subsBefore] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(dailySubmissions)
      .where(inArray(dailySubmissions.playerId, seededPlayerIds));

    const result2 = await seedDailyDemo(db, { recordingDay, players: 20 });

    const [playersAfter] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(players)
      .where(inArray(players.id, seededPlayerIds));
    const [subsAfter] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(dailySubmissions)
      .where(inArray(dailySubmissions.playerId, seededPlayerIds));

    expect(playersAfter?.count).toBe(playersBefore?.count);
    expect(subsAfter?.count).toBe(subsBefore?.count);
    expect(result2.submissions).toBe(0);
  });

  it("writes no points ledger rows for the fake players", async () => {
    const recordingDay = trackRange(freshRecordingDay());
    await seedDailyDemo(db, { recordingDay, players: 10 });

    const seedPlayers = await db
      .select({ id: players.id })
      .from(players)
      .where(eq(players.isSeed, true));
    expect(seedPlayers).toHaveLength(10);

    const ledgerRows = await db
      .select()
      .from(pointsLedger)
      .where(
        inArray(
          pointsLedger.playerId,
          seedPlayers.map((p) => p.id),
        ),
      );
    expect(ledgerRows).toHaveLength(0);
  });

  it("each recording-day round has at least 4 labels under 5% of its valid answers and one over 30%", async () => {
    const recordingDay = trackRange(freshRecordingDay());
    await seedDailyDemo(db, { recordingDay });

    for (let round = 1; round <= 7; round++) {
      const validSubs = await db
        .select({ label: dailySubmissions.label })
        .from(dailySubmissions)
        .where(
          and(
            eq(dailySubmissions.date, recordingDay),
            eq(dailySubmissions.round, round),
            eq(dailySubmissions.valid, true),
          ),
        );

      const total = validSubs.length;
      expect(total).toBeGreaterThan(0);

      const counts = new Map<string, number>();
      for (const sub of validSubs) {
        if (sub.label !== null) {
          counts.set(sub.label, (counts.get(sub.label) ?? 0) + 1);
        }
      }

      let over30Count = 0;
      let under5Count = 0;
      for (const count of counts.values()) {
        const share = (100 * count) / total;
        if (share > 30) over30Count++;
        if (share < 5) under5Count++;
      }

      expect(over30Count).toBeGreaterThanOrEqual(1);
      expect(under5Count).toBeGreaterThanOrEqual(4);
    }
  });

  it("stored tier and depth match tierOf and roundDepth for every valid seeded round, and fail rounds store depth 0", async () => {
    const recordingDay = trackRange(freshRecordingDay());
    await seedDailyDemo(db, { recordingDay, players: 20 });

    const prompt = await ensurePrompt(db, recordingDay);
    const rows = await db
      .select()
      .from(dailySubmissions)
      .where(eq(dailySubmissions.date, recordingDay));

    expect(rows.length).toBe(20 * 7);
    let sawFail = false;
    let sawValid = false;
    for (const row of rows) {
      const themeId = prompt.themeIds[row.round - 1] ?? "";
      if (row.valid) {
        sawValid = true;
        const expectedTier = row.label ? tierOf(themeId, row.label) : null;
        expect(expectedTier).not.toBeNull();
        expect(row.tier).toBe(expectedTier);
        expect(row.depth).toBe(roundDepth(expectedTier));
      } else {
        sawFail = true;
        expect(row.tier).toBeNull();
        expect(row.depth).toBe(0);
      }
    }
    expect(sawValid).toBe(true);
    expect(sawFail).toBe(true);
  });

  it("recordingThemeIds sets the recording day through overridePrompt, ensurePrompt then returns them, and a rerun leaves them unchanged", async () => {
    const recordingDay = trackRange(freshRecordingDay());
    const themeIds = validOverrideThemes();

    await seedDailyDemo(db, { recordingDay, players: 10, recordingThemeIds: themeIds });
    const prompt1 = await ensurePrompt(db, recordingDay);
    expect(prompt1.themeIds).toEqual(themeIds);

    // Rerun skips CONFLICT cleanly and leaves themes unchanged
    const rerun = await seedDailyDemo(db, {
      recordingDay,
      players: 10,
      recordingThemeIds: themeIds,
    });
    expect(rerun.submissions).toBe(0);
    const prompt2 = await ensurePrompt(db, recordingDay);
    expect(prompt2.themeIds).toEqual(themeIds);
  });

  it("seed players are removable by the platform's unseed()", async () => {
    const recordingDay = trackRange(freshRecordingDay());
    await seedDailyDemo(db, { recordingDay, players: 10 });

    const seedPlayersBefore = await db
      .select({ id: players.id })
      .from(players)
      .where(eq(players.isSeed, true));
    expect(seedPlayersBefore).toHaveLength(10);

    const seedPlayerIds = seedPlayersBefore.map((p) => p.id);
    const unseedResult = await unseed(db);
    expect(unseedResult.players).toBe(10);

    const remainingPlayers = await db.select().from(players).where(eq(players.isSeed, true));
    expect(remainingPlayers).toHaveLength(0);

    const remainingSubs = await db
      .select()
      .from(dailySubmissions)
      .where(inArray(dailySubmissions.playerId, seedPlayerIds));
    expect(remainingSubs).toHaveLength(0);
  });

  it("the CLI entry exits 1 and writes nothing when NODE_ENV is production or VERCEL_ENV is production or preview", async () => {
    const recordingDay = freshRecordingDay();
    const scriptPath = resolve(import.meta.dirname, "seed-daily-demo.ts");
    const cases = [
      { NODE_ENV: "production", VERCEL_ENV: "" },
      { NODE_ENV: "development", VERCEL_ENV: "production" },
      { NODE_ENV: "development", VERCEL_ENV: "preview" },
    ] as const;
    for (const envOver of cases) {
      const res = spawnSync("bun", [scriptPath, recordingDay], {
        env: { ...process.env, ...envOver },
        encoding: "utf8",
        timeout: 15_000,
      });
      expect(res.status).toBe(1);
      expect(res.stderr).toMatch(/Refusing to seed daily demo:/);
    }

    const seedPlayers = await db.select().from(players).where(eq(players.isSeed, true));
    expect(seedPlayers).toHaveLength(0);
  });
});
