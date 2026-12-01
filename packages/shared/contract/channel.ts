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
