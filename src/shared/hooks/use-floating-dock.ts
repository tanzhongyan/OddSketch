"use client";

import { useEffect, useSyncExternalStore } from "react";

export interface DockState {
  hidden: boolean;
  /** Pixels to lift the dock by, for a fixed bottom bar under it. */
  raise: number;
}

const hiders = new Set<symbol>();
const raises = new Map<symbol, number>();
const listeners = new Set<() => void>();
const RESTING: DockState = { hidden: false, raise: 0 };
let snapshot: DockState = RESTING;

function emit() {
  const raise = Math.max(0, ...raises.values());
  const hidden = hiders.size > 0;
  if (hidden !== snapshot.hidden || raise !== snapshot.raise) snapshot = { hidden, raise };
  for (const listener of listeners) listener();
}

/** The floating dock store: callers hold a hide or a raise and release it when done. */
export const dockStore = {
  hide(): () => void {
    const id = Symbol("hide");
    hiders.add(id);
    emit();
    return () => {
      hiders.delete(id);
      emit();
    };
  },
  raise(px: number): () => void {
    const id = Symbol("raise");
    raises.set(id, px);
    emit();
    return () => {
      raises.delete(id);
      emit();
    };
  },
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  snapshot: (): DockState => snapshot,
};

/** While mounted and `hidden` is true, the dock hides. */
export function useDockHidden(hidden: boolean): void {
  useEffect(() => (hidden ? dockStore.hide() : undefined), [hidden]);
}

/** While mounted, the dock sits `px` higher; the largest raise wins. */
export function useDockRaise(px: number): void {
  useEffect(() => (px > 0 ? dockStore.raise(px) : undefined), [px]);
}

/** Whether the dock hides and how far it lifts. */
export function useDockState(): DockState {
  return useSyncExternalStore(dockStore.subscribe, dockStore.snapshot, () => RESTING);
}
