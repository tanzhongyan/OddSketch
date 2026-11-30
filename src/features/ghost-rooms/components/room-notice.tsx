import Link from "next/link";
import { CrayonButton } from "~/shared/components/crayon/crayon-button";
import { focusOutline } from "~/shared/components/crayon/focus";
import { StickerCard } from "~/shared/components/crayon/sticker-card";
import { cn } from "~/shared/lib/utils";

export type RoomNoticeKind = "gone" | "outdated" | "unavailable" | "joining" | "reconnecting";

const copy: Record<RoomNoticeKind, { title: string; body: string }> = {
  gone: { title: "Room full or gone", body: "This room has closed or has no seat left." },
  outdated: {
    title: "Update the page",
    body: "Ghost Rooms changed since this page loaded. Reload to keep playing.",
  },
  unavailable: { title: "Rooms are not open yet", body: "The room server is not connected." },
  joining: { title: "Joining the room...", body: "Hold on while the Ghost finds a seat." },
  reconnecting: { title: "Reconnecting...", body: "Your seat is held for a few seconds." },
};

export interface RoomNoticeProps {
  kind: RoomNoticeKind;
  onReload?: () => void;
  className?: string;
}

/** A full-width status card for a room that cannot be shown: gone, outdated, joining or offline. */
export function RoomNotice({ kind, onReload, className }: RoomNoticeProps) {
  const { title, body } = copy[kind];
  return (
    <StickerCard
      role={kind === "joining" || kind === "reconnecting" ? "status" : "alert"}
      className={cn("max-w-md gap-3 py-4", className)}
    >
      <h2 className="m-0 font-heading text-3xl">{title}</h2>
      <p className="m-0">{body}</p>
      {kind === "gone" || kind === "unavailable" ? (
        <Link
          href="/rooms"
          className={cn(
            "w-fit font-bold text-brand-purple-ink underline decoration-wavy underline-offset-4",
            focusOutline,
          )}
        >
          Back to the room list
        </Link>
      ) : null}
      {kind === "outdated" && onReload ? (
        <CrayonButton tone="multiplayer" onClick={onReload} className="self-start">
          Reload
        </CrayonButton>
      ) : null}
    </StickerCard>
  );
}
