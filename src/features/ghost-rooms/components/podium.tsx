import type { Standing } from "@repo/shared/contract";
import { cn } from "~/shared/lib/utils";
import { clampHandle } from "../lib/handle";

export interface PodiumProps {
  standings: readonly Standing[];
  selfId: string | null;
  className?: string;
}

const placeStyle = ["bg-mode-daily text-mode-daily-ink", "bg-secondary", "bg-card"];

/** Final standings, best first. Ties share a place number. Handles are clamped and clipped. */
export function Podium({ standings, selfId, className }: PodiumProps) {
  return (
    <ol className={cn("m-0 flex list-none flex-col gap-2 p-0", className)} aria-label="Standings">
      {standings.map((s) => (
        <li
          key={s.playerId}
          className={cn(
            "flex min-w-0 items-center gap-3 rounded-xl border-3 border-border px-3 py-2",
            placeStyle[Math.min(s.place, 3) - 1],
          )}
        >
          <span className="w-8 shrink-0 text-center font-heading text-2xl">{s.place}</span>
          <span className="min-w-0 flex-1 truncate font-bold" title={s.handle}>
            {clampHandle(s.handle)}
            {s.playerId === selfId ? " (you)" : ""}
          </span>
          <span className="shrink-0 text-sm">
            {s.points} pts, {s.answers} {s.answers === 1 ? "answer" : "answers"}
          </span>
        </li>
      ))}
    </ol>
  );
}
