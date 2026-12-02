import { env, exports } from "cloudflare:workers";
import {
  type ClientMessage,
  defaultSettings,
  type RoomSettings,
  type ServerMessage,
  WORKER_SECRET_HEADER,
} from "@repo/shared/contract";
import { SignJWT } from "jose";

export const USERS = {
  a: "11111111-1111-4111-8111-111111111111",
  b: "22222222-2222-4222-8222-222222222222",
  c: "33333333-3333-4333-8333-333333333333",
} as const;

export const secretHeaders = { [WORKER_SECRET_HEADER]: env.WORKER_SECRET };

export const roomSettings = (over: Partial<RoomSettings> = {}): RoomSettings => ({
  ...defaultSettings(["spk-witch", "spk-storm"]),
  visibility: "private",
  ...over,
});

/** A local-Supabase style HS256 access token for `sub`. */
export function tokenFor(sub: string, anonymous = false): Promise<string> {
  return new SignJWT({ is_anonymous: anonymous })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(sub)
    .setIssuer(`${env.SUPABASE_URL}/auth/v1`)
    .setAudience("authenticated")
    .setIssuedAt()
    .setExpirationTime("1h")
    .sign(new TextEncoder().encode(env.SUPABASE_JWT_SECRET ?? ""));
}

export async function initRoom(code: string, hostId: string, settings = roomSettings()) {
  return exports.default.fetch(`http://rooms.test/rooms/${code}/init`, {
    method: "POST",
    headers: secretHeaders,
    body: JSON.stringify({ hostId, settings }),
  });
}

export interface Client {
  ws: WebSocket;
  got: ServerMessage[];
  closedWith: number | null;
  send(message: ClientMessage | string): void;
  last<T extends ServerMessage["type"]>(type: T): Extract<ServerMessage, { type: T }> | undefined;
  waitFor<T extends ServerMessage["type"]>(
    type: T,
    match?: (m: Extract<ServerMessage, { type: T }>) => boolean,
  ): Promise<Extract<ServerMessage, { type: T }>>;
}

/** Opens a room socket through the Worker as `userId` and collects what it receives. */
export async function connect(code: string, userId: string, handle = "Ghost"): Promise<Client> {
  const token = await tokenFor(userId);
  const response = await exports.default.fetch(
    `http://rooms.test/rooms/${code}?token=${token}&handle=${encodeURIComponent(handle)}`,
    { headers: { upgrade: "websocket" } },
  );
  const ws = response.webSocket;
  if (!ws) throw new Error(`no socket: ${response.status}`);
  const client: Client = {
    ws,
    got: [],
    closedWith: null,
    send: (message) => ws.send(typeof message === "string" ? message : JSON.stringify(message)),
    last: (type) => client.got.filter((m) => m.type === type).at(-1) as never,
    async waitFor(type, match) {
      for (let i = 0; i < 100; i++) {
        const found = client.got.find((m) => m.type === type && (!match || match(m as never))) as
          | Extract<ServerMessage, { type: typeof type }>
          | undefined;
        if (found) return found as never;
        await tick();
      }
      throw new Error(`no ${type}; got ${client.got.map((m) => m.type).join(",")}`);
    },
  };
  ws.addEventListener("message", (event) => client.got.push(JSON.parse(String(event.data))));
  ws.addEventListener("close", (event) => {
    client.closedWith = event.code;
  });
  ws.accept();
  return client;
}

export const tick = (ms = 10) => new Promise((resolve) => setTimeout(resolve, ms));
