import type { LobbyCard } from "@repo/shared/contract";
import { roomCardState, sortRoomCards } from "~/features/ghost-rooms";

/**
 * Where Quick join goes: the open room with the most players (`sortRoomCards` order), else
 * `fallback`. Rooms that are full or mid-match are skipped.
 */
export function quickJoinHref(rooms: readonly LobbyCard[], fallback: string): string {
  const open = sortRoomCards(rooms).find((room) => roomCardState(room) === "open");
  return open ? `/rooms/${open.code}` : fallback;
}
