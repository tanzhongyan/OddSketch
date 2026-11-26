import type { ChannelLike, ChannelStatus } from "../realtime/channel";

export interface FakeChannel extends ChannelLike {
  readonly id: string;
}

export interface FakeRoom extends Array<ChannelLike> {
  drop(i: number): void;
  rejoin(i: number): void;
}

export function createFakeRoom(
  countOrIds: number | readonly string[],
  explicitIds?: readonly string[],
): FakeRoom {
  const ids: string[] = Array.isArray(countOrIds)
    ? [...countOrIds]
    : typeof countOrIds === "number"
      ? Array.from({ length: countOrIds }, (_, i) => explicitIds?.[i] ?? `user-${i}`)
      : [];

  const broadcastListeners = new Map<number, Map<string, Set<(payload: unknown) => void>>>();
  const presenceListeners = new Map<number, Set<(state: Record<string, unknown[]>) => void>>();
  const statusListeners = new Map<number, Set<(status: ChannelStatus) => void>>();
  const trackedMetas = new Map<number, unknown>();
  const droppedSet = new Set<number>();
  const subscribedSet = new Set<number>();

  const channels: FakeChannel[] = [];

  function computePresenceState(): Record<string, unknown[]> {
    const state: Record<string, unknown[]> = {};
    for (let i = 0; i < ids.length; i++) {
      const id = ids[i];
      if (id !== undefined && !droppedSet.has(i) && trackedMetas.has(i)) {
        state[id] = [trackedMetas.get(i)];
      }
    }
    return state;
  }

  function firePresence(): void {
    const state = computePresenceState();
    for (let i = 0; i < ids.length; i++) {
      if (!droppedSet.has(i)) {
        const listeners = presenceListeners.get(i);
        if (listeners) {
          for (const cb of listeners) {
            try {
              cb(state);
            } catch {
              // no callback throws into the channel
            }
          }
        }
      }
    }
  }

  for (let i = 0; i < ids.length; i++) {
    const index = i;
    const channelId = ids[i] ?? `user-${i}`;

    broadcastListeners.set(index, new Map());
    presenceListeners.set(index, new Set());
    statusListeners.set(index, new Set());

    const channel: FakeChannel = {
      id: channelId,
      send(event: string, payload: unknown): void {
        if (droppedSet.has(index)) return;
        for (let other = 0; other < ids.length; other++) {
          if (other !== index && !droppedSet.has(other)) {
            const eventListeners = broadcastListeners.get(other)?.get(event);
            if (eventListeners) {
              for (const cb of eventListeners) {
                try {
                  cb(payload);
                } catch {
                  // no callback throws into the channel
                }
              }
            }
          }
        }
      },
      onBroadcast(event: string, cb: (payload: unknown) => void): void {
        let eventMap = broadcastListeners.get(index);
        if (!eventMap) {
          eventMap = new Map();
          broadcastListeners.set(index, eventMap);
        }
        let set = eventMap.get(event);
        if (!set) {
          set = new Set();
          eventMap.set(event, set);
        }
        set.add(cb);
      },
      onPresence(cb: (state: Record<string, unknown[]>) => void): void {
        let set = presenceListeners.get(index);
        if (!set) {
          set = new Set();
          presenceListeners.set(index, set);
        }
        set.add(cb);
      },
      track(meta: unknown): void {
        trackedMetas.set(index, meta);
        if (!droppedSet.has(index)) {
          firePresence();
        }
      },
      subscribe(cb: (status: ChannelStatus) => void): void {
        let set = statusListeners.get(index);
        if (!set) {
          set = new Set();
          statusListeners.set(index, set);
        }
        set.add(cb);
        subscribedSet.add(index);
        try {
          cb("SUBSCRIBED");
        } catch {
          // no callback throws into the channel
        }
      },
      unsubscribe(): void {
        subscribedSet.delete(index);
        trackedMetas.delete(index);
        firePresence();
      },
    };

    channels.push(channel);
  }

  const drop = (target: number) => {
    if (target >= 0 && target < channels.length) {
      droppedSet.add(target);
      firePresence();
    }
  };
  const rejoin = (target: number) => {
    if (target >= 0 && target < channels.length) {
      droppedSet.delete(target);
      firePresence();
    }
  };

  return Object.assign(channels, { drop, rejoin });
}

export function createFakeChannelPair(): FakeRoom {
  return createFakeRoom(2);
}
