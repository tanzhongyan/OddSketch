import type { LobbyCard } from "@repo/shared/contract";
import { CrayonButton } from "~/shared/components/crayon/crayon-button";
import { StickerCard } from "~/shared/components/crayon/sticker-card";
import { Skeleton } from "~/shared/components/ui/skeleton";
import { cn } from "~/shared/lib/utils";
import { sortRoomCards } from "../lib/room-list";
import { RoomCard } from "./room-card";

export interface RoomListProps {
  status: "loading" | "error" | "ready" | "unavailable";
  cards: readonly LobbyCard[];
  onRetry?: () => void;
  className?: string;
}

/** Public rooms in `sortRoomCards` order with loading, empty, error and unavailable states. */
export function RoomList({ status, cards, onRetry, className }: RoomListProps) {
  if (status === "unavailable") {
    return (
      <StickerCard role="status" variant="dashed" className={cn("max-w-md gap-1 py-4", className)}>
        <h2 className="m-0 font-heading text-2xl">Rooms are not open yet</h2>
        <p className="m-0">The room server is not connected. Try again soon.</p>
      </StickerCard>
    );
  }
  if (status === "loading") {
    return (
      <div
        role="status"
        aria-label="Loading rooms"
        className={cn(
          "grid grid-cols-1 gap-3 min-[700px]:grid-cols-2 min-[1180px]:grid-cols-3",
          className,
        )}
      >
        <Skeleton className="h-28 rounded-[18px_24px_16px_22px]" />
        <Skeleton className="h-28 rounded-[18px_24px_16px_22px]" />
      </div>
    );
  }
  if (status === "error") {
    return (
      <StickerCard role="alert" className={cn("max-w-md gap-3 py-4", className)}>
        <h3 className="m-0 font-heading text-2xl">The room list did not load</h3>
        <p className="m-0">Check your connection, then try again.</p>
        {onRetry ? (
          <CrayonButton tone="multiplayer" onClick={onRetry} className="self-start">
            Try again
          </CrayonButton>
        ) : null}
      </StickerCard>
    );
  }
  if (cards.length === 0) {
    return (
      <StickerCard variant="dashed" className={cn("max-w-md gap-1 py-4", className)}>
        <h3 className="m-0 font-heading text-2xl">No public rooms yet</h3>
        <p className="m-0">Create a room and copy the invite link to bring friends in.</p>
      </StickerCard>
    );
  }
  const sorted = sortRoomCards(cards);
  return (
    <ul
      className={cn(
        "m-0 grid list-none grid-cols-1 gap-3 p-0 min-[700px]:grid-cols-2 min-[1180px]:grid-cols-3",
        className,
      )}
    >
      {sorted.map((card) => (
        <RoomCard key={card.code} card={card} />
      ))}
    </ul>
  );
}
