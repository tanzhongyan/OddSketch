import type { UserId } from "@repo/shared/contract";
import type { RoomPresence } from "../schemas/messages";

export function electHost(
  presence: Readonly<Record<UserId, Pick<RoomPresence, "joinedAt">>>,
): UserId | null {
  const ids = Object.keys(presence);
  if (ids.length === 0) {
    return null;
  }

  let candidate: { id: UserId; joinedAt: number } | null = null;

  for (const id of ids) {
    const entry = presence[id];
    if (!entry) {
      continue;
    }
    if (
      !candidate ||
      entry.joinedAt < candidate.joinedAt ||
      (entry.joinedAt === candidate.joinedAt && id < candidate.id)
    ) {
      candidate = { id, joinedAt: entry.joinedAt };
    }
  }

  return candidate ? candidate.id : null;
}
