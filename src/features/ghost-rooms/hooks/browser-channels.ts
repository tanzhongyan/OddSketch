import {
  type LobbyChannel,
  lobbyMessageSchema,
  type RoomChannel,
  type RouteInput,
  serverMessageSchema,
} from "@repo/shared/contract";
import type { ZodType } from "zod";
import { ensureGuestSession, getAccessToken, getSupabaseBrowserClient } from "~/features/auth";
import { realClock } from "../realtime/clock";
import { roomsBaseUrl } from "../realtime/endpoint";
import { createHttpRoomDirectory, type RoomDirectory } from "../realtime/room-directory";
import { createSocketChannel, type SocketLike } from "../realtime/socket-channel";
import { createTrpcRoomDirectory, type RoomsClient } from "../realtime/trpc-room-directory";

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

function open<S, R extends { type: string }>(
  path: string,
  schema: ZodType<R>,
  getHandle?: () => string | null,
) {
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
    getHandle,
  });
}

/**
 * The room socket for a code, or null when no Worker address is configured. `getHandle` gives the
 * player's profile name at each connect. The room uses it only to seat a new player; a player it
 * still holds, such as one in reconnect grace mid-match, keeps the name the room already shows.
 */
export const openRoomChannel = (
  code: string,
  getHandle?: () => string | null,
): RoomChannel | null => open(`/rooms/${code}`, serverMessageSchema, getHandle);

export const openLobbyChannel = (): LobbyChannel | null => open("/lobby", lobbyMessageSchema);

/** The mock room server's port (`make mock-rooms`); it has no tRPC route behind it. */
const MOCK_ROOMS_PORT = "8788";

const isMockRooms = (base: string) => new URL(base.replace(/^ws/, "http")).port === MOCK_ROOMS_PORT;

/** The slice of the tRPC client the room check calls; the client from `useTRPCClient` fits it. */
export interface RoomLookupClient {
  rooms: { lookup: { query(input: RouteInput<"rooms.lookup">): Promise<unknown> } };
}

/**
 * False when no live room has this code; true when one has or nobody can say. The app asks
 * `rooms.lookup` on its own origin; only the mock room server is asked directly.
 */
export async function roomExists(code: string, client: RoomLookupClient): Promise<boolean> {
  const base = roomsBaseUrl();
  if (!base) return true;
  if (isMockRooms(base)) {
    try {
      const query = await token().then((t) => (t ? `?token=${encodeURIComponent(t)}` : ""));
      const response = await fetch(`${base.replace(/^ws/, "http")}/rooms/${code}${query}`);
      return response.status !== 404;
    } catch {
      return true;
    }
  }
  try {
    await ensureGuestSession();
    await client.rooms.lookup.query({ code });
    return true;
  } catch (error) {
    const data = (error as { data?: { code?: unknown; appCode?: unknown } }).data;
    return data?.appCode !== "room_not_found" && data?.code !== "BAD_REQUEST";
  }
}

/**
 * Rooms are created through `rooms.create`. The HTTP adapter stays only for e2e runs against the
 * mock room server, which is told apart by its port.
 */
export function browserRoomDirectory(client: RoomsClient): RoomDirectory | null {
  const base = roomsBaseUrl();
  if (!base) return null;
  if (isMockRooms(base)) {
    return createHttpRoomDirectory(base, fetch.bind(globalThis), token);
  }
  return createTrpcRoomDirectory(client);
}
