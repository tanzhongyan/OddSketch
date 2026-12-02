import { type RoomSettings, roomCodeSchema } from "@repo/shared/contract";
import { PUBLIC_CAP_MESSAGE } from "../lib/lobby-rules";

export class RoomRateLimitedError extends Error {
  constructor(readonly retryAfterSeconds: number) {
    super(`Too many rooms created. Try again in ${retryAfterSeconds} seconds.`);
    this.name = "RoomRateLimitedError";
  }
}

export class PublicRoomsFullError extends Error {
  constructor() {
    super(PUBLIC_CAP_MESSAGE);
    this.name = "PublicRoomsFullError";
  }
}

/**
 * Creating a room is request/response, not realtime. Today an HTTP adapter talks to the mock
 * server; the tRPC `rooms.create` adapter replaces it with no caller change once contract
 * tasks 3 to 8 land.
 */
export interface RoomDirectory {
  create(settings: RoomSettings): Promise<{ code: string }>;
}

/** `ws://host` and `wss://host` become the matching http origin. */
function httpOrigin(wsBase: string): string {
  return wsBase.replace(/^ws/, "http").replace(/\/$/, "");
}

export function createHttpRoomDirectory(
  wsBase: string,
  fetchFn: typeof fetch = fetch,
  getToken?: () => Promise<string | null>,
): RoomDirectory {
  return {
    async create(settings) {
      const token = (await getToken?.()) ?? null;
      const response = await fetchFn(`${httpOrigin(wsBase)}/rooms`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...(token ? { authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(settings),
      });
      if (response.status === 429) {
        const retry = Number(response.headers.get("retry-after"));
        throw new RoomRateLimitedError(Number.isFinite(retry) && retry > 0 ? retry : 60);
      }
      if (response.status === 409) {
        const conflict = (await response.json().catch(() => null)) as { code?: unknown } | null;
        if (conflict?.code === "public_rooms_full") throw new PublicRoomsFullError();
      }
      if (!response.ok) throw new Error("The room could not be created.");
      const body = (await response.json()) as { code?: unknown };
      const code = roomCodeSchema.safeParse(body.code);
      if (!code.success) throw new Error("The room could not be created.");
      return { code: code.data };
    },
  };
}
