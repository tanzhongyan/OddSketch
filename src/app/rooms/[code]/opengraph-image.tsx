import { parseRoomCode } from "~/features/ghost-rooms";
import { ogImageFor, ROOM_INVITE_ALT, roomInviteImage } from "~/shared/seo/og-template";

export { contentType, size } from "~/shared/seo/og-template";
export const alt = ROOM_INVITE_ALT;

/** The invite card for a room link. It reads only the code in the URL, never the room itself. */
export default async function Image({ params }: { params: Promise<{ code: string }> }) {
  const code = parseRoomCode((await params).code);
  return code ? roomInviteImage(code) : ogImageFor("/rooms");
}
