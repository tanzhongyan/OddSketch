import type { Tier } from "../prompt-tiers";
import type { RoomSettings } from "../room-settings";
import { ANSWER_POINTS, roomBonus } from "./room-bonus";

/** Points each living player gets for surviving a full lap. */
export const SURVIVAL_POINTS_PER_LAP = 50;

/** The part of a player the heart rules change. */
export interface HeartsState {
  hearts: number;
  points: number;
  answers: number;
  out: boolean;
}

type HeartSettings = Pick<RoomSettings, "healPoints" | "maxLives">;

/**
 * Adds points and one heart for each multiple of `healPoints` the total crosses, never past
 * `maxLives`. Progress past a full set of hearts is kept in the points, not banked as hearts.
 */
export function addPoints<P extends HeartsState>(
  player: P,
  amount: number,
  settings: HeartSettings,
): P {
  const points = player.points + amount;
  const heals =
    settings.healPoints === null
      ? 0
      : Math.floor(points / settings.healPoints) - Math.floor(player.points / settings.healPoints);
  const hearts = player.out ? player.hearts : Math.min(settings.maxLives, player.hearts + heals);
  return { ...player, points, hearts };
}

export type TurnOutcome = { outcome: "confirmed"; tier: Tier } | { outcome: "timed_out" };

/**
 * The Holder after a decided turn: an accepted answer scores 100 plus the tier bonus and may heal;
 * a burnt fuse costs one heart, and the last heart puts the player out.
 */
export function applyTurnResult<P extends HeartsState>(
  holder: P,
  result: TurnOutcome,
  settings: HeartSettings,
): P {
  if (result.outcome === "confirmed") {
    const scored = addPoints(holder, ANSWER_POINTS + roomBonus(result.tier), settings);
    return { ...scored, answers: holder.answers + 1 };
  }
  const hearts = Math.max(0, holder.hearts - 1);
  return { ...holder, hearts, out: holder.out || hearts === 0 };
}
