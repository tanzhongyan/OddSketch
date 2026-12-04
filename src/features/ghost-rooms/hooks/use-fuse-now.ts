"use client";

import { useEffect, useState } from "react";
import { nextFuseChangeMs } from "../lib/balloon";

/** Wake a little after a change so the share has crossed it. */
const SLACK_MS = 4;

interface FuseTiming {
  startedAt: number;
  fuseMs: number;
  endedAt: number | null;
}

/**
 * `performance.now()` read only when what the fuse shows changes: each stage, the fuse running
 * out, and with `wholeSeconds` each seconds number. Smooth inflation runs in the browser instead.
 */
export function useFuseNow(turn: FuseTiming | null, wholeSeconds: boolean): number {
  const [now, setNow] = useState(() => performance.now());
  const running = turn !== null && turn.endedAt === null;
  const startedAt = turn?.startedAt ?? 0;
  const fuseMs = turn?.fuseMs ?? 0;

  useEffect(() => {
    if (!running) return;
    let id: ReturnType<typeof setTimeout> | undefined;
    const step = () => {
      clearTimeout(id);
      const at = performance.now();
      setNow(at);
      const wait = nextFuseChangeMs(fuseMs, at - startedAt, wholeSeconds);
      if (wait !== null) id = setTimeout(step, wait + SLACK_MS);
    };
    // Hidden tabs throttle timers, so read the clock again when the tab shows.
    const onVisible = () => {
      if (document.visibilityState !== "hidden") step();
    };
    step();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearTimeout(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [running, startedAt, fuseMs, wholeSeconds]);

  return now;
}
