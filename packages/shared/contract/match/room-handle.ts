import { HANDLE_MAX_CHARS } from "../room-state";
import { filterText } from "./profanity";

/**
 * A player's room handle from untrusted text: control characters stripped, then trimmed. Null when
 * nothing is left, it is over `HANDLE_MAX_CHARS`, or the chat filter would mask any of it.
 */
export function cleanRoomHandle(raw: string): string | null {
  const handle = raw.replace(/\p{Cc}/gu, "").trim();
  if (!handle || handle.length > HANDLE_MAX_CHARS || filterText(handle) !== handle) return null;
  return handle;
}
