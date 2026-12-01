import type { LobbyCard } from "@repo/shared/contract";
import { CrayonButton } from "~/shared/components/crayon/crayon-button";
import { StickerCard } from "~/shared/components/crayon/sticker-card";
import { Skeleton } from "~/shared/components/ui/skeleton";
import { cn } from "~/shared/lib/utils";
import { RoomCard } from "./room-card";

export interface RoomListProps {
  status: "loading" | "error" | "ready";
  cards: readonly LobbyCard[];
  onRetry?: () => void;
  className?: string;
}

/** Public rooms with loading, empty and error states. */
export function RoomList({ status, cards, onRetry, className }: RoomListProps) {
  if (status === "loading") {
    return (
      <div
        role="status"
        aria-label="Loading rooms"
        className={cn("grid gap-3 min-[700px]:grid-cols-2", className)}
      >
        <Skeleton className="h-24" />
        <Skeleton className="h-24" />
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
  return (
    <ul
      className={cn("m-0 grid list-none grid-cols-1 gap-3 p-0 min-[700px]:grid-cols-2", className)}
    >
      {cards.map((card) => (
        <RoomCard key={card.code} card={card} />
      ))}
    </ul>
  );
}
