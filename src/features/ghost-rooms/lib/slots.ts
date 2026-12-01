import type { UserId } from "@repo/shared/contract";
import type { RoomPresence } from "../schemas/messages";

function comparePresence(
  a: { id: UserId; joinedAt: number },
  b: { id: UserId; joinedAt: number },
): number {
  if (a.joinedAt !== b.joinedAt) {
    return a.joinedAt - b.joinedAt;
  }
  if (a.id < b.id) {
    return -1;
  }
  if (a.id > b.id) {
    return 1;
  }
  return 0;
}

export function rankInRoom(
  presence: Readonly<Record<UserId, Pick<RoomPresence, "joinedAt">>>,
  selfId: UserId,
): number {
  const list: { id: UserId; joinedAt: number }[] = [];
  for (const [id, p] of Object.entries(presence)) {
    if (p) {
      list.push({ id, joinedAt: p.joinedAt });
    }
  }
  list.sort(comparePresence);
  return list.findIndex((item) => item.id === selfId);
}

export function shouldLeaveFullRoom(
  presence: Readonly<Record<UserId, Pick<RoomPresence, "joinedAt">>>,
  selfId: UserId,
  maxPlayers: number,
): boolean {
  const rank = rankInRoom(presence, selfId);
  return rank >= maxPlayers;
}
