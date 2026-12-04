import {
  DAILY_POINTS_CAP,
  ROOM_POINTS_DAILY_MAX,
  VOTE_POINTS_DAILY_MAX,
} from "@repo/shared/contract";
import { eq, sql } from "drizzle-orm";
import { players } from "~/server/db/schema";
import { earnPoints, type LedgerReason, type Tx } from "./ledger";

/** Cap groups and their daily caps; null has no cap of its own. */
const CAP_GROUPS = {
  daily: null,
  room: ROOM_POINTS_DAILY_MAX,
  request: null,
  vote: VOTE_POINTS_DAILY_MAX,
} as const satisfies Record<string, number | null>;
export type CapGroup = keyof typeof CAP_GROUPS;

/** Every first-party play source of points, by ledger reason, with its cap group. */
export const POINT_SOURCES = {
  daily: "daily",
  daily_streak: "daily",
  room_answer: "room",
  room_win: "room",
  ad_approved: "request",
  ad_place: "request",
  ad_vote: "vote",
} as const satisfies Partial<Record<LedgerReason, CapGroup>>;
export type PointSource = keyof typeof POINT_SOURCES;

const PLAY_REASONS = Object.keys(POINT_SOURCES) as PointSource[];
const reasonsOf = (group: CapGroup) =>
  PLAY_REASONS.filter((source) => POINT_SOURCES[source] === group);

/**
 * Credit play points under the cap of the source's group and the daily cap. A retry with the
 * same `refKey` credits nothing new and returns the first credit. Run inside a transaction.
 * Pass `playerLocked` when the transaction already holds the player's row lock.
 */
export async function earnPlayPoints(
  tx: Tx,
  input: {
    playerId: string;
    source: PointSource;
    amount: number;
    refKey?: string;
    playerLocked?: boolean;
  },
): Promise<{ credited: number }> {
  const group = POINT_SOURCES[input.source];
  if (group === undefined) throw new Error(`Unknown point source: ${String(input.source)}`);
  if (!Number.isInteger(input.amount) || input.amount <= 0) {
    throw new Error("amount must be a positive integer");
  }
  if (!input.playerLocked) {
    await tx
      .select({ id: players.id })
      .from(players)
      .where(eq(players.id, input.playerId))
      .for("update");
  }

  const today = new Date().toISOString().slice(0, 10);
  const groupCap: number | null = CAP_GROUPS[group];
  const earnedOn = (reasons: readonly LedgerReason[]) => sql<number>`(
    select coalesce(sum(delta), 0)::int from points_ledger
    where player_id = ${input.playerId}
      and reason in (${sql.join(
        reasons.map((reason) => sql`${reason}`),
        sql`, `,
      )})
      and created_at >= ((${today})::date)::timestamp at time zone 'UTC'
      and created_at < (((${today})::date + 1))::timestamp at time zone 'UTC'
  )`;
  const existing =
    input.refKey === undefined
      ? sql<number | null>`null::int`
      : sql<number | null>`(
          select delta from points_ledger
          where player_id = ${input.playerId} and reason = ${input.source}
            and ref_key = ${input.refKey}
        )`;
  const [context] = await tx.execute<{
    existing: number | null;
    all: number;
    inGroup: number;
  }>(sql`select
    ${existing} as existing,
    ${earnedOn(PLAY_REASONS)} as "all",
    ${groupCap === null ? sql`0` : earnedOn(reasonsOf(group))} as "inGroup"`);
  if (context?.existing !== null && context?.existing !== undefined) {
    return { credited: Number(context.existing) };
  }

  const credited = Math.max(
    0,
    Math.min(
      input.amount,
      DAILY_POINTS_CAP - Number(context?.all ?? 0),
      groupCap === null ? Number.POSITIVE_INFINITY : groupCap - Number(context?.inGroup ?? 0),
    ),
  );
  if (credited > 0) {
    await earnPoints(tx, {
      playerId: input.playerId,
      amount: credited,
      reason: input.source,
      refKey: input.refKey,
    });
  }
  return { credited };
}
