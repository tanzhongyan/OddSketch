"use client";

import { useSyncExternalStore } from "react";

const DESKTOP_QUERY = "(min-width: 1180px)";

const subscribe = (onStoreChange: () => void) => {
  const mql = window.matchMedia(DESKTOP_QUERY);
  mql.addEventListener("change", onStoreChange);
  return () => mql.removeEventListener("change", onStoreChange);
};
const getSnapshot = () => window.matchMedia(DESKTOP_QUERY).matches;
const getServerSnapshot = () => false;

/** True once mounted on a screen wide enough for the daily board's right column. */
export function useDesktopBoard(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
