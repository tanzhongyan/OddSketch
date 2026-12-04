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

/** True when `handle` matches one of `taken`, ignoring case. */
export function handleTaken(handle: string, taken: readonly string[]): boolean {
  const key = handle.toLocaleLowerCase();
  return taken.some((other) => other.toLocaleLowerCase() === key);
}

/**
 * `handle`, or `handle 2`, `handle 3` and so on: the first that no name in `taken` matches,
 * ignoring case. The base is cut so the result stays within `HANDLE_MAX_CHARS`.
 */
export function uniqueRoomHandle(handle: string, taken: readonly string[]): string {
  if (!handleTaken(handle, taken)) return handle;
  for (let n = 2; ; n++) {
    const suffix = ` ${n}`;
    // Cut whole characters, so an emoji is never split in half.
    let base = Array.from(handle);
    while (base.join("").length + suffix.length > HANDLE_MAX_CHARS) base = base.slice(0, -1);
    const candidate = `${base.join("").trimEnd()}${suffix}`;
    if (!handleTaken(candidate, taken)) return candidate;
  }
}
