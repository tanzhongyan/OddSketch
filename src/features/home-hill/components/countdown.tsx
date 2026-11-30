"use client";

import { useEffect, useState } from "react";
import { nextPromptAt } from "~/features/daily-dig";

const pad = (n: number) => String(n).padStart(2, "0");

/** Time left until the next UTC day, as HH:MM:SS. */
function untilReset(now: Date): string {
  const seconds = Math.max(0, Math.floor((nextPromptAt(now).getTime() - now.getTime()) / 1000));
  return `${pad(Math.floor(seconds / 3600))}:${pad(Math.floor(seconds / 60) % 60)}:${pad(seconds % 60)}`;
}

/** The "New dig in" countdown. It renders nothing on the server so the markup never drifts. */
export function ResetCountdown({ className }: { className?: string }) {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  return <span className={className}>{now ? untilReset(now) : "--:--:--"}</span>;
}
