/**
 * Demo seed script for daily-dig.
 * Inserts fake past daily_submissions for fake players for the 14 days before
 * the recording day, and fake rounds 1 to 7 for the recording day itself.
 * Local and demo databases only; removal is `bun scripts/unseed.ts` (platform).
 *
 * Usage: bun scripts/seed-daily-demo.ts <YYYY-MM-DD> [themeId1 ... themeId7] [--allow-remote]
 */

import { ROUNDS_PER_RUN, themeById, themeLabels, tierOf } from "@repo/shared/contract";
import { TRPCError } from "@trpc/server";
import { makeFakeDrawing } from "~/features/canvas-engine";
import type { Db } from "~/server/db";
import { players } from "~/server/db/schema";
import { assertSeedTarget, positionalArgs } from "./seed-guard";
import { assertNotProductionEnv } from "./unseed";

export interface SeedDailyDemoOptions {
  recordingDay: string;
  players?: number;
  recordingThemeIds?: readonly string[];
}

const SEED_ACTOR_ID = "00000000-0000-4000-8000-000000000000";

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

/**
 * Builds the deterministic label schedule for `playerCount` players on one recording-day round:
 * ~10% fail rounds (half timeout null, half off-theme), and among valid answers:
 * - label 0 holds > 30% (~40%+)
 * - labels 1 and 2 hold ~15% each (when classes.length >= 7)
 * - at least 4 labels hold < 5% (count 1 each for N >= 25)
 */
function recordingDayLabels(classes: readonly string[], playerCount: number): (string | null)[] {
  const failCount = Math.max(2, Math.round(playerCount * 0.1));
  const timeoutCount = Math.floor(failCount / 2);
  const offThemeCount = failCount - timeoutCount;
  const validCount = Math.max(0, playerCount - failCount);

  const validLabels: string[] = [];
  if (validCount > 0 && classes.length > 0) {
    const first = classes[0] ?? "unknown";
    // Reserve 4 tail labels with count 1 each so each is < 5% of valid answers.
    const tailStart = classes.length >= 7 ? 3 : classes.length === 6 ? 2 : 1;
    const tailReserved: string[] = [];
    for (let i = 0; i < 4 && tailStart + i < classes.length; i++) {
      const lbl = classes[tailStart + i];
      if (lbl) tailReserved.push(lbl);
    }

    let remaining = validCount;
    for (const lbl of tailReserved) {
      if (remaining > 0) {
        validLabels.push(lbl);
        remaining--;
      }
    }

    if (classes.length >= 7) {
      const c1 = Math.min(remaining, Math.round(validCount * 0.15));
      for (let i = 0; i < c1; i++) validLabels.push(classes[1] ?? first);
      remaining -= c1;

      const c2 = Math.min(remaining, Math.round(validCount * 0.15));
      for (let i = 0; i < c2; i++) validLabels.push(classes[2] ?? first);
      remaining -= c2;

      // Sprinkle any extra classes past index 6 (up to 1 each) while preserving > 35% for label 0
      const minTop = Math.ceil(validCount * 0.4);
      for (let idx = 7; idx < classes.length && remaining > minTop; idx++) {
        const lbl = classes[idx];
        if (lbl) {
          validLabels.push(lbl);
          remaining--;
        }
      }
    } else if (classes.length === 6) {
      const c1 = Math.min(remaining, Math.round(validCount * 0.15));
      for (let i = 0; i < c1; i++) validLabels.push(classes[1] ?? first);
      remaining -= c1;
    }

    while (remaining > 0) {
      validLabels.push(first);
      remaining--;
    }
  }

  const out: (string | null)[] = [...validLabels];
  for (let i = 0; i < timeoutCount; i++) out.push(null);
  for (let i = 0; i < offThemeCount; i++) out.push("off_theme_demo");
  return out.slice(0, playerCount);
}

/**
 * Seeds fake players and rounds 1..7 for 15 days ending on recordingDay.
 * Uses insertSubmission only (no points earned). Reruns add no duplicate rows.
 */
export async function seedDailyDemo(
  db: Db,
  opts: SeedDailyDemoOptions,
): Promise<{ players: number; submissions: number }> {
  const [
    { ensurePrompt, insertSubmission, overridePrompt },
    { addDays, isValidAnswer, roundDepth },
  ] = await Promise.all([import("~/features/daily-dig/server"), import("~/features/daily-dig")]);
  const playerCount = opts.players ?? 60;

  // 1. Set recordingDay themes through overridePrompt before inserting rounds (R16.6)
  if (opts.recordingThemeIds && opts.recordingThemeIds.length > 0) {
    try {
      await overridePrompt(db, {
        date: opts.recordingDay,
        themeIds: opts.recordingThemeIds,
        actorId: SEED_ACTOR_ID,
      });
    } catch (error) {
      if (!(error instanceof TRPCError && error.code === "CONFLICT")) {
        throw error;
      }
    }
  }

  // 2. Insert fake players with fixed ids and isSeed: true (R16.3)
  const playerRows = Array.from({ length: playerCount }, (_, i) => ({
    id: deterministicPlayerId(i),
    handle: `demo-player-${i + 1}`,
    character: "ghost",
    isSeed: true,
  }));
  await db.insert(players).values(playerRows).onConflictDoNothing();

  const days: string[] = [];
  for (let offset = -14; offset <= 0; offset++) {
    days.push(addDays(opts.recordingDay, offset));
  }

  let newlyInsertedSubmissions = 0;

  // 3. For each of the 15 days and rounds 1..7, insert deterministic submissions via insertSubmission
  for (let d = 0; d < days.length; d++) {
    const day = days[d];
    if (!day) continue;

    const isRecordingDay = d === days.length - 1;
    const prompt = await ensurePrompt(db, day);
    const roundMeta = prompt.themeIds.map((themeId) => {
      const theme = themeById(themeId);
      const classes = theme ? themeLabels(theme) : [];
      return {
        themeId,
        classes,
        recordingLabels: isRecordingDay ? recordingDayLabels(classes, playerCount) : null,
      };
    });

    for (let p = 0; p < playerCount; p++) {
      const playerRow = playerRows[p];
      if (!playerRow) continue;

      const results = await Promise.all(
        Array.from({ length: ROUNDS_PER_RUN }, async (_, idx) => {
          const round = idx + 1;
          const meta = roundMeta[idx];
          if (!meta) return false;

          let label: string | null;
          let confidence: number;
          if (isRecordingDay && meta.recordingLabels) {
            label = meta.recordingLabels[p] ?? null;
            confidence = label === null ? 0 : 0.85;
          } else {
            const offset = d - 14;
            const rnd = createPrng(((p + 1) * 10007 + Math.abs(offset) * 37 + round * 1009) >>> 0);
            const roll = rnd();
            if (roll < 0.05) {
              label = null;
              confidence = 0;
            } else if (roll < 0.1) {
              label = "off_theme_demo";
              confidence = Number((0.4 + rnd() * 0.4).toFixed(4));
            } else {
              const labelIdx = Math.floor(rnd() * meta.classes.length);
              label = meta.classes[labelIdx] ?? null;
              confidence = Number((0.65 + rnd() * 0.3).toFixed(4));
            }
          }

          const valid = isValidAnswer(label, meta.classes);
          const tier = valid && label !== null ? tierOf(meta.themeId, label) : null;
          const depth = roundDepth(tier);
          const seed = ((p + 1) * 1000 + d * 13 + round) >>> 0;
          const strokes = label === null ? [] : makeFakeDrawing(seed);

          const inserted = await insertSubmission(db, {
            playerId: playerRow.id,
            date: day,
            round,
            label,
            confidence,
            valid,
            tier,
            depth,
            strokes,
          });
          return inserted !== null;
        }),
      );

      for (const added of results) {
        if (added) newlyInsertedSubmissions++;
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
    assertNotProductionEnv(process.env, "seed daily demo");
    assertSeedTarget(process.env, process.argv.slice(2));
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exit(1);
  }

  const { isValidDateString } = await import("~/features/daily-dig");
  const [recordingDay, ...themeArgs] = positionalArgs(process.argv.slice(2));
  if (!recordingDay || !isValidDateString(recordingDay)) {
    process.stderr.write(
      "Usage: bun scripts/seed-daily-demo.ts <YYYY-MM-DD> [themeId1 ... themeId7] [--allow-remote]\n",
    );
    process.exit(1);
  }

  const recordingThemeIds = themeArgs.length > 0 ? themeArgs : undefined;
  const { db } = await import("~/server/db");
  const result = await seedDailyDemo(db, { recordingDay, recordingThemeIds });
  process.stdout.write(
    `seed-daily-demo: inserted ${result.players} players, ${result.submissions} submissions\n`,
  );
  process.exit(0);
}
