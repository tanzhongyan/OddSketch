import type { LobbyCard } from "@repo/shared/contract";
import Link from "next/link";
import { focusOutline } from "~/shared/components/crayon/focus";
import { LabelTag } from "~/shared/components/crayon/label-tag";
import { StickerCard } from "~/shared/components/crayon/sticker-card";
import { cn } from "~/shared/lib/utils";
import { clampHandle } from "../lib/handle";
import { type RoomState, roomCardState } from "../lib/room-list";

export interface RoomCardProps {
  card: LobbyCard;
  className?: string;
}

const STATE_LABEL: Record<RoomState, string> = {
  open: "Open",
  mid_match: "In a match",
  full: "Full",
};

/** One public room: Room_Name, code, seats taken, Room_State and host. A full room is not a link. */
export function RoomCard({ card, className }: RoomCardProps) {
  const state = roomCardState(card);
  const full = state === "full";
  const stateLabel = STATE_LABEL[state];
  const host = clampHandle(card.hostHandle);
  const seats = `${card.playerCount} of ${card.maxPlayers} players`;

  const body = (
    <StickerCard
      className={cn("min-h-28 gap-1.5 px-4 py-3", full && "border-dashed opacity-85", className)}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <span data-room-name className="font-heading text-2xl leading-tight">
          {card.name}
        </span>
        <LabelTag
          tilt="none"
          className={cn("shrink-0 px-2 py-0.5 text-sm", state === "mid_match" && "bg-secondary")}
        >
          {stateLabel}
        </LabelTag>
      </div>
      <p className="m-0 flex flex-wrap items-baseline gap-x-2 text-base text-foreground min-[700px]:text-sm">
        <span className="font-pixel text-base tracking-wider">{card.code}</span>
        <span aria-hidden="true" className="text-muted-foreground">
          ·
        </span>
        <span>{seats}</span>
      </p>
      <p
        className="m-0 truncate text-base text-muted-foreground min-[700px]:text-sm"
        title={card.hostHandle}
      >
        Host: {host}
      </p>
    </StickerCard>
  );

  return (
    <li className="list-none" data-room-code={card.code} data-room-state={state}>
      {full ? (
        body
      ) : (
        <Link
          href={`/rooms/${card.code}`}
          className={cn("block min-h-11 rounded-[18px_24px_16px_22px]", focusOutline)}
        >
          {body}
        </Link>
      )}
    </li>
  );
}
