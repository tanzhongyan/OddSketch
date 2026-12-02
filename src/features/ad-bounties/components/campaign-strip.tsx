"use client";

import { Pencil, Store } from "lucide-react";
import Link from "next/link";
import { CATALOGUE_SEED } from "~/features/cosmetics";
import { focusOutline } from "~/shared/components/crayon/focus";
import { StickerCard } from "~/shared/components/crayon/sticker-card";
import { Skeleton } from "~/shared/components/ui/skeleton";
import { cn } from "~/shared/lib/utils";
import { useCountdown } from "../hooks/use-countdown";
import { formatPrizes } from "../lib/client-rules";
import { formatCountdown } from "../lib/countdown";
import type { DoodleRequest } from "../types";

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

export interface CampaignStripProps {
  campaigns: DoodleRequest[] | undefined;
  /** The Request on screen; its card gets the purple outline. */
  selectedId?: string;
  className?: string;
}

/**
 * "Open Requests": one tilted sticker per live or voting Request, with who asked, the reward and
 * the time left. The whole card links to the Request's page.
 */
export function CampaignStrip({ campaigns, selectedId, className }: CampaignStripProps) {
  const open = (campaigns ?? []).filter((c) => c.status === "live" || c.status === "voting");
  return (
    <section
      aria-labelledby="open-requests"
      className={cn("flex min-w-0 flex-col gap-3", className)}
    >
      <div>
        <h2 id="open-requests" className="m-0 font-heading text-4xl leading-tight">
          Open Requests
        </h2>
        <p className="m-0 text-sm text-muted-foreground">
          Someone asked for a drawing. Draw it, others vote, the best goes up on the board. Winners
          earn cosmetics, never cash.
        </p>
      </div>
      {campaigns === undefined ? (
        <div role="status" aria-label="Loading the Requests" className="flex flex-col gap-3">
          <Skeleton className="h-36" />
          <Skeleton className="h-36" />
        </div>
      ) : open.length === 0 ? (
        <StickerCard variant="dashed" role="status" className="gap-1 py-4">
          <h3 className="m-0 font-heading text-2xl">No Request is open</h3>
          <p className="m-0">New ones land often. Check back soon.</p>
        </StickerCard>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {open.map((campaign, i) => {
            const selected = campaign.id === selectedId;
            const live = campaign.status === "live";
            const prizeLines = formatPrizes(campaign.prizes, CATALOGUE_SEED);
            return (
              <li
                key={campaign.id}
                className={i % 2 === 0 ? "-rotate-[0.6deg]" : "rotate-[0.5deg]"}
              >
                <StickerCard
                  className={cn(
                    "relative gap-2 py-3",
                    selected &&
                      "bg-secondary outline-4 outline-offset-2 outline-brand-purple outline-solid",
                  )}
                >
                  {campaign.requesterName ? (
                    <p className="m-0 flex items-center gap-2 text-xs text-muted-foreground">
                      <Store aria-hidden="true" className="size-4 shrink-0" />
                      Requested by {campaign.requesterName}
                    </p>
                  ) : null}
                  <h3 className="m-0 text-base leading-snug font-bold">
                    <Link
                      href={`/board/${campaign.id}`}
                      aria-current={selected ? "page" : undefined}
                      className={cn(
                        "after:absolute after:inset-0 after:content-[''] hover:underline",
                        focusOutline,
                      )}
                    >
                      {campaign.description}
                    </Link>
                  </h3>
                  <div className="flex items-end justify-between gap-2">
                    <div className="m-0 text-sm">
                      {prizeLines.slice(0, 2).map((line) => (
                        <span key={line} className="block">
                          {line}
                        </span>
                      ))}
                      <span className="block text-muted-foreground">
                        <PhaseClock campaign={campaign} short />
                      </span>
                    </div>
                    <span
                      aria-hidden="true"
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-[14px_22px_12px_20px/20px_12px_22px_14px] border-3 border-border bg-card px-3.5 py-1 font-heading text-xl leading-none shadow-[3px_4px_0_var(--color-shadow)]"
                    >
                      {live ? <Pencil className="size-4" /> : null}
                      {live ? "Draw it" : "Vote"}
                    </span>
                  </div>
                </StickerCard>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
