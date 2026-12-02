"use client";

import type { ReactNode } from "react";
import { BillboardCard } from "~/shared/components/crayon/billboard-card";
import { StickerCard } from "~/shared/components/crayon/sticker-card";
import { cn } from "~/shared/lib/utils";
import { useBillboard } from "../hooks/use-billboard";
import { BillboardSlot } from "./billboard-slot";
import { CampaignStrip } from "./campaign-strip";

/** Shop page with the supporter gifts. */
const SUPPORTER_HREF = "/shop";

export interface RequestsWorkspaceProps {
  /** The Request on screen, outlined in the list. On a phone the list then follows the page. */
  selectedId?: string;
  /** `pinned` lists the winning drawings; `house` shows the billboard slot. */
  aside: "pinned" | "house";
  children: ReactNode;
}

/** The Draw tab frame: the open Requests on the left, the page in the middle, the billboard right. */
export function RequestsWorkspace({ selectedId, aside, children }: RequestsWorkspaceProps) {
  const { data } = useBillboard();
  const pinned = [...(data?.pinned ?? [])].sort((a, b) => a.rank - b.rank).slice(0, 2);
  return (
    <div className="flex flex-col gap-5 min-[700px]:grid min-[700px]:grid-cols-[300px_minmax(0,1fr)] min-[700px]:items-start min-[1180px]:grid-cols-[320px_minmax(0,1fr)_300px]">
      <CampaignStrip
        campaigns={data?.requests}
        selectedId={selectedId}
        className={cn(selectedId && "order-2 min-[700px]:order-none")}
      />
      <div className="flex min-w-0 flex-col gap-4">{children}</div>
      <aside
        className={cn(
          "order-3 flex min-w-0 flex-col gap-4 min-[700px]:col-span-2 min-[700px]:order-none min-[1180px]:col-span-1",
        )}
      >
        {aside === "pinned" && pinned.length > 0 ? (
          <StickerCard role="region" aria-label="Billboard" className="gap-3 py-4">
            <h2 className="m-0 font-heading text-3xl">Billboard</h2>
            <ul className="m-0 grid list-none grid-cols-1 gap-4 p-0 min-[700px]:grid-cols-2 min-[1180px]:grid-cols-1">
              {pinned.map((ad) => (
                <li key={ad.id} className="min-w-0">
                  <BillboardSlot ad={ad} size="1x1" />
                </li>
              ))}
            </ul>
          </StickerCard>
        ) : (
          <BillboardCard href={SUPPORTER_HREF} />
        )}
      </aside>
    </div>
  );
}
