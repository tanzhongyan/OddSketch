"use client";

import { useEffect, useState } from "react";

/** Time left until `target`, recomputed from the clock every second so it never drifts. */
export function useCountdown(target: Date | string): { msLeft: number; done: boolean } {
  const end = new Date(target).getTime();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const msLeft = Math.max(0, end - now);
  return { msLeft, done: msLeft === 0 };
}
