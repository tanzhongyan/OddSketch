import {
  type ChannelLike,
  CLOSE_CODES,
  createChannelListeners,
  PROTOCOL_VERSION,
  parseMessage,
} from "@repo/shared/contract";
import type { z } from "zod";
import type { Clock } from "./clock";
import { backoffMs } from "./reconnect";

// The Worker refuses a bad token with HTTP 401 before the upgrade, so the browser sees 1006 and the
// token refresh in afterClose handles it; it never sends close code 4401.
const FINAL_CLOSE_CODES = new Set<number>([CLOSE_CODES.kicked, CLOSE_CODES.room_closed]);

/** The slice of the browser WebSocket the transport uses, so tests can pass a fake. */
export interface SocketLike {
  onopen: (() => void) | null;
  onmessage: ((event: { data: unknown }) => void) | null;
  onclose: ((event?: { code?: number }) => void) | null;
  onerror: (() => void) | null;
  send(data: string): void;
  close(): void;
}

export interface SocketChannelOptions<R extends { type: string }> {
  /** Full `ws://` or `wss://` address without the token or handle. */
  url: string;
  schema: z.ZodType<R>;
  createSocket(url: string): SocketLike;
  clock: Clock;
  /** Current access token, or null when there is no session (the mock server needs none). */
  getToken?(): Promise<string | null>;
  /** Refreshes the session once after a refused upgrade. Resolves true when a new token exists. */
  refreshToken?(): Promise<boolean>;
  /** The player's display name at each connect, or null to let the server pick one. */
  getHandle?(): string | null;
}

/** The address with the token and the display name, when there are any, in the query. */
function addressOf(url: string, token: string | null, handle: string | null): string {
  const query = [
    token ? `token=${encodeURIComponent(token)}` : null,
    handle ? `handle=${encodeURIComponent(handle)}` : null,
  ].filter((part) => part !== null);
  return query.length > 0 ? `${url}?${query.join("&")}` : url;
}

/**
 * A `ChannelLike` over one WebSocket. It reconnects with capped backoff, refreshes the session
 * once after an upgrade the server refused, and stops with status `outdated` when the server's
 * `hello` carries another protocol version. Every incoming frame goes through `parseMessage`.
 */
export function createSocketChannel<S, R extends { type: string }>(
  options: SocketChannelOptions<R>,
): ChannelLike<S, R> {
  const listeners = createChannelListeners<R>();
  const setStatus = listeners.setStatus;
  let socket: SocketLike | null = null;
  let attempt = 0;
  let authRetried = false;
  let stopped = false;
  let cancelTimer: (() => void) | null = null;

  const connect = async () => {
    if (stopped) return;
    let token: string | null = null;
    try {
      token = (await options.getToken?.()) ?? null;
    } catch {
      token = null;
    }
    if (stopped) return;
    const url = addressOf(options.url, token, options.getHandle?.() ?? null);
    let opened = false;
    const current = options.createSocket(url);
    socket = current;
    current.onopen = () => {
      opened = true;
      attempt = 0;
      authRetried = false;
      setStatus("open");
    };
    current.onmessage = (event) => {
      const message = parseMessage(options.schema, event.data);
      if (!message) return;
      if (
        message.type === "hello" &&
        (message as { protocolVersion?: number }).protocolVersion !== PROTOCOL_VERSION
      ) {
        stopped = true;
        setStatus("outdated");
        current.close();
        return;
      }
      listeners.emit(message);
    };
    current.onclose = (event) => {
      if (socket !== current || stopped) return;
      socket = null;
      // Kicked, room closed or refused for good: a retry would only loop.
      if (event?.code !== undefined && FINAL_CLOSE_CODES.has(event.code)) {
        stopped = true;
        setStatus("closed");
        return;
      }
      void afterClose(opened);
    };
    current.onerror = () => {};
  };

  const afterClose = async (wasOpen: boolean) => {
    setStatus("reconnecting");
    // A socket that never opened was most likely refused for its token.
    if (!wasOpen && !authRetried && options.refreshToken) {
      authRetried = true;
      let refreshed = false;
      try {
        refreshed = await options.refreshToken();
      } catch {
        refreshed = false;
      }
      if (stopped) return;
      if (refreshed) {
        void connect();
        return;
      }
    }
    const delay = backoffMs(attempt++);
    cancelTimer = options.clock.setTimeout(() => {
      cancelTimer = null;
      void connect();
    }, delay);
  };

  void connect();

  return {
    send(message) {
      if (listeners.status === "open" && socket) socket.send(JSON.stringify(message));
    },
    onMessage: listeners.onMessage,
    onStatus: listeners.onStatus,
    close() {
      stopped = true;
      cancelTimer?.();
      cancelTimer = null;
      const current = socket;
      socket = null;
      current?.close();
      setStatus("closed");
    },
  };
}
