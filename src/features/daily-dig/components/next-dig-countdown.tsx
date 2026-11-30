"use client";

import { useEffect, useState } from "react";
import { formatCountdown } from "../run/view";

/** Time left until the next daily prompt, ticking each second; "..." until it mounts. */
export function NextDigCountdown({ nextPromptAt }: { nextPromptAt: Date }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  return (
    <span className="tabular-nums">
      {now === null ? "..." : formatCountdown(nextPromptAt.getTime(), now)}
    </span>
  );
}
