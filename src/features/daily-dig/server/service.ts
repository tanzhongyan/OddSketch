import { themeById, themeLabels } from "@repo/shared/contract";
import { TRPCError } from "@trpc/server";
import { and, asc, desc, eq, inArray, isNotNull, lte, sql } from "drizzle-orm";
import type { Drawing } from "~/features/canvas-engine";
import { earnPlayPoints, type Tx } from "~/features/points";
import type { Db } from "~/server/db";
import { dailyPrompts, dailySubmissions, pointsLedger } from "~/server/db/schema";
import { FOG, rarityToDepth } from "../rarity";
import { scheduleForDate } from "../rotation";
import { dayNumber, isSubmittableDate, nextPromptAt, utcDate } from "../schedule";
import type {
  Distribution,
  HistoryItem,
  Result,
  StratumIdSchema,
  SubmitInput,
  Today,
} from "../schemas/daily";
import { currentStreak, STREAK_BONUS, streakBonusFor } from "../streak";
import { isValidAnswer } from "../validity";

export type PromptRow = {
  date: string;
  themeId: string;
  prompt: string;
  classes: string[];
  challenge: boolean;
};

export type SubmissionRow = typeof dailySubmissions.$inferSelect;

/**
 * Ensures a prompt row exists for the given UTC date.
 * If missing, computes the prompt from the schedule and inserts it with on-conflict do nothing.
 * Returns the stored prompt row.
 */
export async function ensurePrompt(dbOrTx: Db | Tx, date: string): Promise<PromptRow> {
  const day = scheduleForDate(date);
  const theme = themeById(day.slots[0]?.themeId ?? "");
  if (!theme) throw new Error(`No scheduled theme for date: ${date}`);
  await dbOrTx
    .insert(dailyPrompts)
    .values({
      date,
      themeId: theme.id,
      prompt: theme.prompt,
      classes: themeLabels(theme),
      challenge: day.challenge,
    })
    .onConflictDoNothing();

  const [row] = await dbOrTx
    .select({
      date: dailyPrompts.date,
      themeId: dailyPrompts.themeId,
      prompt: dailyPrompts.prompt,
      classes: dailyPrompts.classes,
      challenge: dailyPrompts.challenge,
    })
    .from(dailyPrompts)
    .where(eq(dailyPrompts.date, date));

  if (!row) {
    throw new Error(`Failed to ensure prompt for date: ${date}`);
  }

  return row;
}

/**
 * Inserts an initial submission row with depth 0 and stratum "lawn" (valid) or "fog" (invalid).
 * Returns { id } on success, or null if a submission already existed for (playerId, date).
 */
export async function insertSubmission(
  txOrDb: Tx | Db,
  row: {
    playerId: string;
    date: string;
    label: string | null;
    confidence: number;
    valid: boolean;
    strokes: Drawing | SubmitInput["drawing"] | null;
  },
): Promise<{ id: number } | null> {
  const inserted = await txOrDb
    .insert(dailySubmissions)
    .values({
      playerId: row.playerId,
      date: row.date,
      label: row.label,
      confidence: row.confidence,
      valid: row.valid,
      depth: 0,
      stratum: row.valid ? "lawn" : "fog",
      strokes: row.strokes,
    })
    .onConflictDoNothing()
    .returning({ id: dailySubmissions.id });

  const first = inserted[0];
  if (!first) {
    return null;
  }
  return { id: first.id };
}

/**
 * Reconstructs a Result object from a stored submission row.
 * Validity, depth, and stratum are read from storage.
 * sharePercent is computed live from the current counts.
 * Streak is computed as of the row's date.
 * Points are read from the points ledger.
 */
export async function resultFromRow(
  txOrDb: Tx | Db,
  _now: Date,
  row: SubmissionRow,
): Promise<Result> {
  let sharePercent = 0;
  if (row.valid && row.label !== null) {
    const [totalRow] = await txOrDb
      .select({ count: sql<number>`count(*)::int` })
      .from(dailySubmissions)
      .where(and(eq(dailySubmissions.date, row.date), eq(dailySubmissions.valid, true)));
    const total = totalRow?.count ?? 0;

    if (total > 0) {
      const [countRow] = await txOrDb
        .select({ count: sql<number>`count(*)::int` })
        .from(dailySubmissions)
        .where(
          and(
            eq(dailySubmissions.date, row.date),
            eq(dailySubmissions.valid, true),
            eq(dailySubmissions.label, row.label),
          ),
        );
      const count = countRow?.count ?? 0;
      sharePercent = (100 * count) / total;
    }
  }

  const playerDates = await txOrDb
    .select({ date: dailySubmissions.date })
    .from(dailySubmissions)
    .where(and(eq(dailySubmissions.playerId, row.playerId), lte(dailySubmissions.date, row.date)))
    .orderBy(desc(dailySubmissions.date))
    .limit(400);

  const streak = currentStreak(
    playerDates.map((r) => r.date),
    row.date,
  );

  const ledgerRows = await txOrDb
    .select({ delta: pointsLedger.delta, reason: pointsLedger.reason })
    .from(pointsLedger)
    .where(
      and(
        eq(pointsLedger.playerId, row.playerId),
        eq(pointsLedger.refKey, row.date),
        inArray(pointsLedger.reason, ["daily", "daily_streak"]),
      ),
    );

  let depthPoints = 0;
  let streakBonusPoints = 0;
  for (const entry of ledgerRows) {
    if (entry.reason === "daily") {
      depthPoints += entry.delta;
    } else if (entry.reason === "daily_streak") {
      streakBonusPoints += entry.delta;
    }
  }

  return {
    date: row.date,
    dayNumber: dayNumber(row.date),
    valid: row.valid,
    label: row.label,
    depth: row.depth,
    stratum: row.stratum as StratumIdSchema,
    sharePercent,
    streak,
    points: {
      depth: depthPoints,
      streakBonus: streakBonusPoints,
    },
  };
}

/**
 * Submits a daily drawing inside a single database transaction.
 * Computes validity, inserts submission, derives live rarity and depth, updates the row,
 * calculates streak, awards points to the ledger, and returns the Result.
 */
export async function submitDaily(
  db: Db,
  now: Date,
  playerId: string,
  input: SubmitInput,
): Promise<Result> {
  if (!isSubmittableDate(input.date, now)) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `Date ${input.date} is not submittable at the current time`,
    });
  }

  return await db.transaction(async (tx) => {
    const prompt = await ensurePrompt(tx, input.date);
    const valid = isValidAnswer(input.label, prompt.classes);

    const inserted = await insertSubmission(tx, {
      playerId,
      date: input.date,
      label: input.label,
      confidence: input.confidence,
      valid,
      strokes: input.drawing,
    });

    if (!inserted) {
      const [existing] = await tx
        .select()
        .from(dailySubmissions)
        .where(and(eq(dailySubmissions.playerId, playerId), eq(dailySubmissions.date, input.date)));
      if (!existing) {
        throw new Error("Submission not found after conflict");
      }
      return await resultFromRow(tx, now, existing);
    }

    let stratum: StratumIdSchema;
    let depth = 0;

    if (valid && input.label !== null) {
      const [totalRow] = await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(dailySubmissions)
        .where(and(eq(dailySubmissions.date, input.date), eq(dailySubmissions.valid, true)));
      const total = totalRow?.count ?? 1;

      const [countRow] = await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(dailySubmissions)
        .where(
          and(
            eq(dailySubmissions.date, input.date),
            eq(dailySubmissions.valid, true),
            eq(dailySubmissions.label, input.label),
          ),
        );
      const count = countRow?.count ?? 1;

      const rarity = rarityToDepth(count, total);
      stratum = rarity.stratum;
      depth = rarity.depth;
    } else {
      stratum = FOG.stratum;
      depth = FOG.depth;
    }

    await tx
      .update(dailySubmissions)
      .set({ depth, stratum })
      .where(eq(dailySubmissions.id, inserted.id));

    const playerDates = await tx
      .select({ date: dailySubmissions.date })
      .from(dailySubmissions)
      .where(and(eq(dailySubmissions.playerId, playerId), lte(dailySubmissions.date, input.date)))
      .orderBy(desc(dailySubmissions.date))
      .limit(400);

    const streak = currentStreak(
      playerDates.map((r) => r.date),
      input.date,
    );

    if (depth > 0) {
      await earnPlayPoints(tx, {
        playerId,
        amount: depth,
        source: "daily",
        refKey: input.date,
      });
    }

    const bonus = streakBonusFor(streak);
    if (bonus > 0) {
      await earnPlayPoints(tx, {
        playerId,
        amount: STREAK_BONUS,
        source: "daily_streak",
        refKey: input.date,
      });
    }

    const [updatedRow] = await tx
      .select()
      .from(dailySubmissions)
      .where(eq(dailySubmissions.id, inserted.id));

    if (!updatedRow) {
      throw new Error("Updated submission row missing");
    }

    return await resultFromRow(tx, now, updatedRow);
  });
}

/**
 * Returns today's prompt and the player's submission result if already played.
 */
export async function getToday(db: Db, now: Date, playerId: string): Promise<Today> {
  const date = utcDate(now);
  const prompt = await ensurePrompt(db, date);

  const [row] = await db
    .select()
    .from(dailySubmissions)
    .where(and(eq(dailySubmissions.playerId, playerId), eq(dailySubmissions.date, date)));

  const played = row ? await resultFromRow(db, now, row) : null;

  return {
    date: prompt.date,
    dayNumber: dayNumber(prompt.date),
    themeId: prompt.themeId,
    prompt: prompt.prompt,
    classes: prompt.classes,
    challenge: prompt.challenge,
    nextPromptAt: nextPromptAt(now).toISOString(),
    played,
  };
}

/**
 * Returns the answer distribution for a date.
 * Rejects with BAD_REQUEST if date is in the future.
 * Rejects with FORBIDDEN if the player has not submitted for this date.
 */
export async function getDistribution(
  db: Db,
  now: Date,
  playerId: string,
  date: string,
): Promise<Distribution> {
  if (date > utcDate(now)) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `Date ${date} is after today (${utcDate(now)})`,
    });
  }

  const [playedRow] = await db
    .select({ id: dailySubmissions.id })
    .from(dailySubmissions)
    .where(and(eq(dailySubmissions.playerId, playerId), eq(dailySubmissions.date, date)));

  if (!playedRow) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: `You must submit a drawing for ${date} before viewing its distribution`,
    });
  }

  const rows = await db
    .select({
      label: dailySubmissions.label,
      count: sql<number>`count(*)::int`,
    })
    .from(dailySubmissions)
    .where(
      and(
        eq(dailySubmissions.date, date),
        eq(dailySubmissions.valid, true),
        isNotNull(dailySubmissions.label),
      ),
    )
    .groupBy(dailySubmissions.label)
    .orderBy(desc(sql`count(*)`), asc(dailySubmissions.label));

  const total = rows.reduce((sum, r) => sum + r.count, 0);
  const topRows = rows.slice(0, 8);
  const top = topRows.map((r) => ({
    label: r.label ?? "",
    count: r.count,
  }));
  const topCount = top.reduce((sum, r) => sum + r.count, 0);
  const other = total - topCount;

  return {
    date,
    total,
    top,
    other,
  };
}

/**
 * Returns the player's submission history, newest first.
 * Does not expose drawings or other players' data.
 */
export async function getHistory(db: Db, playerId: string, limit = 30): Promise<HistoryItem[]> {
  const safeLimit = Math.min(Math.max(limit, 1), 100);

  const rows = await db
    .select({
      date: dailySubmissions.date,
      label: dailySubmissions.label,
      depth: dailySubmissions.depth,
      stratum: dailySubmissions.stratum,
    })
    .from(dailySubmissions)
    .where(eq(dailySubmissions.playerId, playerId))
    .orderBy(desc(dailySubmissions.date))
    .limit(safeLimit);

  return rows.map((r) => ({
    date: r.date,
    label: r.label,
    depth: r.depth,
    stratum: r.stratum as StratumIdSchema,
  }));
}

/**
 * Computes all-time rarity for a set of labels across all themes and dates.
 * Returns count(valid, label) / count(valid) over all dates.
 * Returns null for any label with no valid submissions or if no valid submissions exist.
 */
export async function labelRarity(
  db: Db,
  labels: string[],
): Promise<Record<string, number | null>> {
  const result: Record<string, number | null> = {};
  if (labels.length === 0) {
    return result;
  }

  const [totalRow] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(dailySubmissions)
    .where(eq(dailySubmissions.valid, true));
  const totalValid = totalRow?.count ?? 0;

  if (totalValid === 0) {
    for (const label of labels) {
      result[label] = null;
    }
    return result;
  }

  const rows = await db
    .select({
      label: dailySubmissions.label,
      count: sql<number>`count(*)::int`,
    })
    .from(dailySubmissions)
    .where(and(eq(dailySubmissions.valid, true), inArray(dailySubmissions.label, labels)))
    .groupBy(dailySubmissions.label);

  const counts = new Map<string, number>();
  for (const row of rows) {
    if (row.label !== null) {
      counts.set(row.label, row.count);
    }
  }

  for (const label of labels) {
    const c = counts.get(label);
    result[label] = c !== undefined && c > 0 ? c / totalValid : null;
  }

  return result;
}
