import { and, eq, inArray, sql } from "drizzle-orm";
import { afterEach, describe, expect, it } from "vitest";
import { addDays } from "~/features/daily-dig";
import { ensurePrompt } from "~/features/daily-dig/server";
import { db } from "~/server/db";
import { dailyPrompts, dailySubmissions, players, pointsLedger } from "~/server/db/schema";
import { seedDailyDemo } from "./seed-daily-demo";
import { unseed } from "./unseed";

let dateCounter = 0;
const freshRecordingDay = (): string => {
  dateCounter++;
  const day = String((dateCounter % 28) + 1).padStart(2, "0");
  const month = String((Math.floor(dateCounter / 28) % 12) + 1).padStart(2, "0");
  return `2040-${month}-${day}`;
};

afterEach(async () => {
  await unseed(db);
});

describe("seedDailyDemo", { timeout: 30_000 }, () => {
  it("creates fake players with is_seed true and fake submissions for 15 days", async () => {
    const recordingDay = freshRecordingDay();
    const result = await seedDailyDemo(db, { recordingDay });

    expect(result.players).toBe(60);
    expect(result.submissions).toBeGreaterThan(0);

    const seedPlayers = await db.select().from(players).where(eq(players.isSeed, true));
    expect(seedPlayers).toHaveLength(60);

    const dates = await db
      .selectDistinct({ date: dailySubmissions.date })
      .from(dailySubmissions)
      .where(
        inArray(
          dailySubmissions.playerId,
          seedPlayers.map((p) => p.id),
        ),
      );

    expect(dates).toHaveLength(15);
    const dateStrings = dates.map((d) => d.date);
    for (let offset = -14; offset <= 0; offset++) {
      const expectedDate = addDays(recordingDay, offset);
      expect(dateStrings).toContain(expectedDate);
    }
  });

  it("running it twice adds no rows", async () => {
    const recordingDay = freshRecordingDay();
    const result1 = await seedDailyDemo(db, { recordingDay });
    expect(result1.players).toBe(60);
    expect(result1.submissions).toBeGreaterThan(0);

    const seededPlayerIds = Array.from(
      { length: 60 },
      (_, i) => `00000000-0000-4000-8000-${String(i + 1).padStart(12, "0")}`,
    );

    const [playersBefore] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(players)
      .where(inArray(players.id, seededPlayerIds));
    const [submissionsBefore] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(dailySubmissions)
      .where(inArray(dailySubmissions.playerId, seededPlayerIds));

    const result2 = await seedDailyDemo(db, { recordingDay });

    const [playersAfter] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(players)
      .where(inArray(players.id, seededPlayerIds));
    const [submissionsAfter] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(dailySubmissions)
      .where(inArray(dailySubmissions.playerId, seededPlayerIds));

    expect(playersAfter?.count).toBe(playersBefore?.count);
    expect(submissionsAfter?.count).toBe(submissionsBefore?.count);
    expect(result2.submissions).toBe(0);
  });

  it("writes no points ledger rows for the fake players", async () => {
    const recordingDay = freshRecordingDay();
    await seedDailyDemo(db, { recordingDay });

    const seedPlayers = await db
      .select({ id: players.id })
      .from(players)
      .where(eq(players.isSeed, true));
    expect(seedPlayers.length).toBeGreaterThan(0);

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

  it("the recording day has at least 4 labels under 2% of the valid answers and one over 30%", async () => {
    const recordingDay = freshRecordingDay();
    await seedDailyDemo(db, { recordingDay });

    const validSubs = await db
      .select({ label: dailySubmissions.label })
      .from(dailySubmissions)
      .where(and(eq(dailySubmissions.date, recordingDay), eq(dailySubmissions.valid, true)));

    const total = validSubs.length;
    expect(total).toBeGreaterThan(0);

    const counts = new Map<string, number>();
    for (const sub of validSubs) {
      if (sub.label !== null) {
        counts.set(sub.label, (counts.get(sub.label) ?? 0) + 1);
      }
    }

    let over30Count = 0;
    let under2Count = 0;
    for (const count of counts.values()) {
      const share = (100 * count) / total;
      if (share > 30) {
        over30Count++;
      }
      if (share < 2) {
        under2Count++;
      }
    }

    expect(over30Count).toBeGreaterThanOrEqual(1);
    expect(under2Count).toBeGreaterThanOrEqual(4);
  });

  it("spookyThemeId pre-inserts that theme's prompt row for the recording day, and ensurePrompt then returns it", async () => {
    const recordingDay = freshRecordingDay();
    const spookyThemeId = "spk-witch";
    await seedDailyDemo(db, { recordingDay, spookyThemeId });

    const promptRow = await ensurePrompt(db, recordingDay);
    expect(promptRow.themeId).toBe(spookyThemeId);
    expect(promptRow.prompt).toBe("What's in the witch's cupboard?");

    const dbRows = await db.select().from(dailyPrompts).where(eq(dailyPrompts.date, recordingDay));
    expect(dbRows).toHaveLength(1);
    expect(dbRows[0]?.themeId).toBe(spookyThemeId);
  });

  it("seed players are removable by the platform's unseed()", async () => {
    const recordingDay = freshRecordingDay();
    await seedDailyDemo(db, { recordingDay });

    const seedPlayersBefore = await db
      .select({ id: players.id })
      .from(players)
      .where(eq(players.isSeed, true));
    expect(seedPlayersBefore.length).toBe(60);

    const seedPlayerIds = seedPlayersBefore.map((p) => p.id);
    const subsBefore = await db
      .select({ id: dailySubmissions.id })
      .from(dailySubmissions)
      .where(inArray(dailySubmissions.playerId, seedPlayerIds));
    expect(subsBefore.length).toBeGreaterThan(0);

    const unseedResult = await unseed(db);
    expect(unseedResult.players).toBe(60);

    const seedPlayersAfter = await db
      .select({ id: players.id })
      .from(players)
      .where(eq(players.isSeed, true));
    expect(seedPlayersAfter).toHaveLength(0);

    const subsAfter = await db
      .select({ id: dailySubmissions.id })
      .from(dailySubmissions)
      .where(inArray(dailySubmissions.playerId, seedPlayerIds));
    expect(subsAfter).toHaveLength(0);
  });
});
