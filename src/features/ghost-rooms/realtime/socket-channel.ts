import {
  type ChannelLike,
  type ChannelStatus,
  PROTOCOL_VERSION,
  parseMessage,
} from "@repo/shared/contract";
import type { z } from "zod";
import type { Clock } from "./clock";
import { backoffMs } from "./reconnect";

/** The slice of the browser WebSocket the transport uses, so tests can pass a fake. */
export interface SocketLike {
  onopen: (() => void) | null;
  onmessage: ((event: { data: unknown }) => void) | null;
  onclose: (() => void) | null;
  onerror: (() => void) | null;
  send(data: string): void;
  close(): void;
}

export interface SocketChannelOptions<R extends { type: string }> {
  /** Full `ws://` or `wss://` address without the token. */
  url: string;
  schema: z.ZodType<R>;
  createSocket(url: string): SocketLike;
  clock: Clock;
  /** Current access token, or null when there is no session (the mock server needs none). */
  getToken?(): Promise<string | null>;
  /** Refreshes the session once after a refused upgrade. Resolves true when a new token exists. */
  refreshToken?(): Promise<boolean>;
}

/**
 * A `ChannelLike` over one WebSocket. It reconnects with capped backoff, refreshes the session
 * once after an upgrade the server refused, and stops with status `outdated` when the server's
 * `hello` carries another protocol version. Every incoming frame goes through `parseMessage`.
 */
export function createSocketChannel<S, R extends { type: string }>(
  options: SocketChannelOptions<R>,
): ChannelLike<S, R> {
  const messageListeners = new Set<(message: R) => void>();
  const statusListeners = new Set<(status: ChannelStatus) => void>();
  let socket: SocketLike | null = null;
  let status: ChannelStatus = "connecting";
  let attempt = 0;
  let authRetried = false;
  let stopped = false;
  let cancelTimer: (() => void) | null = null;

  const setStatus = (next: ChannelStatus) => {
    if (status === next) return;
    status = next;
    for (const listener of [...statusListeners]) listener(next);
  };

  const connect = async () => {
    if (stopped) return;
    let token: string | null = null;
    try {
      token = (await options.getToken?.()) ?? null;
    } catch {
      token = null;
    }
    if (stopped) return;
    const url = token ? `${options.url}?token=${encodeURIComponent(token)}` : options.url;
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
      for (const listener of [...messageListeners]) listener(message);
    };
    current.onclose = () => {
      if (socket !== current || stopped) return;
      socket = null;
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
      if (status === "open" && socket) socket.send(JSON.stringify(message));
    },
    onMessage(listener) {
      messageListeners.add(listener);
      return () => messageListeners.delete(listener);
    },
    onStatus(listener) {
      statusListeners.add(listener);
      return () => statusListeners.delete(listener);
    },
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
