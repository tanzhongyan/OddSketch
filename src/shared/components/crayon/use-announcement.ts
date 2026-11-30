"use client";

import { useEffect, useRef, useState } from "react";
import { type Announcer, createAnnouncer } from "./announcer";

/** The text a polite live region should hold for `text`; see `createAnnouncer`. */
export function useAnnouncement(text: string | null, intervalMs: number): string {
  const [announced, setAnnounced] = useState("");
  const announcerRef = useRef<Announcer | null>(null);

  useEffect(() => {
    const announcer = createAnnouncer({ intervalMs, announce: setAnnounced });
    announcerRef.current = announcer;
    return () => {
      announcer.dispose();
      announcerRef.current = null;
    };
  }, [intervalMs]);

  useEffect(() => {
    announcerRef.current?.push(text);
  }, [text]);

  return announced;
}
