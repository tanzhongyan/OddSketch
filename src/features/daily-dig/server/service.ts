import { ROUNDS_PER_RUN, type Tier, themeById, themeLabels, tierOf } from "@repo/shared/contract";
import { TRPCError } from "@trpc/server";
import { and, asc, desc, eq, inArray, isNotNull, lte, or, type SQL, sql } from "drizzle-orm";
import type { Drawing } from "~/features/canvas-engine";
import { STARTER_SET } from "~/features/cosmetics";
import { earnPlayPoints, type Tx } from "~/features/points";
import { assistedDates, powerUpsByRound } from "~/features/power-ups/server";
import type { Db } from "~/server/db";
import { dailyPrompts, dailySubmissions, pointsLedger } from "~/server/db/schema";
import { invalidateShared, readShared } from "~/server/shared-cache";
import { layerOf, roundDepth, totalDepth } from "../layers";
import { scheduleForDate, validDay } from "../rotation";
import {
  addDays,
  dayNumber,
  isSubmittableDate,
  isValidDateString,
  nextPromptAt,
  utcDate,
} from "../schedule";
import {
  type Distribution,
  failRatesInputSchema,
  type HistoryItem,
  type Result,
  type SubmitInput,
  type Summary,
  type ThemeFailRate,
  type Today,
} from "../schemas/daily";
import { currentStreak, STREAK_BONUS, streakBonusFor } from "../streak";
import { outcomeOf } from "../validity";

export type PromptRow = {
  date: string;
  themeIds: string[];
  challenge: boolean;
};

const DAILY_PROMPT_TAG = "daily-prompt";

/** Call from a request after a prompt write commits, so the next read sees it. */
export function invalidateDailyPrompt(): void {
  invalidateShared(DAILY_PROMPT_TAG);
}

/** A date's prompt from the shared cache. Every player sees the same prompt, so it holds no user data. */
function readPrompt(db: Db, date: string): Promise<PromptRow> {
  return readShared(() => ensurePrompt(db, date), {
    key: ["daily.prompt", date],
    tags: [DAILY_PROMPT_TAG],
  });
}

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
  const themeIds = day.slots.map((slot) => slot.themeId);
  const [row] = await dbOrTx.execute<PromptRow>(sql`
    with created as (
      insert into daily_prompts (date, theme_ids, challenge)
      values (${date}, array[${sql.join(themeIds, sql`, `)}]::text[], ${day.challenge})
      on conflict do nothing
      returning date::text as date, theme_ids as "themeIds", challenge
    )
    select * from created
    union all
    select date::text as date, theme_ids as "themeIds", challenge
    from daily_prompts where date = ${date}
    limit 1
  `);
  if (row) return row;

  // A concurrent insert committed after this statement's snapshot: read it back.
  const [stored] = await dbOrTx
    .select({
      date: dailyPrompts.date,
      themeIds: dailyPrompts.themeIds,
      challenge: dailyPrompts.challenge,
    })
    .from(dailyPrompts)
    .where(eq(dailyPrompts.date, date));
  if (!stored) {
    throw new Error(`Failed to ensure prompt for date: ${date}`);
  }
  return stored;
}

/**
 * Sets or replaces the 7 theme ids for a date before any round of that date is stored.
 * Rejects invalid dates or invalid theme sets with BAD_REQUEST, and played dates with CONFLICT.
 */
export async function overridePrompt(
  db: Db,
  input: {
    date: string;
    themeIds: readonly string[];
    actorId: string;
    afterWrite?: (tx: Tx, row: PromptRow) => Promise<void>;
  },
): Promise<PromptRow> {
  if (!isValidDateString(input.date)) {
    throw new TRPCError({ code: "BAD_REQUEST", message: `Invalid date: ${input.date}` });
  }
  try {
    scheduleForDate(input.date);
  } catch (error) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: error instanceof Error ? error.message : `Invalid date: ${input.date}`,
    });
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
    if (input.afterWrite) {
      await input.afterWrite(tx, row);
    }
    return row;
  });
}

/**
 * Rewrites a date's prompt row back to the deterministic rotation under the same guards as overridePrompt.
 */
export async function clearOverride(
  db: Db,
  input: {
    date: string;
    actorId: string;
    afterWrite?: (tx: Tx, row: PromptRow) => Promise<void>;
  },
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
  return await overridePrompt(db, {
    date: input.date,
    themeIds,
    actorId: input.actorId,
    afterWrite: input.afterWrite,
  });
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
    from (
      select date, theme_ids
      from daily_prompts
      where date >= ${input.from} and date <= ${input.to}
    ) p
    full outer join (
      select date, count(*)::int as cnt
      from daily_submissions
      where date >= ${input.from} and date <= ${input.to}
      group by date
    ) s on s.date = p.date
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

/**
 * Inserts one round submission row. Returns { id } on success, or null if a row already existed
 * for (playerId, date, round). Shared insert path for `submitDaily` and `scripts/seed-daily-demo.ts`.
 */
export async function insertSubmission(
  txOrDb: Tx | Db,
  row: {
    playerId: string;
    date: string;
    round: number;
    label: string | null;
    confidence: number;
    valid: boolean;
    tier: Tier | null;
    depth: number;
    strokes: Drawing | SubmitInput["drawing"] | null;
    /** The artist's equipped frame and pen; omitted rows store null (Doodle Box, plain). */
    frame?: string | SQL | null;
    pen?: string | SQL | null;
  },
): Promise<{ id: number } | null> {
  const inserted = await txOrDb
    .insert(dailySubmissions)
    .values({
      playerId: row.playerId,
      date: row.date,
      round: row.round,
      label: row.label,
      confidence: row.confidence,
      valid: row.valid,
      tier: row.tier,
      depth: row.depth,
      strokes: row.strokes,
      frame: row.frame ?? null,
      pen: row.pen ?? null,
    })
    .onConflictDoNothing()
    .returning({ id: dailySubmissions.id });

  const first = inserted[0];
  return first ? { id: first.id } : null;
}

/** The player's rows for one day and their streak as of that day, in one query. */
async function dayAndStreak(
  tx: Tx | Db,
  playerId: string,
  date: string,
): Promise<{ dayRows: { id: number; depth: number }[]; streak: number }> {
  const rows = await tx.execute<{
    kind: "day" | "streak";
    id: number | null;
    depth: number | null;
    date: string | null;
  }>(sql`
    select 'day' as kind, id, depth, null::text as date
    from daily_submissions where player_id = ${playerId} and date = ${date}
    union all
    select 'streak', null, null, date::text
    from (
      select distinct date from daily_submissions
      where player_id = ${playerId} and date <= ${date}
      order by date desc limit 400
    ) played
  `);
  const dayRows = rows
    .filter((row) => row.kind === "day")
    .map((row) => ({ id: Number(row.id), depth: Number(row.depth) }));
  const playedDates = rows
    .filter((row) => row.kind === "streak" && row.date !== null)
    .map((row) => row.date as string)
    .sort()
    .reverse();
  return { dayRows, streak: currentStreak(playedDates, date) };
}

async function streakAsOf(txOrDb: Tx | Db, playerId: string, upToDate: string): Promise<number> {
  const playerDates = await txOrDb
    .selectDistinct({ date: dailySubmissions.date })
    .from(dailySubmissions)
    .where(and(eq(dailySubmissions.playerId, playerId), lte(dailySubmissions.date, upToDate)))
    .orderBy(desc(dailySubmissions.date))
    .limit(400);

  return currentStreak(
    playerDates.map((r) => r.date),
    upToDate,
  );
}

/** The stored row keeps `valid` and `label`; a valid row is confirmed, a null label timed out. */
const storedOutcome = (row: { valid: boolean; label: string | null }): Result["outcome"] =>
  row.valid ? "confirmed" : row.label === null ? "timed_out" : "off_theme";

/**
 * Reconstructs a Result from a stored submission row without recomputing tier or depth.
 */
export async function resultFromRow(
  txOrDb: Tx | Db,
  _now: Date,
  row: SubmissionRow,
): Promise<Result> {
  const dayRows = await txOrDb
    .select({ id: dailySubmissions.id, depth: dailySubmissions.depth })
    .from(dailySubmissions)
    .where(and(eq(dailySubmissions.playerId, row.playerId), eq(dailySubmissions.date, row.date)));

  const totalMetres = totalDepth(dayRows.map((r) => r.depth));
  const layer = layerOf(totalMetres);
  const firstId = dayRows.reduce((min, r) => Math.min(r.id, min), row.id);
  const isFirstRound = row.id === firstId;

  const streak = await streakAsOf(txOrDb, row.playerId, row.date);

  const roundRefKey = `${row.date}#${row.round}`;
  const [depthEntry] = await txOrDb
    .select({ delta: pointsLedger.delta })
    .from(pointsLedger)
    .where(
      and(
        eq(pointsLedger.playerId, row.playerId),
        eq(pointsLedger.reason, "daily"),
        eq(pointsLedger.refKey, roundRefKey),
      ),
    );

  let streakBonusPoints = 0;
  if (isFirstRound) {
    const [streakEntry] = await txOrDb
      .select({ delta: pointsLedger.delta })
      .from(pointsLedger)
      .where(
        and(
          eq(pointsLedger.playerId, row.playerId),
          eq(pointsLedger.reason, "daily_streak"),
          eq(pointsLedger.refKey, row.date),
        ),
      );
    streakBonusPoints = streakEntry?.delta ?? 0;
  }

  return {
    date: row.date,
    dayNumber: Math.max(1, dayNumber(row.date)),
    round: row.round,
    valid: row.valid,
    outcome: storedOutcome(row),
    label: row.label,
    tier: (row.tier as Tier | null) ?? null,
    metres: row.depth,
    totalMetres,
    layer,
    streak,
    points: {
      depth: depthEntry?.delta ?? 0,
      streakBonus: streakBonusPoints,
    },
  };
}

/**
 * Submits one round of a daily run inside a single database transaction.
 * Decides validity solely from label membership in the round's theme (never confidence),
 * looks up fixed tier and depth, credits points through `earnPlayPoints`, and returns the Result.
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
    // Lock the player row before inserting into daily_submissions so concurrent round submits
    // never deadlock upgrading the FK KEY SHARE lock to a later FOR UPDATE lock.
    await tx.execute(sql`
      select pg_advisory_xact_lock_shared(hashtext(${`daily_prompt:${input.date}`}))
      from players where id = ${playerId} for update
    `);
    const prompt = await ensurePrompt(tx, input.date);
    const themeId = prompt.themeIds[input.round - 1];
    const theme = themeId ? themeById(themeId) : undefined;
    const classes = theme ? themeLabels(theme) : [];

    const outcome = outcomeOf(input.label, classes);
    const valid = outcome === "confirmed";
    const tier: Tier | null =
      valid && themeId && input.label !== null ? tierOf(themeId, input.label) : null;
    const depth = roundDepth(tier);

    const equippedAs = (kind: "frame" | "pen") =>
      sql`coalesce((select cosmetic_id from player_equipped where player_id = ${playerId} and kind = ${kind}), ${STARTER_SET[kind]})`;
    const inserted = await insertSubmission(tx, {
      playerId,
      date: input.date,
      round: input.round,
      label: input.label,
      confidence: input.confidence,
      valid,
      tier,
      depth,
      strokes: input.drawing,
      frame: equippedAs("frame"),
      pen: equippedAs("pen"),
    });

    if (!inserted) {
      const [existing] = await tx
        .select()
        .from(dailySubmissions)
        .where(
          and(
            eq(dailySubmissions.playerId, playerId),
            eq(dailySubmissions.date, input.date),
            eq(dailySubmissions.round, input.round),
          ),
        );
      if (!existing) {
        throw new Error("Submission not found after conflict");
      }
      return await resultFromRow(tx, now, existing);
    }

    const { dayRows, streak } = await dayAndStreak(tx, playerId, input.date);
    const isFirstRound = dayRows.every((r) => r.id >= inserted.id);
    const totalMetres = totalDepth(dayRows.map((r) => r.depth));

    // Points shown are the amounts credited (the daily cap may cut them), as resultFromRow reads them back.
    const depthPoints =
      depth > 0
        ? (
            await earnPlayPoints(tx, {
              playerId,
              amount: depth,
              source: "daily",
              refKey: `${input.date}#${input.round}`,
              playerLocked: true,
            })
          ).credited
        : 0;

    const streakBonus =
      isFirstRound && streakBonusFor(streak) > 0
        ? (
            await earnPlayPoints(tx, {
              playerId,
              amount: STREAK_BONUS,
              source: "daily_streak",
              refKey: input.date,
              playerLocked: true,
            })
          ).credited
        : 0;

    return {
      date: input.date,
      dayNumber: Math.max(1, dayNumber(input.date)),
      round: input.round,
      valid,
      outcome: storedOutcome({ valid, label: input.label }),
      label: input.label,
      tier,
      metres: depth,
      totalMetres,
      layer: layerOf(totalMetres),
      streak,
      points: { depth: depthPoints, streakBonus },
    };
  });
}

/**
 * Returns today's 7 themes (without tiers), challenge flag, next UTC midnight, and the caller's
 * stored round results in round order.
 */
export async function getToday(db: Db, now: Date, playerId: string): Promise<Today> {
  const date = utcDate(now);
  const prompt = await readPrompt(db, date);

  const themes = prompt.themeIds.map((themeId, i) => {
    const theme = themeById(themeId);
    if (!theme) throw new Error(`Unknown theme id in daily_prompts: ${themeId}`);
    return {
      round: i + 1,
      themeId: theme.id,
      prompt: theme.prompt,
      classes: themeLabels(theme),
    };
  });

  const rows = await db
    .select()
    .from(dailySubmissions)
    .where(and(eq(dailySubmissions.playerId, playerId), eq(dailySubmissions.date, date)))
    .orderBy(asc(dailySubmissions.round));

  let rounds: Result[] = [];
  const firstRow = rows[0];
  if (firstRow) {
    const totalMetres = totalDepth(rows.map((r) => r.depth));
    const layer = layerOf(totalMetres);
    const firstId = rows.reduce((min, r) => Math.min(r.id, min), firstRow.id);
    const dayNum = Math.max(1, dayNumber(date));
    const roundRefKeys = rows.map((r) => `${date}#${r.round}`);

    const [streak, ledgerRows] = await Promise.all([
      streakAsOf(db, playerId, date),
      db
        .select({
          reason: pointsLedger.reason,
          refKey: pointsLedger.refKey,
          delta: pointsLedger.delta,
        })
        .from(pointsLedger)
        .where(
          and(
            eq(pointsLedger.playerId, playerId),
            or(
              and(eq(pointsLedger.reason, "daily"), inArray(pointsLedger.refKey, roundRefKeys)),
              and(eq(pointsLedger.reason, "daily_streak"), eq(pointsLedger.refKey, date)),
            ),
          ),
        ),
    ]);

    const depthByRefKey = new Map<string, number>();
    let streakBonusPoints = 0;
    for (const entry of ledgerRows) {
      if (entry.reason === "daily" && entry.refKey !== null) {
        depthByRefKey.set(entry.refKey, entry.delta);
      } else if (entry.reason === "daily_streak" && entry.refKey === date) {
        streakBonusPoints = entry.delta;
      }
    }

    rounds = rows.map((row) => ({
      date: row.date,
      dayNumber: dayNum,
      round: row.round,
      valid: row.valid,
      outcome: storedOutcome(row),
      label: row.label,
      tier: (row.tier as Tier | null) ?? null,
      metres: row.depth,
      totalMetres,
      layer,
      streak,
      points: {
        depth: depthByRefKey.get(`${row.date}#${row.round}`) ?? 0,
        streakBonus: row.id === firstId ? streakBonusPoints : 0,
      },
    }));
  }

  return {
    date: prompt.date,
    dayNumber: Math.max(1, dayNumber(prompt.date)),
    themes,
    challenge: prompt.challenge,
    nextPromptAt: nextPromptAt(now).toISOString(),
    rounds,
  };
}

/**
 * Returns the "what others drew" distribution for a date and round.
 * BAD_REQUEST for a date after today; FORBIDDEN if the caller has not submitted that round.
 */
export async function getDistribution(
  db: Db,
  now: Date,
  playerId: string,
  date: string,
  round: number,
): Promise<Distribution> {
  const today = utcDate(now);
  if (date > today) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `Date ${date} is after today (${today})`,
    });
  }

  const [playedRow] = await db
    .select({ id: dailySubmissions.id })
    .from(dailySubmissions)
    .where(
      and(
        eq(dailySubmissions.playerId, playerId),
        eq(dailySubmissions.date, date),
        eq(dailySubmissions.round, round),
      ),
    );

  if (!playedRow) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: `You must submit round ${round} for ${date} before viewing its distribution`,
    });
  }

  const prompt = await readPrompt(db, date);
  const themeId = prompt.themeIds[round - 1] ?? "";

  const rows = await db
    .select({
      label: dailySubmissions.label,
      count: sql<number>`count(*)::int`,
    })
    .from(dailySubmissions)
    .where(
      and(
        eq(dailySubmissions.date, date),
        eq(dailySubmissions.round, round),
        eq(dailySubmissions.valid, true),
        isNotNull(dailySubmissions.label),
      ),
    )
    .groupBy(dailySubmissions.label)
    .orderBy(desc(sql`count(*)`), asc(dailySubmissions.label));

  const total = rows.reduce((sum, r) => sum + r.count, 0);
  const pct = (count: number) => (total === 0 ? 0 : Math.round((count * 1000) / total) / 10);

  const top = rows.slice(0, 8).map((r) => ({
    label: r.label ?? "",
    count: r.count,
    percent: pct(r.count),
  }));
  const topCount = top.reduce((sum, r) => sum + r.count, 0);
  const otherCount = total - topCount;

  return {
    date,
    round,
    themeId,
    total,
    top,
    other: { count: otherCount, percent: pct(otherCount) },
  };
}

/**
 * Returns the end-of-day summary once the player has stored all 7 rounds for the date.
 * BAD_REQUEST for a date after today; FORBIDDEN when fewer than 7 rounds are stored.
 */
export async function getSummary(
  db: Db,
  now: Date,
  playerId: string,
  date: string,
): Promise<Summary> {
  const today = utcDate(now);
  if (date > today) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `Date ${date} is after today (${today})`,
    });
  }

  const rows = await db
    .select()
    .from(dailySubmissions)
    .where(and(eq(dailySubmissions.playerId, playerId), eq(dailySubmissions.date, date)))
    .orderBy(asc(dailySubmissions.round));

  if (rows.length < ROUNDS_PER_RUN) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: `Complete all ${ROUNDS_PER_RUN} rounds for ${date} before viewing the summary`,
    });
  }

  const totalMetres = totalDepth(rows.map((r) => r.depth));
  const layer = layerOf(totalMetres);
  const [powerUps, streak, [peerStats]] = await Promise.all([
    powerUpsByRound(db, playerId, date),
    streakAsOf(db, playerId, date),
    db.execute<{ others: number; lower: number }>(sql`
      select
        count(*)::int as others,
        count(*) filter (where total < ${totalMetres})::int as lower
      from (
        select player_id, sum(depth)::int as total
        from daily_submissions
        where date = ${date} and player_id <> ${playerId}
        group by player_id
        having count(*) = ${ROUNDS_PER_RUN}
      ) peers
    `),
  ]);
  const assisted = powerUps.size > 0;
  const others = peerStats?.others ?? 0;
  const lower = peerStats?.lower ?? 0;
  const beatPercent = others === 0 ? null : Math.floor((100 * lower) / others);

  return {
    date,
    dayNumber: Math.max(1, dayNumber(date)),
    rounds: rows.map((r) => ({
      round: r.round,
      drawing: (r.strokes as Summary["rounds"][number]["drawing"]) ?? null,
      label: r.label,
      tier: (r.tier as Tier | null) ?? null,
      metres: r.depth,
      powerUp: powerUps.get(r.round) ?? null,
      frame: r.frame ?? null,
      pen: r.pen ?? null,
    })),
    totalMetres,
    layer,
    streak,
    assisted,
    beatPercent,
  };
}

/**
 * Returns the player's daily history, newest first, with summed depth, derived layer,
 * rounds played, and whether a ranked power-up was used. Never exposes drawings or other players.
 */
export async function getHistory(db: Db, playerId: string, limit = 30): Promise<HistoryItem[]> {
  const safeLimit = Math.min(Math.max(limit, 1), 100);

  const rows = await db
    .select({
      date: dailySubmissions.date,
      totalMetres: sql<number>`sum(${dailySubmissions.depth})::int`,
      roundsPlayed: sql<number>`count(*)::int`,
    })
    .from(dailySubmissions)
    .where(eq(dailySubmissions.playerId, playerId))
    .groupBy(dailySubmissions.date)
    .orderBy(desc(dailySubmissions.date))
    .limit(safeLimit);

  const assisted = await assistedDates(
    db,
    playerId,
    rows.map((r) => r.date),
  );

  return rows.map((r) => ({
    date: r.date,
    totalMetres: r.totalMetres,
    layer: layerOf(r.totalMetres),
    roundsPlayed: r.roundsPlayed,
    assisted: assisted.has(r.date),
  }));
}

/**
 * Read-only per-theme and per-class fail-rate aggregation over an inclusive date range.
 * Joins `daily_submissions` to `daily_prompts` using 1-based `theme_ids[round]`.
 */
export async function themeFailRates(
  db: Db,
  range: { from: string; to: string },
): Promise<ThemeFailRate[]> {
  const parsed = failRatesInputSchema.safeParse(range);
  if (!parsed.success) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: parsed.error.issues[0]?.message ?? "Invalid date range",
    });
  }
  const { from, to } = parsed.data;

  const [themeRows, classRows] = await Promise.all([
    db.execute<{
      theme_id: string;
      rounds: number;
      fail_rounds: number;
      null_label_rounds: number;
    }>(sql`
      select
        p.theme_ids[s.round] as theme_id,
        count(*)::int as rounds,
        count(*) filter (where s.depth = 0)::int as fail_rounds,
        count(*) filter (where s.label is null)::int as null_label_rounds
      from daily_submissions s
      inner join daily_prompts p on p.date = s.date
      where s.date >= ${from} and s.date <= ${to}
      group by p.theme_ids[s.round]
      order by p.theme_ids[s.round] asc
    `),
    db.execute<{
      theme_id: string;
      label: string;
      rounds: number;
      confirmed_rounds: number;
    }>(sql`
      select
        p.theme_ids[s.round] as theme_id,
        s.label as label,
        count(*)::int as rounds,
        count(*) filter (where s.valid)::int as confirmed_rounds
      from daily_submissions s
      inner join daily_prompts p on p.date = s.date
      where s.date >= ${from} and s.date <= ${to} and s.label is not null
      group by p.theme_ids[s.round], s.label
      order by p.theme_ids[s.round] asc, s.label collate "C" asc
    `),
  ]);

  const classesByTheme = new Map<string, ThemeFailRate["classes"]>();
  for (const row of classRows) {
    const list = classesByTheme.get(row.theme_id) ?? [];
    list.push({
      label: row.label,
      rounds: row.rounds,
      confirmedRounds: row.confirmed_rounds,
    });
    classesByTheme.set(row.theme_id, list);
  }

  return themeRows.map((row) => ({
    themeId: row.theme_id,
    rounds: row.rounds,
    failRounds: row.fail_rounds,
    nullLabelRounds: row.null_label_rounds,
    classes: classesByTheme.get(row.theme_id) ?? [],
  }));
}
