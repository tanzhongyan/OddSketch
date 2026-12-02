"use client";

import type { PowerUpId } from "@repo/shared/contract";
import { ChevronDown, ChevronUp, Eye, Hourglass, type LucideIcon, Ruler } from "lucide-react";
import { useState } from "react";
import { focusOutline } from "~/shared/components/crayon/focus";
import { StickerCard } from "~/shared/components/crayon/sticker-card";
import { Button } from "~/shared/components/ui/button";
import { cn } from "~/shared/lib/utils";
import type { ItemAction, ShopEntry } from "../view-model";
import { type Look, TryOnScene } from "./cosmetic-scene";
import { ActionButton, ItemNotes } from "./item-card";

const OFFER_ICONS: Record<PowerUpId, LucideIcon> = {
  peek: Eye,
  hint: Ruler,
  extra_time: Hourglass,
};

export interface TryItOnProps {
  entry: ShopEntry;
  action: ItemAction;
  pending?: boolean;
  onAct: (entry: ShopEntry, action: ItemAction) => void;
  look?: Look;
  lookLabel?: string;
  /** Starts the phone panel collapsed when true; desktop always shows the full preview. */
  defaultCollapsed?: boolean;
}

/**
 * The "Try it on" sticker: shows a cosmetic on the player's doodler or a power-up's effect line,
 * with the same action button as its card. Compact and collapsible above the grid on phones.
 */
export function TryItOn({
  entry,
  action,
  pending = false,
  onAct,
  look,
  lookLabel,
  defaultCollapsed = false,
}: TryItOnProps) {
  const [collapsed, setCollapsed] = useState(defaultCollapsed);
  const name = entry.type === "cosmetic" ? entry.item.name : entry.offer.name;
  const detail = entry.type === "cosmetic" ? entry.item.description : entry.offer.effect;
  const item = entry.type === "cosmetic" ? entry.item : entry.offer;
  const OfferIcon = entry.type === "offer" ? OFFER_ICONS[entry.offer.id] : null;

  return (
    <StickerCard
      role="region"
      aria-label="Preview"
      className="gap-2.5 p-3 min-[700px]:sticky min-[700px]:top-2 min-[700px]:p-3.5"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="m-0 font-heading text-2xl leading-none min-[700px]:text-3xl">Try it on</h2>
        <Button
          variant="ghost"
          type="button"
          aria-expanded={!collapsed}
          aria-controls="try-it-on-body"
          onClick={() => setCollapsed((prev) => !prev)}
          className={cn(
            "min-h-11 gap-1 rounded-md border-2 border-border px-3 text-sm font-bold text-card-foreground min-[700px]:hidden",
            focusOutline,
          )}
        >
          {collapsed ? (
            <>
              Show
              <ChevronDown aria-hidden="true" className="size-4" />
            </>
          ) : (
            <>
              Hide
              <ChevronUp aria-hidden="true" className="size-4" />
            </>
          )}
        </Button>
      </div>

      <div
        id="try-it-on-body"
        className={cn("flex flex-col gap-2.5", collapsed && "max-[699px]:hidden")}
      >
        {entry.type === "cosmetic" && look && lookLabel ? (
          <TryOnScene look={look} label={lookLabel} />
        ) : OfferIcon ? (
          <div className="grid aspect-[4/3] w-full place-items-center rounded-md border-2 border-border bg-chip p-4">
            <OfferIcon aria-hidden="true" strokeWidth={2.4} className="size-16 text-brand-purple" />
          </div>
        ) : null}
        <div className="min-w-0">
          <p className="m-0 font-heading text-2xl leading-tight">{name}</p>
          <p className="m-0 text-base text-pretty text-muted-foreground min-[700px]:text-sm">
            {detail}
          </p>
        </div>
        <ItemNotes item={item} />
        <ActionButton
          item={item}
          action={action}
          pending={pending}
          onAct={(_target, nextAction) => onAct(entry, nextAction)}
          className="min-h-12 w-full text-2xl"
        />
        {entry.type === "cosmetic" ? (
          <p className="m-0 text-sm text-muted-foreground">
            Cosmetics change looks and sound only. They never change score.
          </p>
        ) : null}
      </div>
    </StickerCard>
  );
}
