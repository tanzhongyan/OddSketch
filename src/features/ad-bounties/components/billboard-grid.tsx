import { CrayonLink } from "~/shared/components/crayon/crayon-link";
import { StickerCard } from "~/shared/components/crayon/sticker-card";
import { Skeleton } from "~/shared/components/ui/skeleton";
import type { PinnedDrawing } from "../types";
import { BillboardSlot } from "./billboard-slot";

export interface BillboardGridProps {
  ads: PinnedDrawing[];
  /** Where the empty state sends a player to draw. */
  drawHref?: string;
}

/** Pinned drawings in rank order, big ones first. Empty, it invites the player to draw. */
export function BillboardGrid({ ads, drawHref }: BillboardGridProps) {
  if (ads.length === 0) {
    return (
      <StickerCard variant="dashed" role="status" className="max-w-md gap-2 py-4">
        <h3 className="m-0 font-heading text-2xl">Nothing pinned yet</h3>
        <p className="m-0">The board fills up when a Request closes. Be the first on the wall.</p>
        {drawHref ? <CrayonLink href={drawHref}>See the live Requests</CrayonLink> : null}
      </StickerCard>
    );
  }
  const ranked = [...ads].sort((a, b) => a.rank - b.rank);
  if (ranked.length === 1 && ranked[0]) {
    return (
      <ul className="m-0 grid max-w-xl list-none grid-cols-1 gap-4 p-0">
        <li className="min-w-0">
          <BillboardSlot ad={ranked[0]} size="1x1" />
        </li>
      </ul>
    );
  }
  return (
    <ul className="m-0 grid list-none grid-flow-dense grid-cols-1 gap-x-4 gap-y-6 p-0 min-[700px]:grid-cols-2 min-[1024px]:grid-cols-12">
      {ranked.map((ad) => (
        <li key={ad.id} className="contents">
          <BillboardSlot ad={ad} />
        </li>
      ))}
    </ul>
  );
}

/** Placeholder while the board loads. */
export function BillboardGridSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading the board"
      className="grid grid-cols-1 gap-x-4 gap-y-6 min-[700px]:grid-cols-2 min-[1024px]:grid-cols-12"
    >
      <Skeleton className="aspect-4/3 min-[700px]:col-span-2 min-[1024px]:col-span-8 min-[1024px]:row-span-2" />
      <Skeleton className="aspect-4/3 min-[700px]:col-span-1 min-[1024px]:col-span-4" />
      <Skeleton className="aspect-4/3 min-[700px]:col-span-1 min-[1024px]:col-span-4" />
      <Skeleton className="aspect-4/3 min-[700px]:col-span-1 min-[1024px]:col-span-3" />
    </div>
  );
}
