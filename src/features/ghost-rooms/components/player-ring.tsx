import type * as React from "react";
import { cn } from "~/shared/lib/utils";
import { clampHandle } from "../lib/handle";
import type { Player } from "../room-protocol";
import { HeartPips } from "./heart-pips";

export interface PlayerRingProps {
  players: readonly Player[];
  holderId: string | null;
  selfId: string | null;
  maxHearts: number;
  /** The centre of the ring: the fuse balloon. */
  children: React.ReactNode;
  className?: string;
}

/** Players around the fuse. The Holder is outlined and marked in text, and out players are struck through. */
export function PlayerRing({
  players,
  holderId,
  selfId,
  maxHearts,
  children,
  className,
}: PlayerRingProps) {
  const count = Math.max(1, players.length);
  return (
    <div className={cn("relative mx-auto aspect-square w-full max-w-sm", className)}>
      <div className="absolute inset-0 flex items-center justify-center">{children}</div>
      <ul className="m-0 list-none p-0">
        {players.map((player, index) => {
          const angle = (index / count) * 2 * Math.PI - Math.PI / 2;
          const holder = player.id === holderId;
          return (
            <li
              key={player.id}
              data-holder={holder}
              className={cn(
                "absolute flex w-24 -translate-x-1/2 -translate-y-1/2 flex-col items-center rounded-xl border-3 bg-card px-1.5 py-1 text-center text-xs min-[700px]:w-28 min-[700px]:text-sm",
                holder ? "z-10 border-brand-purple bg-mode-daily" : "border-border",
                player.out && "opacity-60",
              )}
              style={{
                left: `${50 + 40 * Math.cos(angle)}%`,
                top: `${50 + 40 * Math.sin(angle)}%`,
              }}
            >
              <span
                className={cn("w-full truncate font-bold", player.out && "line-through")}
                title={player.handle}
              >
                {clampHandle(player.handle)}
                {player.id === selfId ? " (you)" : ""}
              </span>
              <HeartPips hearts={player.hearts} max={maxHearts} />
              <span className="text-muted-foreground">
                {player.out ? "Out" : holder ? "Drawing" : `${player.points} pts`}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
