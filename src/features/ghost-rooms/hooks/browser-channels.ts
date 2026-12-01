import {
  type LobbyChannel,
  lobbyMessageSchema,
  type RoomChannel,
  serverMessageSchema,
} from "@repo/shared/contract";
import type { ZodType } from "zod";
import { ensureGuestSession, getAccessToken, getSupabaseBrowserClient } from "~/features/auth";
import { realClock } from "../realtime/clock";
import { roomsBaseUrl } from "../realtime/endpoint";
import { createHttpRoomDirectory, type RoomDirectory } from "../realtime/room-directory";
import { createSocketChannel, type SocketLike } from "../realtime/socket-channel";

async function token(): Promise<string | null> {
  await ensureGuestSession();
  return getAccessToken();
}

async function refresh(): Promise<boolean> {
  try {
    const { data, error } = await getSupabaseBrowserClient().auth.refreshSession();
    return !error && data.session !== null;
  } catch {
    return false;
  }
}

function open<S, R extends { type: string }>(path: string, schema: ZodType<R>) {
  const base = roomsBaseUrl();
  if (!base) return null;
  return createSocketChannel<S, R>({
    url: `${base}${path}`,
    schema,
    clock: realClock,
    // The browser WebSocket satisfies SocketLike; its event handler types are stricter than needed.
    createSocket: (url) => new WebSocket(url) as unknown as SocketLike,
    getToken: token,
    refreshToken: refresh,
  });
}

/** The room socket for a code, or null when no Worker address is configured. */
export const openRoomChannel = (code: string): RoomChannel | null =>
  open(`/rooms/${code}`, serverMessageSchema);

export const openLobbyChannel = (): LobbyChannel | null => open("/lobby", lobbyMessageSchema);

/** False when the realtime server says no room has this code; true when it has one or cannot say. */
export async function roomExists(code: string): Promise<boolean> {
  const base = roomsBaseUrl();
  if (!base) return true;
  try {
    const query = await token().then((t) => (t ? `?token=${encodeURIComponent(t)}` : ""));
    const response = await fetch(`${base.replace(/^ws/, "http")}/rooms/${code}${query}`);
    return response.status !== 404;
  } catch {
    return true;
  }
}

export function browserRoomDirectory(): RoomDirectory | null {
  const base = roomsBaseUrl();
  return base ? createHttpRoomDirectory(base, fetch.bind(globalThis), token) : null;
}
