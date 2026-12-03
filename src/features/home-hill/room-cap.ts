import type { LobbyCard } from "@repo/shared/contract";
import { sortRoomCards } from "~/features/ghost-rooms";

/** Houses the home page shows in the Ghost Rooms zone. The full list stays on /rooms. */
export const HOME_ROOMS_SHOWN = 3;

/**
 * The first `HOME_ROOMS_SHOWN` live rooms in `sortRoomCards` order, and how many more are live
 * behind the "+N more rooms" link.
 */
export function homeRoomCap(rooms: readonly LobbyCard[]): { shown: LobbyCard[]; more: number } {
  const sorted = sortRoomCards(rooms);
  return {
    shown: sorted.slice(0, HOME_ROOMS_SHOWN),
    more: Math.max(0, sorted.length - HOME_ROOMS_SHOWN),
  };
}
