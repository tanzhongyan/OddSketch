import Link from "next/link";
import { focusOutline } from "~/shared/components/crayon/focus";
import { LabelTag } from "~/shared/components/crayon/label-tag";
import { StickerCard } from "~/shared/components/crayon/sticker-card";
import { cn } from "~/shared/lib/utils";
import { clampHandle } from "../lib/handle";
import type { LobbyCard } from "../room-protocol";

export interface RoomCardProps {
  card: LobbyCard;
  className?: string;
}

/** One public room: host, seats taken, categories and phase. A full room is not a link. */
export function RoomCard({ card, className }: RoomCardProps) {
  const full = card.playerCount >= card.maxPlayers;
  const host = clampHandle(card.hostHandle);
  const body = (
    <StickerCard className={cn("gap-1 px-4 py-3", full && "border-dashed opacity-80", className)}>
      <div className="flex items-center justify-between gap-2">
        <span className="font-heading text-2xl">{card.code}</span>
        <LabelTag
          tilt="none"
          className={cn("px-2 py-0.5 text-sm", card.phase === "playing" && "bg-secondary")}
        >
          {full ? "Full" : card.phase === "playing" ? "In a match" : "In the lobby"}
        </LabelTag>
      </div>
      <p className="m-0 truncate" title={card.hostHandle}>
        Host: {host}
      </p>
      <p className="m-0 text-sm text-muted-foreground">
        {card.playerCount} of {card.maxPlayers} players, {card.poolSize}{" "}
        {card.poolSize === 1 ? "category" : "categories"}
      </p>
    </StickerCard>
  );
  return (
    <li className="list-none">
      {full ? (
        body
      ) : (
        <Link
          href={`/rooms/${card.code}`}
          aria-label={`Join room ${card.code}, host ${host}, ${card.playerCount} of ${card.maxPlayers} players`}
          className={cn("block rounded-[18px_24px_16px_22px]", focusOutline)}
        >
          {body}
        </Link>
      )}
    </li>
  );
}
