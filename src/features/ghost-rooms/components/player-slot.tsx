import type { Player } from "@repo/shared/contract";
import type { ReactNode } from "react";
import { CATALOGUE_SEED } from "~/features/cosmetics";
import { LabelTag } from "~/shared/components/crayon/label-tag";
import { cn } from "~/shared/lib/utils";
import { clampHandle } from "../lib/handle";

/** The character's picture; an id not in the catalogue shows Blobby. */
export function characterSrc(id: string): string {
  const known = CATALOGUE_SEED.some((c) => c.kind === "character" && c.id === id);
  return `/cosmetics/${known ? id : "blobby"}.svg`;
}

export interface PlayerSlotProps {
  player: Player | null;
  isHost?: boolean;
  isSelf?: boolean;
  /** A control under the name, such as Change name on the player's own seat. */
  action?: ReactNode;
  className?: string;
}

/** One seat in the lobby: the character, a clamped handle and Host, Ready and You tags. */
export function PlayerSlot({ player, isHost, isSelf, action, className }: PlayerSlotProps) {
  if (!player) {
    return (
      <li
        className={cn(
          "flex min-h-14 items-center justify-center rounded-xl border-2 border-dashed border-border text-sm text-muted-foreground",
          className,
        )}
      >
        Open seat
      </li>
    );
  }
  return (
    <li
      className={cn(
        "flex min-h-14 min-w-0 flex-wrap items-center gap-2.5 rounded-xl border-3 border-border bg-card px-3 py-2",
        !player.connected && "opacity-60",
        className,
      )}
    >
      <img
        src={characterSrc(player.character)}
        alt=""
        aria-hidden="true"
        className="size-9 shrink-0 object-contain"
      />
      <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
        <span
          className="line-clamp-2 min-w-[7.5rem] flex-1 font-bold leading-tight wrap-break-word"
          title={player.handle}
        >
          {clampHandle(player.handle)}
        </span>
        <span className="flex flex-wrap gap-1">
          {isSelf ? (
            <LabelTag tilt="none" className="px-1.5 py-0.5 text-xs">
              You
            </LabelTag>
          ) : null}
          {isHost ? (
            <LabelTag tilt="none" className="px-1.5 py-0.5 text-xs">
              Host
            </LabelTag>
          ) : null}
          <LabelTag
            tilt="none"
            className={cn(
              "px-1.5 py-0.5 text-xs",
              player.ready ? "bg-mode-daily text-mode-daily-ink" : "border-dashed",
            )}
          >
            {player.ready ? "Ready" : "Not ready"}
          </LabelTag>
          {player.connected ? null : (
            <LabelTag tilt="none" className="px-1.5 py-0.5 text-xs">
              Away
            </LabelTag>
          )}
        </span>
      </span>
      {action ? <div className="basis-full pl-[2.875rem]">{action}</div> : null}
    </li>
  );
}
