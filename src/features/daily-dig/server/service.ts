import { themeById } from "@repo/shared/contract";
import { TRPCError } from "@trpc/server";
import { eq, sql } from "drizzle-orm";
import type { Tx } from "~/features/points";
import type { Db } from "~/server/db";
import { dailyPrompts, dailySubmissions } from "~/server/db/schema";
import { scheduleForDate, validDay } from "../rotation";
import { addDays, isValidDateString } from "../schedule";

export type PromptRow = {
  date: string;
  themeIds: string[];
  challenge: boolean;
};

export type ScheduleViewDay = {
  date: string;
  themeIds: string[];
  source: "rotation" | "override";
  played: boolean;
};

export type SubmissionRow = typeof dailySubmissions.$inferSelect;

function arraysEqual(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

/**
 * Ensures a prompt row exists for the given UTC date.
 * Computes the 7 themes from the rotation, inserts with on-conflict do nothing,
 * then reads and returns the stored row.
 */
export async function ensurePrompt(dbOrTx: Db | Tx, date: string): Promise<PromptRow> {
  const day = scheduleForDate(date);
  await dbOrTx
    .insert(dailyPrompts)
    .values({
      date,
      themeIds: day.slots.map((s) => s.themeId),
      challenge: day.challenge,
    })
    .onConflictDoNothing();

  const [row] = await dbOrTx
    .select({
      date: dailyPrompts.date,
      themeIds: dailyPrompts.themeIds,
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
 * Sets or replaces the 7 theme ids for a date before any round of that date is stored.
 * Rejects invalid dates or invalid theme sets with BAD_REQUEST, and played dates with CONFLICT.
 */
export async function overridePrompt(
  db: Db,
  input: { date: string; themeIds: readonly string[]; actorId: string },
): Promise<PromptRow> {
  if (!isValidDateString(input.date)) {
    throw new TRPCError({ code: "BAD_REQUEST", message: `Invalid date: ${input.date}` });
  }
  const check = validDay(input.themeIds);
  if (!check.ok) {
    throw new TRPCError({ code: "BAD_REQUEST", message: `Invalid day: ${check.reason}` });
  }

  const themeIds = [...input.themeIds];
  const challenge = themeIds.some((id) => themeById(id)?.pool === "wildcard");

  return await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`daily_prompt:${input.date}`}))`);
    await tx
      .select({ date: dailyPrompts.date })
      .from(dailyPrompts)
      .where(eq(dailyPrompts.date, input.date))
      .for("update");

    const [playedRow] = await tx
      .select({ count: sql<number>`count(*)::int` })
      .from(dailySubmissions)
      .where(eq(dailySubmissions.date, input.date));
    if ((playedRow?.count ?? 0) > 0) {
      throw new TRPCError({
        code: "CONFLICT",
        message: `Date ${input.date} already has stored rounds and cannot be overridden`,
      });
    }

    const [row] = await tx
      .insert(dailyPrompts)
      .values({ date: input.date, themeIds, challenge })
      .onConflictDoUpdate({
        target: dailyPrompts.date,
        set: { themeIds, challenge },
      })
      .returning({
        date: dailyPrompts.date,
        themeIds: dailyPrompts.themeIds,
        challenge: dailyPrompts.challenge,
      });

    if (!row) {
      throw new Error(`Failed to override prompt for date: ${input.date}`);
    }
    return row;
  });
}

/**
 * Rewrites a date's prompt row back to the deterministic rotation under the same guards as overridePrompt.
 */
export async function clearOverride(
  db: Db,
  input: { date: string; actorId: string },
): Promise<PromptRow> {
  if (!isValidDateString(input.date)) {
    throw new TRPCError({ code: "BAD_REQUEST", message: `Invalid date: ${input.date}` });
  }
  let themeIds: string[];
  try {
    themeIds = scheduleForDate(input.date).slots.map((s) => s.themeId);
  } catch (error) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: error instanceof Error ? error.message : `Invalid date: ${input.date}`,
    });
  }
  return await overridePrompt(db, { date: input.date, themeIds, actorId: input.actorId });
}

/**
 * Returns the daily schedule across an inclusive date range with source (`rotation` or `override`)
 * and whether any round has been stored (`played`).
 */
export async function scheduleView(
  db: Db,
  input: { from: string; to: string },
): Promise<ScheduleViewDay[]> {
  if (!isValidDateString(input.from) || !isValidDateString(input.to) || input.from > input.to) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `Invalid date range: ${input.from} to ${input.to}`,
    });
  }

  const storedRows = await db.execute<{
    date: string;
    theme_ids: string[] | null;
    rounds_count: number;
  }>(sql`
    select
      coalesce(p.date, s.date)::text as date,
      p.theme_ids as theme_ids,
      coalesce(s.cnt, 0)::int as rounds_count
    from daily_prompts p
    full outer join (
      select date, count(*)::int as cnt
      from daily_submissions
      where date >= ${input.from} and date <= ${input.to}
      group by date
    ) s on s.date = p.date
    where coalesce(p.date, s.date) >= ${input.from} and coalesce(p.date, s.date) <= ${input.to}
  `);

  const byDate = new Map<string, { themeIds: string[] | null; roundsCount: number }>();
  for (const row of storedRows) {
    byDate.set(row.date, { themeIds: row.theme_ids, roundsCount: row.rounds_count });
  }

  const out: ScheduleViewDay[] = [];
  for (let d = input.from; d <= input.to; d = addDays(d, 1)) {
    let rotIds: string[];
    try {
      rotIds = scheduleForDate(d).slots.map((s) => s.themeId);
    } catch (error) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: error instanceof Error ? error.message : `Invalid date: ${d}`,
      });
    }
    const stored = byDate.get(d);
    const themeIds = stored?.themeIds ?? rotIds;
    const source: "rotation" | "override" =
      stored?.themeIds && !arraysEqual(stored.themeIds, rotIds) ? "override" : "rotation";
    out.push({
      date: d,
      themeIds,
      source,
      played: (stored?.roundsCount ?? 0) > 0,
    });
  }

  return out;
}
