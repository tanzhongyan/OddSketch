"use client";

import { useEffect, useRef } from "react";
import { keyToAction, type ShortcutAction } from "../shortcuts";

/**
 * Listens for canvas shortcuts on the window while `enabled` is true. The mapping, including
 * ignoring text fields, modifier chords and auto-repeat, lives in `keyToAction`.
 */
export function useShortcuts(handler: (action: ShortcutAction) => void, enabled: boolean): void {
  const handlerRef = useRef(handler);
  useEffect(() => {
    handlerRef.current = handler;
  });

  useEffect(() => {
    if (!enabled) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const action = keyToAction({
        key: event.key,
        ctrlKey: event.ctrlKey,
        metaKey: event.metaKey,
        altKey: event.altKey,
        repeat: event.repeat,
        target: event.target instanceof HTMLElement ? event.target : null,
      });
      if (action) handlerRef.current(action);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [enabled]);
}
