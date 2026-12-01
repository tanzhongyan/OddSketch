import type { UserId } from "@repo/shared/contract";
import type { EventName, Payload, RoomPresence } from "../schemas/messages";
import { parseMessage, parsePresence } from "../schemas/messages";
import type { ChannelLike, ChannelStatus } from "./channel";

export interface RoomChannel {
  send<E extends EventName>(event: E, payload: Omit<Payload<E>, "v" | "from">): void;
  on<E extends EventName>(event: E, cb: (p: Payload<E>) => void): void;
  onPresence(cb: (state: Record<UserId, RoomPresence>) => void): void;
  track(meta: RoomPresence): void;
  subscribe(cb: (s: ChannelStatus) => void): void;
  leave(): void;
}

export function createRoomChannel(
  channel: ChannelLike,
  opts: { selfId: UserId; onDrop?: (event: string) => void },
): RoomChannel {
  return {
    send<E extends EventName>(event: E, payload: Omit<Payload<E>, "v" | "from">): void {
      const full = {
        ...payload,
        v: 1 as const,
        from: opts.selfId,
      };
      channel.send(event, full);
    },
    on<E extends EventName>(event: E, cb: (p: Payload<E>) => void): void {
      channel.onBroadcast(event, (raw: unknown) => {
        const parsed = parseMessage(event, raw);
        if (parsed === null) {
          opts.onDrop?.(event);
          return;
        }
        try {
          cb(parsed);
        } catch {
          // no callback throws into the channel
        }
      });
    },
    onPresence(cb: (state: Record<UserId, RoomPresence>) => void): void {
      channel.onPresence((rawState: Record<string, unknown[]>) => {
        const state: Record<UserId, RoomPresence> = {};
        if (rawState && typeof rawState === "object") {
          for (const [key, metas] of Object.entries(rawState)) {
            if (Array.isArray(metas)) {
              let lastValid: RoomPresence | undefined;
              for (const meta of metas) {
                const parsed = parsePresence(meta);
                if (parsed !== null) {
                  lastValid = parsed;
                }
              }
              if (lastValid !== undefined) {
                state[key as UserId] = lastValid;
              }
            }
          }
        }
        try {
          cb(state);
        } catch {
          // no callback throws into the channel
        }
      });
    },
    track(meta: RoomPresence): void {
      channel.track(meta);
    },
    subscribe(cb: (s: ChannelStatus) => void): void {
      channel.subscribe((status: ChannelStatus) => {
        try {
          cb(status);
        } catch {
          // no callback throws into the channel
        }
      });
    },
    leave(): void {
      channel.unsubscribe();
    },
  };
}
