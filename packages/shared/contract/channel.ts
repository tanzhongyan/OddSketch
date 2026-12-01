import type { ClientMessage, LobbyMessage, ServerMessage } from "./room-messages";

/** `outdated` means the server's `hello.protocolVersion` differs from `PROTOCOL_VERSION`. */
export type ChannelStatus = "connecting" | "open" | "reconnecting" | "closed" | "outdated";

/** One typed message pipe. The WebSocket transport and the scripted fake both implement it. */
export interface ChannelLike<Send, Receive> {
  send(message: Send): void;
  /** Returns the unsubscribe function. */
  onMessage(listener: (message: Receive) => void): () => void;
  /** Returns the unsubscribe function. */
  onStatus(listener: (status: ChannelStatus) => void): () => void;
  close(): void;
}

export type RoomChannel = ChannelLike<ClientMessage, ServerMessage>;
export type LobbyChannel = ChannelLike<never, LobbyMessage>;

/** The listener sets and status of one channel, shared by the WebSocket transport and the fake. */
export function createChannelListeners<Receive>(initial: ChannelStatus = "connecting") {
  const messageListeners = new Set<(message: Receive) => void>();
  const statusListeners = new Set<(status: ChannelStatus) => void>();
  let status = initial;
  return {
    get status() {
      return status;
    },
    setStatus(next: ChannelStatus) {
      if (status === next) return;
      status = next;
      for (const listener of [...statusListeners]) listener(next);
    },
    emit(message: Receive) {
      for (const listener of [...messageListeners]) listener(message);
    },
    onMessage(listener: (message: Receive) => void) {
      messageListeners.add(listener);
      return () => messageListeners.delete(listener);
    },
    onStatus(listener: (status: ChannelStatus) => void) {
      statusListeners.add(listener);
      return () => statusListeners.delete(listener);
    },
  };
}
