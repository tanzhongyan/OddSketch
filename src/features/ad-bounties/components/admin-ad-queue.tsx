"use client";

import { StickerCard } from "~/shared/components/crayon/sticker-card";
import type { ReportedAd } from "../types";
import { AdminAdCard } from "./admin-ad-card";

export interface AdminAdQueueProps {
  reports: ReportedAd[];
  disabled: boolean;
  onApprove(adId: string): void;
  onReject(adId: string): void;
  onHide(adId: string): void;
}

/** The moderation queue in the order the server returns it: most reported first. */
export function AdminAdQueue({
  reports,
  disabled,
  onApprove,
  onReject,
  onHide,
}: AdminAdQueueProps) {
  if (reports.length === 0) {
    return (
      <StickerCard variant="dashed" role="status" className="max-w-md gap-1 py-4">
        <h2 className="m-0 font-heading text-2xl">Nothing reported</h2>
        <p className="m-0">New drawings and reports show up here.</p>
      </StickerCard>
    );
  }
  return (
    <ul className="m-0 grid list-none gap-4 p-0 min-[640px]:grid-cols-2 min-[1024px]:grid-cols-3">
      {reports.map((ad) => (
        <li key={ad.adId} className="min-w-0">
          <AdminAdCard
            ad={ad}
            disabled={disabled}
            onApprove={() => onApprove(ad.adId)}
            onReject={() => onReject(ad.adId)}
            onHide={() => onHide(ad.adId)}
          />
        </li>
      ))}
    </ul>
  );
}
