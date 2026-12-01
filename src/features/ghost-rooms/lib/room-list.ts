import type { LobbyCard } from "@repo/shared/contract";

export type RoomState = "open" | "mid_match" | "full";

const STATE_ORDER: Record<RoomState, number> = {
  open: 0,
  mid_match: 1,
  full: 2,
};

function compareText(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * Derive a room card's join state: `full` when at or above `maxPlayers`,
 * `mid_match` when playing with open seats, otherwise `open`.
 * @public
 */
export function roomCardState(
  card: Pick<LobbyCard, "playerCount" | "maxPlayers" | "phase">,
): RoomState {
  if (card.playerCount >= card.maxPlayers) return "full";
  if (card.phase === "playing") return "mid_match";
  return "open";
}

/**
 * Order room cards `open`, then `mid_match`, then `full`, and within one state by
 * most players, then Room_Name, then room code. Returns a new array.
 * @public
 */
export function sortRoomCards(cards: readonly LobbyCard[]): LobbyCard[] {
  return [...cards].sort((a, b) => {
    const stateDiff = STATE_ORDER[roomCardState(a)] - STATE_ORDER[roomCardState(b)];
    if (stateDiff !== 0) return stateDiff;
    const countDiff = b.playerCount - a.playerCount;
    if (countDiff !== 0) return countDiff;
    const nameDiff = compareText(a.name, b.name);
    if (nameDiff !== 0) return nameDiff;
    return compareText(a.code, b.code);
  });
}
