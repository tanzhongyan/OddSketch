"use client";

import { CrayonLink } from "~/shared/components/crayon/crayon-link";
import { StickerCard } from "~/shared/components/crayon/sticker-card";
import { Badge } from "~/shared/components/ui/badge";
import { useCountdown } from "../hooks/use-countdown";
import { formatCountdown } from "../lib/countdown";
import type { BillboardAd, BillboardCampaign } from "../types";
import { BillboardGrid } from "./billboard-grid";
import { RequesterLine } from "./requester-line";

function PhaseClock({ campaign }: { campaign: BillboardCampaign }) {
  const target = campaign.status === "live" ? campaign.endsAt : campaign.votingEndsAt;
  const { msLeft, done } = useCountdown(target);
  if (campaign.status === "pinned") return <span>This Request is closed.</span>;
  const verb = campaign.status === "live" ? "Drawing closes in" : "Voting closes in";
  return <span>{done ? "Closing now" : `${verb} ${formatCountdown(msLeft)}`}</span>;
}

export interface CampaignPanelProps {
  campaign: BillboardCampaign;
  pinned: BillboardAd[];
}

/** One Request: the description, who asked, the reward, the phase clock and the next step. */
export function CampaignPanel({ campaign, pinned }: CampaignPanelProps) {
  const live = campaign.status === "live";
  const voting = campaign.status === "voting";
  return (
    <div className="flex flex-col gap-5">
      <StickerCard className="gap-3 py-4">
        <Badge variant="secondary" className="w-fit">
          {live ? "Drawing open" : voting ? "Voting open" : "Pinned"}
        </Badge>
        <h2 className="m-0 font-heading text-3xl text-pretty wrap-break-word">{campaign.brief}</h2>
        <RequesterLine name={campaign.brand} link={campaign.link} />
        <p className="m-0">
          Reward: <strong>{campaign.prize}</strong>
        </p>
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
        <section aria-labelledby="pinned-here" className="flex flex-col gap-2">
          <h3 id="pinned-here" className="m-0 font-heading text-2xl">
            Pinned drawings
          </h3>
          <BillboardGrid ads={pinned} />
        </section>
      ) : null}
    </div>
  );
}
