import type { ChannelStatus, RoomChannel } from "../channel";
import type { ScriptStep } from "../fixtures/scripted-match";
import { type ClientMessage, PROTOCOL_VERSION, type ServerMessage } from "../room-messages";

/** The timer half of a clock. `setTimeout` returns its own cancel function. */
export interface ScriptClock {
  setTimeout(callback: () => void, ms: number): () => void;
}

export interface FakeRoomChannel extends RoomChannel {
  /** Every message the code under test sent, in order. */
  readonly sent: readonly ClientMessage[];
  readonly status: ChannelStatus;
}

/**
 * A `RoomChannel` that replays a script on an injected clock. It opens at 0 ms, delivers each step
 * at its `atMs`, and goes `outdated` when a `hello` names another protocol version. Pure: no
 * socket, no global timer, so Storybook and Vitest share it.
 */
export function createFakeChannel(
  script: readonly ScriptStep[],
  clock: ScriptClock,
): FakeRoomChannel {
  const sent: ClientMessage[] = [];
  const messageListeners = new Set<(message: ServerMessage) => void>();
  const statusListeners = new Set<(status: ChannelStatus) => void>();
  let status: ChannelStatus = "connecting";

  const setStatus = (next: ChannelStatus) => {
    if (status === next) return;
    status = next;
    for (const listener of [...statusListeners]) listener(next);
  };

  const deliver = (message: ServerMessage) => {
    if (status === "closed" || status === "outdated") return;
    if (message.type === "hello" && message.protocolVersion !== PROTOCOL_VERSION) {
      setStatus("outdated");
      return;
    }
    for (const listener of [...messageListeners]) listener(message);
  };

  const cancels = [
    clock.setTimeout(() => setStatus("open"), 0),
    ...script.map((step) => clock.setTimeout(() => deliver(step.message), step.atMs)),
  ];

  return {
    get sent() {
      return sent;
    },
    get status() {
      return status;
    },
    send(message) {
      if (status === "open") sent.push(message);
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
      for (const cancel of cancels) cancel();
      setStatus("closed");
    },
  };
}
