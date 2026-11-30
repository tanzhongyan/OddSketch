"use client";

import Link from "next/link";
import { focusOutline } from "~/shared/components/crayon/focus";
import { StickerCard } from "~/shared/components/crayon/sticker-card";
import { Badge } from "~/shared/components/ui/badge";
import { cn } from "~/shared/lib/utils";
import { useCountdown } from "../hooks/use-countdown";
import { formatCountdown } from "../lib/countdown";
import type { BillboardCampaign } from "../types";

const statusLabel = {
  live: "Drawing open",
  voting: "Voting open",
  pinned: "Pinned",
} as const;

/** A live countdown to the end of the current phase, as plain words. */
function PhaseClock({ campaign }: { campaign: BillboardCampaign }) {
  const { msLeft, done } = useCountdown(
    campaign.status === "live" ? campaign.endsAt : campaign.votingEndsAt,
  );
  const verb = campaign.status === "live" ? "Drawing closes in" : "Voting closes in";
  return <span>{done ? "Closing now" : `${verb} ${formatCountdown(msLeft)}`}</span>;
}

/** The Requests that are open right now, each linking to its own page. */
export function CampaignStrip({ campaigns }: { campaigns: BillboardCampaign[] }) {
  const open = campaigns.filter((c) => c.status === "live" || c.status === "voting");
  if (open.length === 0) {
    return (
      <StickerCard variant="dashed" role="status" className="max-w-md gap-1 py-4">
        <h3 className="m-0 font-heading text-2xl">No Request is open</h3>
        <p className="m-0">New ones land often. Check back soon.</p>
      </StickerCard>
    );
  }
  return (
    <ul className="m-0 flex list-none flex-wrap gap-4 p-0">
      {open.map((campaign) => (
        <li key={campaign.id} className="min-w-0 flex-1 basis-64">
          <StickerCard className="h-full gap-2 py-3">
            <Badge variant={campaign.status === "live" ? "default" : "secondary"} className="w-fit">
              {statusLabel[campaign.status]}
            </Badge>
            <h3 className="m-0 font-heading text-2xl">
              <Link
                href={`/board/${campaign.id}`}
                className={cn("underline decoration-wavy underline-offset-4", focusOutline)}
              >
                {campaign.brief}
              </Link>
            </h3>
            <p className="m-0 text-sm text-muted-foreground">
              Requested by {campaign.brand} · Reward: {campaign.prize}
            </p>
            <p className="m-0 text-sm font-bold">
              <PhaseClock campaign={campaign} />
            </p>
          </StickerCard>
        </li>
      ))}
    </ul>
  );
}
