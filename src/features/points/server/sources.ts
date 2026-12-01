import {
  DAILY_POINTS_CAP,
  ROOM_POINTS_DAILY_MAX,
  VOTE_POINTS_DAILY_MAX,
} from "@repo/shared/contract";
import { and, eq } from "drizzle-orm";
import { players, pointsLedger } from "~/server/db/schema";
import { earnPoints, type LedgerReason, pointsEarnedOn, type Tx } from "./ledger";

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
 */
export async function earnPlayPoints(
  tx: Tx,
  input: { playerId: string; source: PointSource; amount: number; refKey?: string },
): Promise<{ credited: number }> {
  const group = POINT_SOURCES[input.source];
  if (group === undefined) throw new Error(`Unknown point source: ${String(input.source)}`);
  if (!Number.isInteger(input.amount) || input.amount <= 0) {
    throw new Error("amount must be a positive integer");
  }
  await tx
    .select({ id: players.id })
    .from(players)
    .where(eq(players.id, input.playerId))
    .for("update");

  if (input.refKey !== undefined) {
    const [existing] = await tx
      .select({ delta: pointsLedger.delta })
      .from(pointsLedger)
      .where(
        and(
          eq(pointsLedger.playerId, input.playerId),
          eq(pointsLedger.reason, input.source),
          eq(pointsLedger.refKey, input.refKey),
        ),
      );
    if (existing) return { credited: existing.delta };
  }

  const today = new Date().toISOString().slice(0, 10);
  const all = await pointsEarnedOn(tx, input.playerId, PLAY_REASONS, today);
  const groupCap: number | null = CAP_GROUPS[group];
  const inGroup =
    groupCap === null ? 0 : await pointsEarnedOn(tx, input.playerId, reasonsOf(group), today);
  const credited = Math.max(
    0,
    Math.min(
      input.amount,
      DAILY_POINTS_CAP - all,
      groupCap === null ? Number.POSITIVE_INFINITY : groupCap - inGroup,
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
