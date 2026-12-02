"use client";

import { Clock, Pencil, Vote } from "lucide-react";
import { CrayonLink } from "~/shared/components/crayon/crayon-link";
import { StickerCard } from "~/shared/components/crayon/sticker-card";
import { Badge } from "~/shared/components/ui/badge";
import { cn } from "~/shared/lib/utils";
import type { DoodleRequest, PinnedDrawing } from "../types";
import { PinnedWall } from "./pinned-wall";
import { PrizeList } from "./prize-list";
import { ReferencePicture } from "./reference-picture";
import { PhaseClock } from "./request-card";
import { RequesterLine } from "./requester-line";

export interface RequestDetailProps {
  request: DoodleRequest;
  pinned: PinnedDrawing[];
}

/**
 * One Doodle Request page (`/board/[campaign]`): large reference picture (or matching crayon "?"
 * frame) beside the details from 1024 px and above them below that, with prizes, countdown,
 * phase action, and pinned drawings once closed.
 */
export function RequestDetail({ request, pinned }: RequestDetailProps) {
  const live = request.status === "live";
  const voting = request.status === "voting";
  return (
    <div className="flex flex-col gap-8">
      <div className="grid grid-cols-1 gap-6 min-[1024px]:grid-cols-[480px_minmax(0,1fr)] min-[1024px]:items-start">
        <div className="w-full min-[640px]:max-w-[560px] min-[1024px]:max-w-none">
          <ReferencePicture image={request.referenceImage} size="large" />
        </div>

        <StickerCard className="flex flex-col gap-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Badge
              variant="secondary"
              className={cn(
                "border-2 border-border px-2.5 py-0.5 text-xs font-bold",
                live ? "bg-mode-draw text-mode-draw-ink" : "bg-secondary text-foreground",
              )}
            >
              {live ? "Drawing open" : voting ? "Voting open" : "Pinned"}
            </Badge>
            <p className="m-0 inline-flex items-center gap-1.5 text-sm font-bold text-foreground">
              <Clock aria-hidden="true" className="size-4 shrink-0" />
              <PhaseClock campaign={request} />
            </p>
          </div>

          <h2 className="m-0 font-heading text-3xl leading-tight text-pretty wrap-break-word min-[700px]:text-4xl">
            {request.description}
          </h2>

          <RequesterLine name={request.requesterName} link={request.requesterLink} />

          <div className="rounded-xl border-2 border-dashed border-border bg-secondary p-3.5">
            <h3 className="m-0 mb-2 font-heading text-2xl leading-none">Prizes</h3>
            <PrizeList prizes={request.prizes} />
          </div>

          {live || voting ? (
            <div className="flex flex-wrap gap-3 pt-1">
              {live ? (
                <CrayonLink look="button" tone="draw" size="lg" href={`/board/${request.id}/draw`}>
                  <Pencil aria-hidden="true" className="size-6" />
                  Draw it
                </CrayonLink>
              ) : null}
              {voting ? (
                <CrayonLink look="button" tone="draw" size="lg" href={`/board/${request.id}/vote`}>
                  <Vote aria-hidden="true" className="size-6" />
                  Vote
                </CrayonLink>
              ) : null}
            </div>
          ) : null}

          <p className="m-0 text-sm text-muted-foreground">
            {live ? (
              <>
                Voting opens when drawing closes (<PhaseClock campaign={request} short />
                ).
              </>
            ) : voting ? (
              "Drawing is closed. Pick your favourites."
            ) : (
              "Voting is over. The winners are pinned below."
            )}
          </p>
        </StickerCard>
      </div>

      {request.status === "pinned" ? <PinnedWall pinned={pinned} title="Pinned drawings" /> : null}
    </div>
  );
}
