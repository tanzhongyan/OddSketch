"use client";

import { CATALOGUE_SEED } from "~/features/cosmetics";
import { CrayonLink } from "~/shared/components/crayon/crayon-link";
import { StickerCard } from "~/shared/components/crayon/sticker-card";
import { Badge } from "~/shared/components/ui/badge";
import { formatPrizes } from "../lib/client-rules";
import type { DoodleRequest, PinnedDrawing } from "../types";
import { BillboardGrid } from "./billboard-grid";
import { PhaseClock } from "./campaign-strip";
import { RequesterLine } from "./requester-line";

export interface CampaignPanelProps {
  campaign: DoodleRequest;
  pinned: PinnedDrawing[];
}

/** One Request: the description, who asked, the reward, the phase clock and the next step. */
export function CampaignPanel({ campaign, pinned }: CampaignPanelProps) {
  const live = campaign.status === "live";
  const voting = campaign.status === "voting";
  const prizeLines = formatPrizes(campaign.prizes, CATALOGUE_SEED);
  return (
    <div className="flex flex-col gap-5">
      <StickerCard className="gap-3 px-5 py-5">
        <Badge variant="secondary" className="w-fit">
          {live ? "Drawing open" : voting ? "Voting open" : "Pinned"}
        </Badge>
        <h2 className="m-0 font-heading text-4xl leading-tight text-pretty wrap-break-word">
          {campaign.description}
        </h2>
        <RequesterLine name={campaign.requesterName} link={campaign.requesterLink} />
        <ul className="m-0 flex list-none flex-col gap-1 p-0 text-base">
          {prizeLines.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        <p className="m-0 font-bold">
          <PhaseClock campaign={campaign} />
        </p>
        {live || voting ? (
          <div className="flex flex-wrap gap-3">
            {live ? (
              <CrayonLink look="button" tone="draw" href={`/board/${campaign.id}/draw`}>
                Draw it
              </CrayonLink>
            ) : null}
            {voting ? (
              <CrayonLink look="button" tone="draw" href={`/board/${campaign.id}/vote`}>
                Vote
              </CrayonLink>
            ) : null}
          </div>
        ) : null}
        <p className="m-0 text-sm text-muted-foreground">
          {live
            ? "Voting opens when the drawing time is up."
            : voting
              ? "Drawing is closed. Pick your favourites."
              : "Voting is over. The winners are pinned below."}
        </p>
      </StickerCard>
      {campaign.status === "pinned" ? (
        <StickerCard role="region" aria-labelledby="pinned-here" className="gap-3 py-4">
          <h3 id="pinned-here" className="m-0 font-heading text-2xl">
            Pinned drawings
          </h3>
          <BillboardGrid ads={pinned} />
        </StickerCard>
      ) : null}
    </div>
  );
}
