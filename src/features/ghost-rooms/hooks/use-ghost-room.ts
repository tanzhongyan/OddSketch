"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useTRPCClient } from "~/trpc/react";
import { realClock } from "../realtime/clock";
import { initialRoomState, type RoomState, selectRole } from "../realtime/room-state";
import { acquireRoomStore, createRoomStore, type RoomStore } from "../realtime/room-store";
import { openRoomChannel, roomExists } from "./browser-channels";

const idle = initialRoomState();
/** How long the first connect waits for the profile name. */
const PROFILE_WAIT_MS = 3000;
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
 * it, and the socket closes when the last component using it unmounts. `handle` is the player's
 * profile name, sent at each connect. While it is `undefined` (still loading) the socket waits,
 * at most `PROFILE_WAIT_MS`; then it connects without one and the room picks a Ghost name.
 */
export function useGhostRoom(code: string, handle: string | null | undefined): GhostRoom {
  const [store, setStore] = useState<RoomStore | null>(null);
  const handleRef = useRef<string | null>(handle ?? null);
  const [waited, setWaited] = useState(false);
  const handleKnown = handle !== undefined || waited;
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
    handleRef.current = handle ?? null;
  }, [handle]);

  useEffect(() => {
    const timer = setTimeout(() => setWaited(true), PROFILE_WAIT_MS);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!handleKnown) return;
    const lease = acquireRoomStore(code, () => {
      const channel = openRoomChannel(code, () => handleRef.current);
      if (!channel) return unavailableStore;
      return createRoomStore(channel, realClock);
    });
    if (lease.store === unavailableStore) setAvailable(false);
    setStore(lease.store);
    return () => {
      lease.release();
      setStore(null);
    };
  }, [code, handleKnown]);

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
  rename() {},
  submit() {},
  sendPowerUp() {},
  pushOp() {},
  setGuess() {},
  dispose() {},
};
