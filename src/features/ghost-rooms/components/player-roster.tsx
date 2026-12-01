import type { Player } from "@repo/shared/contract";
import { Cat, Cloud, Ghost, Rabbit, Sandwich, Skull } from "lucide-react";
import { cn } from "~/shared/lib/utils";
import { clampHandle } from "../lib/handle";
import { HeartPips } from "./heart-pips";

const AVATARS = {
  ghost: Ghost,
  cat: Cat,
  cloud: Cloud,
  bunny: Rabbit,
  toast: Sandwich,
  skull: Skull,
};

/** The player's character as a round badge; unknown characters get the ghost. */
function PlayerAvatar({ character, className }: { character: string; className?: string }) {
  const Icon = AVATARS[character as keyof typeof AVATARS] ?? Ghost;
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex size-11 shrink-0 items-center justify-center rounded-full border-[2.5px] border-border bg-card text-foreground",
        className,
      )}
    >
      <Icon className="size-6" strokeWidth={2.2} />
    </span>
  );
}

export interface PlayerRosterProps {
  players: readonly Player[];
  holderId: string | null;
  selfId: string | null;
  maxHearts: number;
  className?: string;
}

/**
 * The match's player list: avatar, name, hearts and a `you` tag. The Holder's row is yellow with
 * a purple outline and says so in text; an out player gets a dashed row.
 */
export function PlayerRoster({
  players,
  holderId,
  selfId,
  maxHearts,
  className,
}: PlayerRosterProps) {
  return (
    <ul className={cn("m-0 flex list-none flex-col gap-2 p-0", className)}>
      {players.map((player) => {
        const holder = player.id === holderId;
        return (
          <li
            key={player.id}
            data-holder={holder}
            className={cn(
              "flex min-h-[62px] min-w-0 items-center gap-2.5 rounded-[8px_12px_8px_12px] border-[2.5px] border-border bg-card px-2 py-1.5",
              holder &&
                "bg-mode-daily text-mode-daily-ink outline-3 outline-offset-2 outline-brand-purple outline-solid",
              player.out && "border-dashed",
            )}
          >
            <PlayerAvatar character={player.character} />
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="flex min-w-0 flex-wrap items-center gap-1 text-sm font-bold">
                <span className="truncate" title={player.handle}>
                  {clampHandle(player.handle)}
                </span>
                {player.id === selfId ? (
                  <span className="rounded-[10px_5px_10px_6px] border-2 border-border bg-card px-1.5 text-xs leading-5 text-foreground">
                    you
                  </span>
                ) : null}
              </span>
              {player.out ? (
                <span className="text-xs text-muted-foreground">out</span>
              ) : (
                <HeartPips hearts={player.hearts} max={maxHearts} />
              )}
              {holder ? <span className="sr-only">Drawing now</span> : null}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
