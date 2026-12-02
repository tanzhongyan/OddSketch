"use client";

import { Clock, Pencil, Vote } from "lucide-react";
import Link from "next/link";
import { CrayonLink } from "~/shared/components/crayon/crayon-link";
import { focusOutline } from "~/shared/components/crayon/focus";
import { StickerCard } from "~/shared/components/crayon/sticker-card";
import { Badge } from "~/shared/components/ui/badge";
import { cn } from "~/shared/lib/utils";
import { useCountdown } from "../hooks/use-countdown";
import { formatCountdown } from "../lib/countdown";
import type { DoodleRequest } from "../types";
import { PrizeList } from "./prize-list";
import { ReferencePicture } from "./reference-picture";
import { RequesterLine } from "./requester-line";

/** A live countdown to the end of the current phase, as plain words. */
export function PhaseClock({
  campaign,
  short = false,
}: {
  campaign: DoodleRequest;
  short?: boolean;
}) {
  const { msLeft, done } = useCountdown(
    campaign.status === "live" ? campaign.drawEndsAt : campaign.voteEndsAt,
  );
  if (campaign.status === "pinned") return <span>This Request is closed.</span>;
  if (short) return <span>{done ? "Closing now" : `Ends in ${formatCountdown(msLeft)}`}</span>;
  const verb = campaign.status === "live" ? "Drawing closes in" : "Voting closes in";
  return <span>{done ? "Closing now" : `${verb} ${formatCountdown(msLeft)}`}</span>;
}

export interface RequestCardProps {
  request: DoodleRequest;
  className?: string;
}

/**
 * One open Doodle Request card on `/board`: large 4:3 reference picture (or matching crayon "?"
 * frame), description heading, requester line, prize list, countdown and primary action.
 */
export function RequestCard({ request, className }: RequestCardProps) {
  const live = request.status === "live";
  const href = `/board/${request.id}`;
  return (
    <StickerCard className={cn("flex h-full flex-col gap-3 p-4", className)}>
      <Link href={href} tabIndex={-1} aria-hidden="true" className="block">
        <ReferencePicture image={request.referenceImage} size="large" />
      </Link>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <Badge
          variant="secondary"
          className={cn(
            "border-2 border-border px-2.5 py-0.5 text-xs font-bold",
            live ? "bg-mode-draw text-mode-draw-ink" : "bg-secondary text-foreground",
          )}
        >
          {live ? "Drawing open" : "Voting open"}
        </Badge>
        <p className="m-0 inline-flex items-center gap-1 text-sm font-semibold text-muted-foreground">
          <Clock aria-hidden="true" className="size-4 shrink-0" />
          <PhaseClock campaign={request} short />
        </p>
      </div>

      <h3 className="m-0 text-lg leading-snug font-bold text-pretty wrap-break-word">
        <Link
          href={href}
          className={cn(
            "text-foreground hover:underline decoration-2 underline-offset-4",
            focusOutline,
          )}
        >
          {request.description}
        </Link>
      </h3>

      <RequesterLine name={request.requesterName} link={request.requesterLink} />

      <PrizeList prizes={request.prizes} className="mt-0.5" />

      <div className="mt-auto pt-2">
        <CrayonLink look="button" tone="draw" href={href} className="w-full justify-center">
          {live ? (
            <Pencil aria-hidden="true" className="size-5" />
          ) : (
            <Vote aria-hidden="true" className="size-5" />
          )}
          {live ? "Draw it" : "Vote"}
        </CrayonLink>
      </div>
    </StickerCard>
  );
}
