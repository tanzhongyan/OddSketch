import {
  type AdminRoomView,
  adminRoomViewSchema,
  type LobbyCard,
  lobbyCardsResponseSchema,
  type RoomInitBody,
  roomInitConflictSchema,
  roomInitResponseSchema,
  WORKER_SECRET_HEADER,
} from "@repo/shared/contract";
import { env } from "~/shared/config/env";

/** A Worker call that has not answered in this long fails as unavailable. */
const WORKER_CALL_TIMEOUT_MS = 5000;

export type InitRoomResult =
  | { ok: true; code: string }
  | { ok: false; reason: "room_exists" | "public_rooms_full" };

export type WorkerActionResult = {
  ok: boolean;
  status: number;
  body: unknown;
};

export class WorkerUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "WorkerUnavailableError";
  }
}

export interface WorkerClient {
  /** `POST /rooms/<CODE>/init`: a taken code or a full Lobby comes back as a typed result. */
  initRoom(code: string, body: RoomInitBody): Promise<InitRoomResult>;
  /** `GET /lobby/cards`: the public room cards. */
  lobbyCards(): Promise<LobbyCard[]>;
  /** `GET /rooms/<CODE>/view`: admin room inspection view, or null on 404. */
  roomView(code: string): Promise<AdminRoomView | null>;
  /** `POST /rooms/<CODE>/close`: ends the room with no results recorded. */
  closeRoom(code: string): Promise<WorkerActionResult>;
  /** `POST /rooms/<CODE>/kick`: removes the player and bars them for the room's life. */
  kickPlayer(code: string, userId: string): Promise<WorkerActionResult>;
}

/** The app's one client for the realtime Worker. Every call carries `WORKER_SECRET`. */
export function createWorkerClient(options: {
  baseUrl: string | undefined;
  secret: string | undefined;
  fetch?: typeof fetch;
  timeoutMs?: number;
}): WorkerClient {
  const doFetch = options.fetch ?? fetch;
  const timeoutMs = options.timeoutMs ?? WORKER_CALL_TIMEOUT_MS;

  async function call(path: string, init: RequestInit = {}): Promise<Response> {
    if (!options.baseUrl || !options.secret) {
      throw new WorkerUnavailableError("WORKER_URL or WORKER_SECRET is not set");
    }
    const headers = new Headers(init.headers);
    headers.set(WORKER_SECRET_HEADER, options.secret);
    if (init.body !== undefined) headers.set("content-type", "application/json");
    try {
      return await doFetch(`${options.baseUrl.replace(/\/$/, "")}${path}`, {
        ...init,
        headers,
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch {
      throw new WorkerUnavailableError(`Worker call to ${path} failed`);
    }
  }

  async function parseJson(response: Response): Promise<unknown> {
    return response.json().catch(() => null);
  }

  return {
    async initRoom(code, body) {
      const response = await call(`/rooms/${code}/init`, {
        method: "POST",
        body: JSON.stringify(body),
      });
      const json = await parseJson(response);
      if (response.status === 201) {
        const parsed = roomInitResponseSchema.safeParse(json);
        if (parsed.success) return { ok: true, code: parsed.data.code };
      }
      if (response.status === 409) {
        const conflict = roomInitConflictSchema.safeParse(json);
        if (conflict.success) return { ok: false, reason: conflict.data.code };
      }
      throw new WorkerUnavailableError(`Worker init answered ${response.status}`);
    },
    async lobbyCards() {
      const response = await call("/lobby/cards");
      const parsed = lobbyCardsResponseSchema.safeParse(await parseJson(response));
      if (!response.ok || !parsed.success) {
        throw new WorkerUnavailableError(`Worker lobby cards answered ${response.status}`);
      }
      return parsed.data.cards;
    },
    async roomView(code) {
      const response = await call(`/rooms/${code}/view`);
      if (response.status === 404) return null;
      const parsed = adminRoomViewSchema.safeParse(await parseJson(response));
      if (!response.ok || !parsed.success) {
        throw new WorkerUnavailableError(`Worker room view answered ${response.status}`);
      }
      return parsed.data;
    },
    async closeRoom(code) {
      const response = await call(`/rooms/${code}/close`, { method: "POST" });
      const body = await parseJson(response);
      return { ok: response.ok, status: response.status, body };
    },
    async kickPlayer(code, userId) {
      const response = await call(`/rooms/${code}/kick`, {
        method: "POST",
        body: JSON.stringify({ userId }),
      });
      const body = await parseJson(response);
      return { ok: response.ok, status: response.status, body };
    },
  };
}

export const workerClient = createWorkerClient({
  baseUrl: env.WORKER_URL,
  secret: env.WORKER_SECRET,
});
