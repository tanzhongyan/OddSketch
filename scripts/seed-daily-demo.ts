/**
 * Demo seed script for daily-dig.
 * Inserts fake past daily_submissions for fake players for the 14 days before
 * the recording day, and fake submissions for the recording day itself.
 * Local and demo databases only, removal is `bun scripts/unseed.ts` (platform).
 *
 * Usage: bun scripts/seed-daily-demo.ts <YYYY-MM-DD> [spookyThemeId]
 */

import { and, eq } from "drizzle-orm";
import { makeFakeDrawing } from "~/features/canvas-engine";
import { addDays, isValidAnswer, rarityToDepth, themeById } from "~/features/daily-dig";
import { ensurePrompt, insertSubmission } from "~/features/daily-dig/server/service";
import type { db as defaultDb } from "~/server/db";
import { dailyPrompts, dailySubmissions, players } from "~/server/db/schema";
import { assertNotProductionEnv } from "./unseed";

export type Db = typeof defaultDb;

export interface SeedDailyDemoOptions {
  recordingDay: string;
  players?: number;
  spookyThemeId?: string;
}

/** Small seeded mulberry32 generator. Deterministic per seed. */
function createPrng(seed: number): () => number {
  let state = seed | 0;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Formats a fixed UUID from an index so reruns find the exact same ids. */
function deterministicPlayerId(index: number): string {
  return `00000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`;
}

/** Inserts one deterministic submission for a seeded player; returns whether a row was added. */
async function insertOne(
  db: Db,
  playerId: string,
  day: string,
  label: string,
  confidence: number,
  classes: readonly string[],
  drawingSeed: number,
): Promise<boolean> {
  const valid = isValidAnswer({ label, confidence }, classes);
  const strokes = makeFakeDrawing(drawingSeed >>> 0);
  const inserted = await insertSubmission(db, {
    playerId,
    date: day,
    label,
    confidence,
    valid,
    strokes,
  });
  return inserted !== null;
}

/**
 * Seeds fake players and submissions for 15 days ending on recordingDay.
 * Uses insertSubmission only (no points earned). Reruns add no duplicate rows.
 */
export async function seedDailyDemo(
  db: Db,
  opts: SeedDailyDemoOptions,
): Promise<{ players: number; submissions: number }> {
  const playerCount = opts.players ?? 60;

  // 1. Pre-insert spooky prompt row for recordingDay if provided (R16.6)
  if (opts.spookyThemeId) {
    const spookyTheme = themeById(opts.spookyThemeId);
    if (!spookyTheme) {
      throw new Error(`Unknown spooky theme id: ${opts.spookyThemeId}`);
    }
    await db
      .insert(dailyPrompts)
      .values({
        date: opts.recordingDay,
        themeId: spookyTheme.id,
        prompt: spookyTheme.prompt,
        classes: [...spookyTheme.classes],
        challenge: false,
      })
      .onConflictDoNothing();
  }

  // 2. Insert fake players with fixed ids and isSeed: true (R16.3)
  const playerRows = Array.from({ length: playerCount }, (_, i) => ({
    id: deterministicPlayerId(i),
    handle: `demo-player-${i + 1}`,
    character: "ghost",
    isSeed: true,
  }));
  await db.insert(players).values(playerRows).onConflictDoNothing();

  let newlyInsertedSubmissions = 0;
  const days: string[] = [];
  for (let offset = -14; offset <= 0; offset++) {
    days.push(addDays(opts.recordingDay, offset));
  }

  // 3. For each of the 14 days before and recordingDay itself, insert submissions
  for (let d = 0; d < days.length; d++) {
    const day = days[d];
    if (!day) continue;

    const isRecordingDay = d === days.length - 1;
    const prompt = await ensurePrompt(db, day);
    const classes = prompt.classes;

    if (isRecordingDay) {
      // Long tail distribution over classes (R16.2):
      // - First label: ~40% of answers (> 30%)
      // - Next two labels: ~15% each
      // - At least four labels holding under 2% of valid answers (count = 1 for N >= 51)
      const count0 = Math.round(playerCount * 0.4);
      const count1 = Math.round(playerCount * 0.15);
      const count2 = Math.round(playerCount * 0.15);

      for (let p = 0; p < playerCount; p++) {
        let label: string;
        if (p < count0) {
          label = classes[0] ?? "unknown";
        } else if (p < count0 + count1) {
          label = classes[1] ?? classes[0] ?? "unknown";
        } else if (p < count0 + count1 + count2) {
          label = classes[2] ?? classes[0] ?? "unknown";
        } else if (p === count0 + count1 + count2) {
          label = classes[3] ?? classes[0] ?? "unknown";
        } else if (p === count0 + count1 + count2 + 1) {
          label = classes[4] ?? classes[0] ?? "unknown";
        } else if (p === count0 + count1 + count2 + 2) {
          label = classes[5] ?? classes[0] ?? "unknown";
        } else if (p === count0 + count1 + count2 + 3) {
          label = classes[6] ?? classes[0] ?? "unknown";
        } else {
          const remainderIdx = p - (count0 + count1 + count2 + 4);
          const extraClasses = classes.slice(7);
          label =
            extraClasses.length > 0
              ? (extraClasses[remainderIdx % extraClasses.length] ?? classes[0] ?? "unknown")
              : (classes[0] ?? "unknown");
        }

        const playerRow = playerRows[p];
        if (!playerRow) continue;

        if (await insertOne(db, playerRow.id, day, label, 0.85, classes, (p + 1) * 31)) {
          newlyInsertedSubmissions++;
        }
      }
    } else {
      // Past 14 days: deterministic submissions derived from (playerIndex, day)
      for (let p = 0; p < playerCount; p++) {
        const offset = d - 14;
        const rnd = createPrng(((p + 1) * 10007 + Math.abs(offset) * 37) >>> 0);
        const labelIdx = Math.floor(rnd() * classes.length);
        const label = classes[labelIdx] ?? "unknown";
        const confidence = Number((0.65 + rnd() * 0.3).toFixed(4));
        const playerRow = playerRows[p];
        if (!playerRow) continue;

        if (
          await insertOne(
            db,
            playerRow.id,
            day,
            label,
            confidence,
            classes,
            (p + 1) * 100 + Math.abs(offset),
          )
        ) {
          newlyInsertedSubmissions++;
        }
      }
    }
  }

  // 4. Set each valid row's depth and stratum with rarityToDepth over the final counts
  for (const day of days) {
    const validRows = await db
      .select({
        label: dailySubmissions.label,
      })
      .from(dailySubmissions)
      .where(and(eq(dailySubmissions.date, day), eq(dailySubmissions.valid, true)));

    const total = validRows.length;
    if (total > 0) {
      const counts = new Map<string, number>();
      for (const row of validRows) {
        if (row.label !== null) {
          counts.set(row.label, (counts.get(row.label) ?? 0) + 1);
        }
      }

      for (const [label, count] of counts) {
        const { depth, stratum } = rarityToDepth(count, total);
        await db
          .update(dailySubmissions)
          .set({ depth, stratum })
          .where(
            and(
              eq(dailySubmissions.date, day),
              eq(dailySubmissions.valid, true),
              eq(dailySubmissions.label, label),
            ),
          );
      }
    }
  }

  return {
    players: playerCount,
    submissions: newlyInsertedSubmissions,
  };
}

// CLI entry point
if ((import.meta as unknown as { main?: boolean }).main) {
  try {
    assertNotProductionEnv(process.env);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }

  const recordingDay = process.argv[2];
  if (!recordingDay) {
    console.error("Usage: bun scripts/seed-daily-demo.ts <YYYY-MM-DD> [spookyThemeId]");
    process.exit(1);
  }

  const spookyThemeId = process.argv[3];
  const { db } = await import("~/server/db");
  const result = await seedDailyDemo(db, { recordingDay, spookyThemeId });
  console.log(
    `seed-daily-demo: inserted ${result.players} players, ${result.submissions} submissions`,
  );
  process.exit(0);
}
