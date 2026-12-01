import type { RoomCode, UserId } from "@repo/shared/contract";

export const LOBBY_TOPIC = "lobby";

export function roomTopic(code: RoomCode): string {
  return `room:${code}`;
}

/** Private channel (R2.5). Presence is keyed by user id; the sender does not get its own broadcasts. */
export function roomChannelOptions(selfId: UserId) {
  return {
    config: {
      private: true as const,
      presence: { key: selfId },
      broadcast: { self: false as const },
    },
  };
}
