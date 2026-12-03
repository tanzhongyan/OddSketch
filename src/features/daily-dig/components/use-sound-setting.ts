"use client";

import { useEffect, useSyncExternalStore } from "react";
import { digSound } from "./dig-sound";

export const SOUND_KEY = "oddsketch.dig-sound";

type Store = Pick<Storage, "getItem" | "setItem">;

const listeners = new Set<() => void>();

function localStore(): Store | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    // Some browsers throw when storage is blocked.
    return null;
  }
}

/** Sound is off unless the player turned it on on this device. */
export function readSoundSetting(store: Store | null = localStore()): boolean {
  try {
    return store?.getItem(SOUND_KEY) === "on";
  } catch {
    return false;
  }
}

export function writeSoundSetting(on: boolean, store: Store | null = localStore()): void {
  try {
    store?.setItem(SOUND_KEY, on ? "on" : "off");
  } catch {
    // Blocked storage: the choice still applies for this visit.
  }
  for (const listener of listeners) listener();
}

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  return () => {
    listeners.delete(onChange);
  };
}

/** The saved dig sound choice, kept in step with the shared sound engine. */
export function useSoundSetting(): [boolean, (on: boolean) => void] {
  const on = useSyncExternalStore(
    subscribe,
    () => readSoundSetting(),
    () => false,
  );
  useEffect(() => {
    digSound.setEnabled(on);
  }, [on]);
  return [on, (next) => writeSoundSetting(next)];
}
