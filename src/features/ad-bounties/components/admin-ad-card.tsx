"use client";

import { StaticCanvas } from "~/features/canvas-engine";
import { StickerCard } from "~/shared/components/crayon/sticker-card";
import { Badge } from "~/shared/components/ui/badge";
import { Button } from "~/shared/components/ui/button";
import type { ReportedAd } from "../types";

const stateLabel: Record<ReportedAd["state"], string> = {
  pending: "Pending",
  approved: "Approved",
  rejected: "Rejected",
  hidden: "Hidden",
};

export interface AdminAdCardProps {
  ad: ReportedAd;
  disabled: boolean;
  onApprove(): void;
  onReject(): void;
  onHide(): void;
}

/** One drawing in the moderation queue. Approve and Reject apply to pending drawings only. */
export function AdminAdCard({ ad, disabled, onApprove, onReject, onHide }: AdminAdCardProps) {
  const pending = ad.state === "pending";
  return (
    <StickerCard className="gap-3 py-3">
      <StaticCanvas strokes={ad.strokes} fill />
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant={pending ? "default" : "secondary"}>{stateLabel[ad.state]}</Badge>
        <span className="text-sm font-bold">
          {ad.reports === 1 ? "1 report" : `${ad.reports} reports`}
        </span>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          onClick={onApprove}
          disabled={disabled || !pending}
          className="h-auto min-h-11 px-4 text-base"
        >
          Approve
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={onReject}
          disabled={disabled || !pending}
          className="h-auto min-h-11 px-4 text-base"
        >
          Reject
        </Button>
        <Button
          type="button"
          variant="destructive"
          onClick={onHide}
          disabled={disabled}
          className="h-auto min-h-11 px-4 text-base"
        >
          Hide
        </Button>
      </div>
    </StickerCard>
  );
}
