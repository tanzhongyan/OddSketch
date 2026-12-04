import type { Standing } from "@repo/shared/contract";
import type { SharePayload } from "~/shared/components/share";

/** The lobby invite: the room code and its link. */
export function invitePayload(code: string): SharePayload {
  return {
    title: "Invite friends",
    text: `Join my OddSketch room ${code}`,
    url: `/rooms/${encodeURIComponent(code)}`,
    utm: { campaign: "room_invite" },
  };
}

/** The match result for the viewer; null when the viewer has no place in the standings. */
export function resultPayload(
  end: { standings: readonly Standing[] },
  selfId: string | null,
  image: () => Promise<File | null>,
): SharePayload | null {
  const mine = end.standings.find((s) => s.playerId === selfId);
  if (!mine) return null;
  return {
    title: "Share your result",
    text: `I ${mine.place === 1 ? "won" : `came #${mine.place}`} in OddSketch Ghost Rooms`,
    url: "/rooms",
    image,
    utm: { campaign: "room_result" },
  };
}
