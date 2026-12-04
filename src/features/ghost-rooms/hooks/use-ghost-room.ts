"use client";

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useTRPCClient } from "~/trpc/react";
import { realClock } from "../realtime/clock";
import { initialRoomState, type RoomState, selectRole } from "../realtime/room-state";
import { acquireRoomStore, createRoomStore, type RoomStore } from "../realtime/room-store";
import { openRoomChannel, roomExists } from "./browser-channels";

const idle = initialRoomState();
const noopSubscribe = () => () => {};

export type GhostRoom = {
  state: RoomState;
  /** Null until the socket is acquired on the client, and when no Worker is configured. */
  store: RoomStore | null;
  available: boolean;
  /** True once the realtime server answered that no room has this code. */
  missing: boolean;
  role: ReturnType<typeof selectRole>;
};

/**
 * The live room for `code`. One store (and one socket) per code per tab: a second mount shares
 * it, and the socket closes when the last component using it unmounts.
 */
export function useGhostRoom(code: string): GhostRoom {
  const [store, setStore] = useState<RoomStore | null>(null);
  const [available, setAvailable] = useState(true);
  const [missing, setMissing] = useState(false);
  const client = useTRPCClient();

  useEffect(() => {
    let live = true;
    void roomExists(code, client).then((exists) => {
      if (live) setMissing(!exists);
    });
    return () => {
      live = false;
    };
  }, [code, client]);

  useEffect(() => {
    const lease = acquireRoomStore(code, () => {
      const channel = openRoomChannel(code);
      if (!channel) return unavailableStore;
      return createRoomStore(channel, realClock);
    });
    if (lease.store === unavailableStore) setAvailable(false);
    setStore(lease.store);
    return () => {
      lease.release();
      setStore(null);
    };
  }, [code]);

  const subscribe = useCallback(
    (listener: () => void) => (store ? store.subscribe(listener) : noopSubscribe()),
    [store],
  );
  const getSnapshot = useCallback(() => (store ? store.getSnapshot() : idle), [store]);
  const state = useSyncExternalStore(subscribe, getSnapshot, () => idle);
  const role = useMemo(() => selectRole(state), [state]);
  return { state, store, available, missing, role };
}

const unavailableStore: RoomStore = {
  subscribe: () => () => {},
  getSnapshot: () => idle,
  ready() {},
  updateSettings() {},
  start() {},
  leave() {},
  chat: () => false,
  submit() {},
  sendPowerUp() {},
  pushOp() {},
  setGuess() {},
  dispose() {},
};
