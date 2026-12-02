import { BillboardCard } from "~/shared/components/crayon/billboard-card";
import { CorkBoard } from "~/shared/components/crayon/cork-board";
import { StickerCard } from "~/shared/components/crayon/sticker-card";
import type { PinnedDrawing } from "../types";
import { BillboardGrid } from "./billboard-grid";

const SUPPORTER_HREF = "/shop";

export interface PinnedWallProps {
  pinned: PinnedDrawing[];
  title?: string;
  className?: string;
}

/**
 * The secondary wall on `/board` (and pinned Request pages): a cork notice board holding the
 * winning drawings of closed Requests, or one wide house card box when nothing is pinned yet.
 */
export function PinnedWall({ pinned, title = "Pinned on the wall", className }: PinnedWallProps) {
  return (
    <section aria-labelledby="pinned-wall" className={className}>
      <CorkBoard title={title} titleId="pinned-wall" panelClassName="flex flex-col gap-4 p-4">
        <StickerCard variant="panel" className="w-fit max-w-2xl px-3.5 py-2">
          <p className="m-0 text-sm text-foreground">
            Winning drawings from closed Requests. Hover or tab to one to watch it replay.
          </p>
        </StickerCard>

        {pinned.length === 0 ? (
          <div data-empty-wall-slot="" className="w-full">
            <BillboardCard href={SUPPORTER_HREF} className="max-w-xl" />
          </div>
        ) : (
          <BillboardGrid ads={pinned} />
        )}
      </CorkBoard>
    </section>
  );
}
